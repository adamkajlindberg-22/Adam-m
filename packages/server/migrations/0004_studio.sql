-- The Studio's darkroom. A picture is never changed: every change is a new version beside it, and versions are only added.

-- Shows a home that is not there: made by a model, repainted, or day turned into evening.
create function portal.shows_something_else(recipe jsonb) returns boolean language sql immutable as $$
  select coalesce(jsonb_typeof(recipe->'made') = 'object', false)
    or coalesce(jsonb_path_exists(recipe, '$.paint[*]'), false)
    or coalesce(jsonb_path_exists(recipe, '$.dusk.strength ? (@ > 0)'), false) $$;

-- What a picture model has given, or its stand-in. Kept apart from the pictures, because it is never shown as it is.
create table portal.model_results (
  id portal.key_id primary key,
  media_id text not null references portal.media,
  made jsonb not null,
  -- The stand-in says so itself. Nobody can call it real afterwards.
  test boolean not null,
  model text not null,
  by text not null default portal.me(),
  at timestamptz not null default now()
);

create table portal.media_versions (
  id text primary key references portal.media check (id like 'V-%'),
  media_id text not null references portal.media check (media_id <> id),
  -- Which file the picture was then. If the source has put in another one since, the version is out of date.
  base text not null,
  recipe jsonb not null,
  label jsonb,
  test boolean not null default false,
  by text not null default portal.me(),
  at timestamptz not null default now(),
  constraint labelled check (not portal.shows_something_else(recipe) or coalesce(length(label->>'sv') > 0 and length(label->>'en') > 0, false)),
  constraint says_ai check (not recipe ? 'made' or coalesce((label->>'ai')::boolean, false))
);
create index on portal.media_versions (media_id);

create table portal.films (
  id portal.key_id primary key,
  listing_id text not null references portal.listings,
  film jsonb not null,
  by text not null default portal.me(),
  at timestamptz not null default now()
);
create index on portal.films (listing_id);

-- Adam asks the seller about the pictures. The seller sees exactly these, and says yes or what is wrong.
create table portal.picture_requests (
  id portal.key_id primary key,
  listing_id text not null references portal.listings,
  -- [{ "id": the picture, "version": what is to be shown in its place }]
  pictures jsonb not null check (jsonb_typeof(pictures) = 'array' and jsonb_array_length(pictures) between 1 and 200),
  by text not null default portal.me(),
  asked_at timestamptz not null default now()
);
create index on portal.picture_requests (listing_id, asked_at);
create table portal.picture_answers (
  id portal.key_id primary key,
  request_id text not null references portal.picture_requests,
  -- The written answer stays when the seller's account goes: Adam must be able to show it.
  user_id text references portal.users on delete set null,
  name text not null,
  says text not null check (says in ('yes', 'changes')),
  notes jsonb not null default '{}',
  text text not null,
  version text not null,
  at timestamptz not null default now()
);
create index on portal.picture_answers (request_id);

create function portal.keep_version() returns trigger language plpgsql as $$
begin
  raise exception 'What has been done to a picture can be added to but not changed';
end $$;

do $$
declare name text;
begin
  foreach name in array array['model_results', 'media_versions', 'films', 'picture_requests', 'picture_answers'] loop
    execute format('alter table portal.%I enable row level security', name);
  end loop;
  -- Not even the owner of the tables changes what has been written. An answer only loses its name when an account goes.
  foreach name in array array['model_results', 'media_versions', 'films', 'picture_requests'] loop
    execute format('create trigger keep before update or delete or truncate on portal.%I for each statement execute function portal.keep_version()', name);
  end loop;
end $$;

-- A version tells the truth about what it was made from.
create function portal.check_version() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  result portal.model_results;
begin
  if exists (select from portal.media_versions v where v.id = new.media_id) then
    raise exception 'A version is always made from the original' using errcode = 'check_violation';
  end if;
  if new.recipe ? 'made' then
    select * into result from portal.model_results r where r.id = new.recipe->'made'->>'file' and r.media_id = new.media_id;
    if not found then raise exception 'No model has given that picture' using errcode = 'check_violation'; end if;
    if result.test and not new.test then raise exception 'A picture from the stand-in stays a test' using errcode = 'check_violation'; end if;
  end if;
  return new;
end $$;
create trigger honest before insert on portal.media_versions for each row execute function portal.check_version();

