-- What wins Adam his next home to sell: presentations before the first meeting, the seller's own view of the sale,
-- the book of value and the buyers' queue. Nobody ever gets a buyer's name, and a book belongs to whoever lives in the home.

-- Someone with a home that Adam may one day sell.
alter table portal.roles drop constraint roles_role_check;
alter table portal.roles add constraint roles_role_check check (role in ('viewing', 'member', 'resident', 'seller', 'assistant', 'owner'));
alter table portal.questions drop constraint questions_kind_check;
alter table portal.questions add constraint questions_kind_check check (kind in ('question', 'viewing', 'valuation'));
-- `voice` and `intake` are from Adam to the client. `picture` and `receipt` are the client's own.
alter table portal.person_files drop constraint person_files_kind_check;
alter table portal.person_files add constraint person_files_kind_check check (kind in ('voice', 'intake', 'picture', 'receipt'));

create table portal.intakes (
  id portal.key_id primary key,
  user_id text not null references portal.users on delete cascade,
  intake jsonb not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  opened_at timestamptz,
  -- How it went. Only for the Studio.
  outcome text check (outcome in ('won', 'lost'))
);
create index on portal.intakes (user_id);

create table portal.sale_steps (
  id portal.key_id primary key,
  listing_id text not null references portal.listings,
  what text not null check (length(what) between 1 and 300),
  who text not null check (who in ('adam', 'seller')),
  on_day date,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index on portal.sale_steps (listing_id);
create table portal.sale_updates (
  id portal.key_id primary key,
  listing_id text not null references portal.listings,
  text text not null check (length(text) between 1 and 4000),
  day date,
  by text not null default portal.me(),
  at timestamptz not null default now()
);
create index on portal.sale_updates (listing_id);

-- Adam asks the seller about the words, in the same way as about the pictures.
create table portal.text_requests (
  id portal.key_id primary key,
  listing_id text not null references portal.listings,
  words jsonb not null,
  by text not null default portal.me(),
  asked_at timestamptz not null default now()
);
create index on portal.text_requests (listing_id, asked_at);
create table portal.text_answers (
  id portal.key_id primary key,
  request_id text not null references portal.text_requests,
  -- The written answer stays when the seller's account goes: Adam must be able to show it.
  user_id text references portal.users on delete set null,
  name text not null,
  says text not null check (says in ('yes', 'changes')),
  note text,
  text text not null,
  version text not null,
  at timestamptz not null default now(),
  check ((says = 'changes') = (coalesce(length(note), 0) > 0))
);
create index on portal.text_answers (request_id);
create trigger keep before update or delete or truncate on portal.text_requests for each statement execute function portal.keep_version();
create trigger keep before update or delete or truncate on portal.sale_updates for each statement execute function portal.keep_version();

-- How many times the page of a home has been opened. No visitor is remembered, only the number.
create table portal.home_views (
  listing_id text not null references portal.listings,
  day date not null,
  n bigint not null default 0,
  primary key (listing_id, day)
);

-- The book of value.
create table portal.homes (
  id portal.key_id primary key,
  user_id text not null references portal.users on delete cascade,
  address text not null check (length(address) between 1 and 160),
  facts jsonb not null default '{}',
  -- What was paid and what is owed. The Studio has no right to this column, whether the book is shared or not.
  money jsonb not null default '{}',
  shared_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index on portal.homes (user_id);
create table portal.home_events (
  id portal.key_id primary key,
  home_id text not null,
  user_id text not null,
  event jsonb not null,
  pictures jsonb not null default '[]',
  foreign key (home_id, user_id) references portal.homes (id, user_id) on delete cascade,
  unique (id, home_id)
);
create index on portal.home_events (home_id);
create table portal.receipts (
  id portal.key_id primary key,
  home_id text not null,
  user_id text not null,
  event_id text,
  receipt jsonb not null check ((receipt->>'amount')::numeric > 0),
  foreign key (home_id, user_id) references portal.homes (id, user_id) on delete cascade,
  foreign key (event_id, home_id) references portal.home_events (id, home_id) on delete set null (event_id)
);
create index on portal.receipts (home_id);
create table portal.home_reminders (
  id portal.key_id primary key,
  home_id text not null,
  user_id text not null,
  reminder jsonb not null,
  on_day date not null,
  told_at timestamptz,
  foreign key (home_id, user_id) references portal.homes (id, user_id) on delete cascade
);
create index on portal.home_reminders (home_id);

do $$
declare name text;
begin
  foreach name in array array['intakes', 'sale_steps', 'sale_updates', 'text_requests', 'text_answers', 'home_views', 'homes', 'home_events', 'receipts', 'home_reminders'] loop
    execute format('alter table portal.%I enable row level security', name);
  end loop;
end $$;

/* ---- Who may read a home ---- */

-- Someone Adam has invited before a sale sees how he shows the homes that are out, but no one's drafts and no inner documents.
create or replace function portal.may_read_home(listing text, open boolean) returns boolean language sql stable security definer set search_path = '' as
  $$ select portal.is_staff() or portal.sells(listing) or case when open
       then portal.has_role(portal.me(), 'member') or portal.has_role(portal.me(), 'resident') or (portal.is_active(portal.me()) and exists (select from portal.memberships where user_id = portal.me() and listing_id = listing))
       else portal.in_preview(listing) end $$;
create or replace function portal.may_read_document(listing text, open boolean, level text) returns boolean language sql stable security definer set search_path = '' as
  $$ select case when level = 'none' then false
       when level = 'public' and open then true
       when not portal.may_read_home(listing, open) then false
       when portal.is_staff() or portal.sells(listing) or exists (select from portal.memberships where user_id = portal.me() and listing_id = listing and as_role = 'buyer') then true
       when level = 'buyer' then false
       when level = 'member' then portal.has_role(portal.me(), 'member')
       else level = 'public' or portal.has_role(portal.me(), 'member') or exists (select from portal.memberships where user_id = portal.me() and listing_id = listing) end $$;

/* ---- The buyers' queue ---- */

-- What is not said of a home never shuts it out. The same rule as `suits` in the domain, and a test holds them together.
create function portal.suits(home jsonb, wish jsonb) returns boolean language sql immutable set search_path = '' as $$
  select (coalesce(jsonb_array_length(wish->'areas'), 0) = 0 or coalesce(wish->'areas' ? (home->>'area'), false))
    and coalesce((home->>'rooms')::numeric >= (wish->>'rooms')::numeric, true)
    and coalesce((home->>'livingArea')::numeric >= (wish->>'livingArea')::numeric, true)
    and coalesce((wish->>'price')::numeric >= (home->>'price')::numeric, true)
    and coalesce((wish->>'fee')::numeric >= (home->>'fee')::numeric, true)
    and not (coalesce((wish->>'elevator')::boolean, false) and coalesce(home->>'elevator', '') = 'false')
    and not (coalesce((wish->>'outdoor')::boolean, false) and coalesce(home->>'outdoor', '') = 'false') $$;
create function portal.likeness(home jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'area', (select a.key from (values ('taby', 'Täby'), ('osteraker', 'Österåker'), ('vallentuna', 'Vallentuna'), ('vaxholm', 'Vaxholm'), ('upplands-vasby', 'Upplands Väsby')) a (key, name) where starts_with(lower(home->>'municipality'), lower(a.name))),
    'rooms', home->'roomCount', 'livingArea', home->'livingArea', 'price', home->'price', 'fee', home->'monthlyFee', 'elevator', home->'elevator',
    'outdoor', coalesce((home->>'balcony')::boolean, false) or coalesce((home->>'patio')::boolean, false))) $$;
-- People, not searches: whoever has several counts once. Never granted to anyone, since it would answer any question about the buyers.
create function portal.buyers_like(home jsonb, besides text[]) returns int language sql stable security definer set search_path = '' as $$
  select count(distinct s.user_id)::int from portal.saved_searches s join portal.users u on u.id = s.user_id
  where u.state = 'active' and not portal.works_here(s.user_id) and s.user_id <> all (besides) and portal.suits(home, s.wish) $$;
-- For the one a presentation was made for, about their own home and nothing else.
create function portal.intake_buyers(which text) returns int language sql stable security definer set search_path = '' as $$
  select portal.buyers_like(i.intake, array[i.user_id]) from portal.intakes i
  where i.id = which and i.sent_at is not null and i.user_id = portal.me() and portal.is_active(portal.me()) and not coalesce(i.intake->'without' ? 'buyers', false) $$;

/* ---- The interest in a home, counted ---- */

create function portal.sale_numbers(listing text) returns jsonb language sql stable security definer set search_path = '' as $$
  with counted as (
    select u.id from portal.users u
    where not portal.works_here(u.id) and not exists (select from portal.memberships m where m.user_id = u.id and m.listing_id = listing and m.as_role = 'seller')
  ), days as (
    select to_char(coalesce(a.start_at, a.checked_in_at, a.created_at) at time zone 'Europe/Stockholm', 'YYYY-MM-DD') as day, count(*) as signed, count(a.checked_in_at) as came,
      count(*) filter (where f.answer->>'interest' = 'yes') as yes, count(*) filter (where f.answer->>'interest' = 'maybe') as maybe, count(*) filter (where f.answer->>'interest' = 'no') as no
    from portal.attendances a join counted c on c.id = a.user_id left join portal.feedback f on f.attendance_id = a.id
    where a.listing_id = listing and a.cancelled_at is null group by 1
  )
  select jsonb_strip_nulls(jsonb_build_object(
    'id', listing,
    'views', (select jsonb_build_object('all', sum(v.n), 'week', coalesce(sum(v.n) filter (where v.day > (now() at time zone 'Europe/Stockholm')::date - 7), 0)) from portal.home_views v where v.listing_id = listing having count(*) > 0),
    'saved', (select count(*) from portal.plans p join counted c on c.id = p.user_id where p.plan->'saved' ? listing),
    'questions', (select count(*) from portal.questions q join counted c on c.id = q.user_id where q.listing_id = listing),
    'days', (select coalesce(jsonb_agg(to_jsonb(d) order by d.day), '[]') from days d),
    'buyers', portal.buyers_like(portal.likeness((select h.home from portal.published_homes h where h.listing_id = listing and h.locale = 'sv')), array(select m.user_id from portal.memberships m where m.listing_id = listing and m.as_role = 'seller'))))
  where portal.sells(listing) or portal.staff_may('homes') $$;
-- One more, for a home that is out. Whoever works here or sells the home is not interest.
create function portal.count_view(listing text) returns void language sql security definer set search_path = '' as $$
  insert into portal.home_views (listing_id, day, n)
  select h.listing_id, (now() at time zone 'Europe/Stockholm')::date, 1 from portal.published_homes h
  where h.listing_id = listing and h.locale = 'sv' and h.open and not portal.is_staff() and not portal.sells(listing)
  on conflict (listing_id, day) do update set n = portal.home_views.n + 1 $$;

/* ---- The book of value ---- */

-- The Studio is told that a client has a book. What is in it is told only when the owner shares it, and never what it has cost.
create function portal.has_book(who text) returns boolean language sql stable security definer set search_path = '' as $$
  select true where (portal.is_staff() or who = portal.me()) and exists (select from portal.homes where user_id = who) $$;
create function portal.is_shared(home text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from portal.homes where id = home and shared_at is not null) $$;
-- Whom to remind today. What about stays between them and the book.
create function portal.remind() returns setof text language plpgsql security definer set search_path = '' as $$
begin
  if not portal.is_owner() then raise exception 'permission denied: not yours'; end if;
  return query with due as (
    update portal.home_reminders r set told_at = now() from portal.users u
    where u.id = r.user_id and u.state = 'active' and r.told_at is null and r.on_day <= (now() at time zone 'Europe/Stockholm')::date returning r.user_id)
  select distinct due.user_id from due;
end $$;
-- A picture or a receipt that has been taken out of a book or a pass is thrown away, and not only hidden.
create function portal.drop_files(which text[]) returns setof text language sql security definer set search_path = '' as $$
  delete from portal.person_files where user_id = portal.me() and portal.is_active(portal.me()) and kind in ('picture', 'receipt') and id = any (which) returning file->>'path' $$;
create function portal.seller_of_text(request text) returns boolean language sql stable security definer set search_path = '' as
  $$ select coalesce((select portal.sells(r.listing_id) from portal.text_requests r where r.id = request), false) $$;

do $$
declare name text;
begin
  foreach name in array array['suits(jsonb, jsonb)', 'likeness(jsonb)', 'buyers_like(jsonb, text[])', 'intake_buyers(text)', 'sale_numbers(text)', 'count_view(text)', 'has_book(text)', 'is_shared(text)', 'remind()', 'drop_files(text[])', 'seller_of_text(text)'] loop
    execute format('revoke all on function portal.%s from public', name);
  end loop;
end $$;
grant execute on function portal.has_book to portal_studio, portal_person, portal_door;
grant execute on function portal.sale_numbers, portal.seller_of_text to portal_studio, portal_person;
grant execute on function portal.is_shared, portal.remind to portal_studio;
grant execute on function portal.intake_buyers, portal.drop_files to portal_person;
grant execute on function portal.count_view to portal_door;

/* ---- Row by row ---- */

-- Presentations
grant select, insert, update, delete on portal.intakes to portal_studio;
create policy staff_reads on portal.intakes for select to portal_studio using (portal.staff_may('clients'));
create policy staff_adds on portal.intakes for insert to portal_studio with check (portal.staff_may('clients') and not portal.works_here(user_id) and opened_at is null);
create policy staff_changes on portal.intakes for update to portal_studio using (portal.staff_may('clients')) with check (portal.staff_may('clients') and not portal.works_here(user_id));
create policy staff_drops_drafts on portal.intakes for delete to portal_studio using (portal.staff_may('clients') and sent_at is null);
grant select (id, user_id, intake, created_at, sent_at, opened_at), update (opened_at) on portal.intakes to portal_person;
create policy own_when_sent on portal.intakes for select to portal_person using (user_id = portal.me() and portal.is_active(portal.me()) and sent_at is not null);
create policy own_opens on portal.intakes for update to portal_person using (user_id = portal.me() and portal.is_active(portal.me()) and sent_at is not null and opened_at is null) with check (user_id = portal.me());

-- The way to a sold home
grant select on portal.sale_steps, portal.sale_updates, portal.text_requests, portal.text_answers to portal_studio, portal_person;
grant insert, update (what, who, on_day, done_at), delete on portal.sale_steps to portal_studio;
create policy staff_reads on portal.sale_steps for select to portal_studio using (portal.is_staff());
create policy staff_adds on portal.sale_steps for insert to portal_studio with check (portal.staff_may('homes'));
create policy staff_changes on portal.sale_steps for update to portal_studio using (portal.staff_may('homes')) with check (portal.staff_may('homes'));
create policy staff_drops on portal.sale_steps for delete to portal_studio using (portal.staff_may('homes'));
create policy own_home on portal.sale_steps for select to portal_person using (portal.sells(listing_id));
grant update (done_at) on portal.sale_steps to portal_person;
create policy own_ticks on portal.sale_steps for update to portal_person using (who = 'seller' and portal.sells(listing_id)) with check (who = 'seller' and portal.sells(listing_id));
grant insert (id, listing_id, text, day) on portal.sale_updates to portal_studio;
create policy staff_reads on portal.sale_updates for select to portal_studio using (portal.is_staff());
create policy staff_tells on portal.sale_updates for insert to portal_studio with check (portal.staff_may('homes'));
create policy own_home on portal.sale_updates for select to portal_person using (portal.sells(listing_id));
grant insert (id, listing_id, words) on portal.text_requests to portal_studio;
create policy staff_reads on portal.text_requests for select to portal_studio using (portal.is_staff());
create policy staff_asks on portal.text_requests for insert to portal_studio with check (portal.staff_may('homes'));
create policy own_home on portal.text_requests for select to portal_person using (portal.sells(listing_id));
grant insert (id, request_id, user_id, name, says, note, text, version) on portal.text_answers to portal_person;
create policy staff_reads on portal.text_answers for select to portal_studio using (portal.is_staff());
create policy own_home on portal.text_answers for select to portal_person using (portal.seller_of_text(request_id));
create policy own_answers on portal.text_answers for insert to portal_person with check (user_id = portal.me() and portal.seller_of_text(request_id));

-- The book of value: its owner's, and nobody else's until it is shared.
grant select, insert, update, delete on portal.homes, portal.home_events, portal.receipts, portal.home_reminders to portal_person;
create policy own on portal.homes for all to portal_person using (user_id = portal.me() and portal.is_active(portal.me())) with check (user_id = portal.me() and portal.is_active(portal.me()));
create policy own on portal.home_events for all to portal_person using (user_id = portal.me() and portal.is_active(portal.me())) with check (user_id = portal.me() and portal.is_active(portal.me()));
create policy own on portal.receipts for all to portal_person using (user_id = portal.me() and portal.is_active(portal.me())) with check (user_id = portal.me() and portal.is_active(portal.me()));
create policy own on portal.home_reminders for all to portal_person using (user_id = portal.me() and portal.is_active(portal.me())) with check (user_id = portal.me() and portal.is_active(portal.me()));
grant select (id, user_id, address, facts, shared_at, created_at) on portal.homes to portal_studio;
grant select (id, home_id, user_id, event) on portal.home_events to portal_studio;
create policy only_shared on portal.homes for select to portal_studio using (shared_at is not null and portal.staff_may('clients'));
create policy only_shared on portal.home_events for select to portal_studio using (portal.is_shared(home_id) and portal.staff_may('clients'));

-- Files
drop policy staff_reads on portal.person_files;
drop policy staff_speaks on portal.person_files;
drop policy own_pictures on portal.person_files;
create policy staff_reads on portal.person_files for select to portal_studio using (kind in ('voice', 'intake') and portal.staff_may('clients'));
create policy staff_gives on portal.person_files for insert to portal_studio with check (kind in ('voice', 'intake') and portal.staff_may('clients'));
create policy own_files on portal.person_files for insert to portal_person with check (user_id = portal.me() and kind in ('picture', 'receipt') and portal.is_active(portal.me()));

-- The log
create trigger audit after insert or update or delete on portal.intakes for each row execute function portal.write_people_audit();
create trigger audit after insert or update or delete on portal.sale_steps for each row execute function portal.write_people_audit();
create trigger audit after insert on portal.sale_updates for each row execute function portal.write_version_audit();
create trigger audit after insert on portal.text_requests for each row execute function portal.write_version_audit();
create trigger audit after insert on portal.text_answers for each row execute function portal.write_version_audit();