-- Only a version of that very picture can stand in for it, and never a test. A film belongs to its home.
create function portal.check_in_use() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select from jsonb_each_text(case when jsonb_typeof(new.edit->'versions') = 'object' then new.edit->'versions' else '{}' end) used
    where not exists (select from portal.media_versions v where v.id = used.value and v.media_id = used.key and not v.test)) then
    raise exception 'That version cannot be shown' using errcode = 'check_violation';
  end if;
  if exists (
    select from jsonb_each_text(case when jsonb_typeof(new.edit->'films') = 'object' then new.edit->'films' else '{}' end) used
    where not exists (select from portal.films f where f.id = used.value and f.listing_id = new.listing_id)) then
    raise exception 'That film cannot be shown' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger honest before insert or update on portal.listing_overrides for each row execute function portal.check_in_use();

-- Whether an answer from the seller belongs to the latest question about that home.
create function portal.seller_of_request(request text) returns boolean language sql stable security definer set search_path = '' as
  $$ select coalesce((select portal.sells(r.listing_id) from portal.picture_requests r where r.id = request), false) $$;
/* The pictures in a question, with the label the seller must see. Nobody else gets anything, since a version may not be out yet. */
create function portal.asked_pictures(request text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', p.item->>'id', 'version', p.item->>'version', 'picture', coalesce(vm.picture, m.picture), 'label', v.label,
      'original', case when v.id is not null then m.picture end)) order by p.place), '[]')
  from portal.picture_requests r, jsonb_array_elements(r.pictures) with ordinality p (item, place)
  join portal.media m on m.id = p.item->>'id'
  left join portal.media_versions v on v.id = p.item->>'version' and v.media_id = m.id and not v.test
  left join portal.media vm on vm.id = v.id
  where r.id = request and (portal.is_staff() or portal.sells(r.listing_id)) $$;

do $$
declare name text;
begin
  foreach name in array array['check_version()', 'check_in_use()', 'seller_of_request(text)', 'asked_pictures(text)'] loop
    execute format('revoke all on function portal.%s from public', name);
  end loop;
end $$;
grant execute on function portal.seller_of_request, portal.asked_pictures to portal_studio, portal_person;

grant select on portal.media_versions, portal.films to portal_studio, portal_importer;
grant select on portal.model_results to portal_studio;
create policy staff_reads on portal.media_versions for select to portal_studio using (portal.is_staff());
create policy import_reads on portal.media_versions for select to portal_importer using (true);
create policy staff_reads on portal.films for select to portal_studio using (portal.is_staff());
create policy import_reads on portal.films for select to portal_importer using (true);
create policy staff_reads on portal.model_results for select to portal_studio using (portal.is_staff());
-- Who and when are the database's own words.
grant insert (id, media_id, base, recipe, label, test) on portal.media_versions to portal_studio;
grant insert (id, media_id, made, test, model) on portal.model_results to portal_studio;
grant insert (id, listing_id, film) on portal.films to portal_studio;
create policy staff_adds on portal.media_versions for insert to portal_studio with check (portal.staff_may('homes'));
create policy staff_adds on portal.model_results for insert to portal_studio with check (portal.staff_may('homes'));
create policy staff_adds on portal.films for insert to portal_studio with check (portal.staff_may('homes'));

grant select on portal.picture_requests, portal.picture_answers to portal_studio, portal_person;
grant insert (id, listing_id, pictures) on portal.picture_requests to portal_studio;
create policy staff_reads on portal.picture_requests for select to portal_studio using (portal.is_staff());
create policy staff_asks on portal.picture_requests for insert to portal_studio with check (portal.staff_may('homes'));
create policy own_home on portal.picture_requests for select to portal_person using (portal.sells(listing_id));
grant insert (id, request_id, user_id, name, says, notes, text, version) on portal.picture_answers to portal_person;
create policy staff_reads on portal.picture_answers for select to portal_studio using (portal.is_staff());
create policy own_home on portal.picture_answers for select to portal_person using (portal.seller_of_request(request_id));
create policy own_answers on portal.picture_answers for insert to portal_person with check (user_id = portal.me() and portal.seller_of_request(request_id));

-- Every change of a picture is written down: when, with what and by whom.
create function portal.write_version_audit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into portal.audit_log (by, action, "table", row_id, after)
  values (coalesce(nullif(current_setting('role', true), 'none'), session_user) || coalesce(':' || portal.me(), ''), 'insert', tg_table_name, new.id, to_jsonb(new));
  return null;
end $$;
revoke all on function portal.write_version_audit() from public;
create trigger audit after insert on portal.media_versions for each row execute function portal.write_version_audit();
create trigger audit after insert on portal.films for each row execute function portal.write_version_audit();
create trigger audit after insert on portal.picture_requests for each row execute function portal.write_version_audit();
create trigger audit after insert on portal.picture_answers for each row execute function portal.write_version_audit();
