-- People: accounts, roles, keys, private rooms, viewings and previews. Two new roles, taken on inside each transaction:
--   portal_person  someone who is signed in. Reads and writes what is their own, and nothing about anyone else.
--   portal_door    signing in, scanning a code and sending a form. Sees who a key belongs to, never rooms, notes or questions.
-- `portal_studio` is from now on always a certain person as well: Adam, or an assistant with the parts he has switched on.
-- Who it is stands in `portal.person_id` for the length of the transaction. Without it a role reaches nothing here.

do $$
declare name text;
begin
  foreach name in array array['portal_person', 'portal_door'] loop
    if not exists (select from pg_roles where rolname = name) then
      execute format('create role %I nologin noinherit', name);
    end if;
    if not pg_has_role(current_user, name, 'SET') then
      execute format('grant %I to %I', name, current_user);
    end if;
  end loop;
end $$;
grant usage on schema portal to portal_person, portal_door;

create domain portal.key_id as text check (value ~ '^[A-Za-z0-9_-]{1,80}$');

create table portal.users (
  id portal.key_id primary key,
  name text not null,
  email text check (email = lower(email)),
  phone text,
  state text not null default 'active' check (state in ('active', 'paused', 'leaving')),
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
create index on portal.users (email);
create table portal.roles (
  user_id text not null references portal.users on delete cascade,
  role text not null check (role in ('viewing', 'member', 'seller', 'assistant', 'owner')),
  parts text[] not null default '{}' check (parts <@ array['homes', 'clients', 'viewings']),
  primary key (user_id, role)
);
create unique index one_owner on portal.roles (role) where role = 'owner';
create table portal.memberships (
  user_id text not null references portal.users on delete cascade,
  listing_id text not null references portal.listings,
  as_role text not null check (as_role in ('viewing', 'seller', 'buyer')),
  primary key (user_id, listing_id, as_role)
);
create index on portal.memberships (listing_id);
-- Adam's own words about a client. Never reachable for the client.
create table portal.client_cards (
  user_id text primary key references portal.users on delete cascade,
  card jsonb not null check (card->>'id' = user_id)
);
create table portal.invitations (
  id portal.key_id primary key,
  kind text not null check (kind in ('personal', 'viewing', 'signin')),
  user_id text references portal.users on delete cascade,
  listing_id text references portal.listings,
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz,
  check ((kind = 'viewing') = (user_id is null)),
  check (kind = 'viewing' or not data ? 'code')
);
create index on portal.invitations (user_id);
create table portal.rooms (
  user_id text primary key references portal.users on delete cascade,
  greeting text
);
create table portal.room_homes (
  user_id text not null references portal.rooms on delete cascade,
  listing_id text not null references portal.listings,
  place int not null,
  words jsonb not null default '{}',
  added_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create table portal.attendances (
  id portal.key_id primary key,
  user_id text not null references portal.users on delete cascade,
  listing_id text not null references portal.listings,
  viewing_id text,
  start_at timestamptz,
  created_at timestamptz not null default now(),
  checked_in_at timestamptz,
  cancelled_at timestamptz,
  unique (id, user_id)
);
create index on portal.attendances (user_id);
create index on portal.attendances (listing_id);
-- The client's own notes from a viewing. No one in the Studio has a policy here.
create table portal.diaries (
  attendance_id text primary key,
  user_id text not null,
  diary jsonb not null,
  foreign key (attendance_id, user_id) references portal.attendances (id, user_id) on delete cascade
);
create table portal.feedback (
  attendance_id text primary key,
  user_id text not null,
  answer jsonb not null,
  at timestamptz not null default now(),
  foreign key (attendance_id, user_id) references portal.attendances (id, user_id) on delete cascade
);
-- What Adam writes about a prospect. The client has no policy here.
create table portal.observations (
  attendance_id text primary key references portal.attendances on delete cascade,
  observation jsonb not null
);
create table portal.questions (
  id portal.key_id primary key,
  user_id text not null references portal.users on delete cascade,
  listing_id text references portal.listings,
  kind text not null check (kind in ('question', 'viewing')),
  text text not null check (length(text) between 1 and 4000),
  at timestamptz not null default now(),
  answer text,
  answered_at timestamptz
);
create index on portal.questions (user_id);
create table portal.applications (
  id portal.key_id primary key,
  form jsonb not null,
  at timestamptz not null default now(),
  handled_at timestamptz
);
create table portal.seller_consents (
  id portal.key_id primary key,
  listing_id text not null references portal.listings,
  -- The written answer stays when the seller's account goes: Adam must be able to show it.
  user_id text references portal.users on delete set null,
  name text not null,
  says text not null check (says in ('yes', 'no')),
  how text not null check (how in ('portal', 'paper')),
  text text not null,
  version text not null,
  at timestamptz not null default now()
);
create table portal.previews (
  id portal.key_id primary key,
  listing_id text not null references portal.listings,
  from_at timestamptz not null,
  until_at timestamptz not null check (until_at > from_at),
  chosen text[] not null default '{}',
  consent_id text not null references portal.seller_consents,
  stopped_at timestamptz
);
create index on portal.previews (listing_id);
create table portal.person_files (
  id portal.key_id primary key,
  user_id text not null references portal.users on delete cascade,
  -- `voice` is from Adam to the client. `picture` is the client's own.
  kind text not null check (kind in ('voice', 'picture')),
  file jsonb not null,
  created_at timestamptz not null default now()
);
create table portal.messages (
  id portal.key_id primary key,
  user_id text not null references portal.users on delete cascade,
  kind text not null,
  message jsonb not null,
  at timestamptz not null default now(),
  sent_at timestamptz
);
create table portal.settings (
  only_one boolean primary key default true check (only_one),
  rules jsonb not null default '{}'
);

-- Signing in. Only the door reaches these.
create table portal.sessions (
  id text primary key check (id ~ '^[0-9a-f]{64}$'),
  user_id text not null references portal.users on delete cascade,
  level int not null default 1 check (level in (1, 2)),
  device text,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on portal.sessions (user_id);
create table portal.passkeys (
  id text primary key,
  user_id text not null references portal.users on delete cascade,
  public_key text not null,
  counter bigint not null default 0,
  transports text[] not null default '{}',
  name text not null default '',
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create table portal.second_factors (
  user_id text primary key references portal.users on delete cascade,
  secret text not null,
  confirmed_at timestamptz,
  last_step bigint not null default 0
);
create table portal.challenges (
  id text primary key,
  challenge text not null,
  user_id text references portal.users on delete cascade,
  expires_at timestamptz not null
);
create table portal.attempts (
  bucket text not null,
  at timestamptz not null default now()
);
create index on portal.attempts (bucket, at);

-- The finished pages of each home, whole. `published` holds only the short version that anyone may read.
create table portal.published_homes (
  locale text not null check (locale in ('sv', 'en')),
  listing_id text not null references portal.listings,
  place int not null,
  open boolean not null,
  home jsonb not null,
  primary key (locale, listing_id)
);
create table portal.document_access (
  document_id text primary key,
  listing_id text not null references portal.listings,
  level text not null check (level in ('public', 'viewing-guest', 'member', 'buyer', 'none')),
  place int not null default 0,
  open boolean not null,
  document jsonb not null
);
create index on portal.document_access (listing_id);

-- Adam. There is only one, and nobody can make another.
insert into portal.users (id, name) values ('adam', 'Adam Lindberg');
insert into portal.roles (user_id, role) values ('adam', 'owner');
insert into portal.settings (rules) values ('{}');

/* ---- Who is asking ---- */

create function portal.me() returns text language sql stable
  return nullif(current_setting('portal.person_id', true), '');

create function portal.is_active(who text) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select from portal.users where id = who and state = 'active') $$;
create function portal.has_role(who text, wanted text) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select from portal.roles r join portal.users u on u.id = r.user_id where r.user_id = who and r.role = wanted and u.state = 'active') $$;
create function portal.is_owner() returns boolean language sql stable security definer set search_path = '' as
  $$ select portal.has_role(portal.me(), 'owner') $$;
create function portal.is_staff() returns boolean language sql stable security definer set search_path = '' as
  $$ select portal.is_owner() or portal.has_role(portal.me(), 'assistant') $$;
create function portal.staff_may(part text) returns boolean language sql stable security definer set search_path = '' as
  $$ select portal.is_owner() or exists (select from portal.roles r join portal.users u on u.id = r.user_id where r.user_id = portal.me() and r.role = 'assistant' and part = any (r.parts) and u.state = 'active') $$;
-- Someone who works in the Studio, whatever their state is. Only Adam may touch them.
create function portal.works_here(who text) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select from portal.roles where user_id = who and role in ('owner', 'assistant')) $$;
create function portal.sells(listing text) returns boolean language sql stable security definer set search_path = '' as
  $$ select portal.is_active(portal.me()) and exists (select from portal.memberships where user_id = portal.me() and listing_id = listing and as_role = 'seller') $$;
create function portal.in_preview(listing text) returns boolean language sql stable security definer set search_path = '' as
  $$ select portal.has_role(portal.me(), 'member') and exists (
       select from portal.previews p where p.listing_id = listing and p.stopped_at is null and now() >= p.from_at and now() < p.until_at
         and (p.chosen = '{}' or portal.me() = any (p.chosen))) $$;
create function portal.may_read_home(listing text, open boolean) returns boolean language sql stable security definer set search_path = '' as
  $$ select portal.is_staff() or portal.sells(listing) or case when open
       then portal.has_role(portal.me(), 'member') or (portal.is_active(portal.me()) and exists (select from portal.memberships where user_id = portal.me() and listing_id = listing))
       else portal.in_preview(listing) end $$;
create function portal.may_read_document(listing text, open boolean, level text) returns boolean language sql stable security definer set search_path = '' as
  $$ select case when level = 'none' then false
       when level = 'public' and open then true
       when not portal.may_read_home(listing, open) then false
       when portal.is_staff() or portal.sells(listing) or exists (select from portal.memberships where user_id = portal.me() and listing_id = listing and as_role = 'buyer') then true
       when level = 'buyer' then false
       when level = 'member' then portal.has_role(portal.me(), 'member')
       else true end $$;

do $$
declare name text;
begin
  for name in select format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'portal' and p.prosecdef loop
    execute format('revoke all on function %s from public', name);
  end loop;
end $$;
grant execute on function portal.is_active, portal.has_role, portal.is_owner, portal.is_staff, portal.staff_may, portal.works_here, portal.sells, portal.in_preview, portal.may_read_home, portal.may_read_document
  to anon, portal_importer, portal_studio, portal_person, portal_door;

/* ---- Row by row ---- */

do $$
declare name text;
begin
  foreach name in array array['users', 'roles', 'memberships', 'client_cards', 'invitations', 'rooms', 'room_homes', 'attendances', 'diaries', 'feedback', 'observations', 'questions', 'applications', 'seller_consents', 'previews', 'person_files', 'messages', 'settings',
    'sessions', 'passkeys', 'second_factors', 'challenges', 'attempts', 'published_homes', 'document_access'] loop
    execute format('alter table portal.%I enable row level security', name);
  end loop;
end $$;

-- The pages. A visitor reads the short ones in `published`, everyone else what their key opens.
grant select on portal.published, portal.published_homes, portal.document_access to portal_person;
grant select on portal.document_access to anon;
grant select on portal.published_homes, portal.document_access to portal_studio, portal_importer;
drop policy everyone_reads on portal.published;
create policy everyone_reads on portal.published for select to anon, portal_importer, portal_studio, portal_person using (true);
create policy by_key on portal.published_homes for select to portal_person using (portal.may_read_home(listing_id, open));
create policy staff_reads on portal.published_homes for select to portal_studio using (portal.is_staff());
create policy import_reads on portal.published_homes for select to portal_importer using (true);
create policy open_documents on portal.document_access for select to anon using (open and level = 'public');
create policy by_key on portal.document_access for select to portal_person using (portal.may_read_document(listing_id, open, level));
create policy staff_reads on portal.document_access for select to portal_studio using (portal.is_staff());
create policy import_reads on portal.document_access for select to portal_importer using (true);
grant insert, update on portal.published_homes, portal.document_access to portal_studio, portal_importer;
create policy adam_publishes on portal.published_homes for insert to portal_studio with check (portal.staff_may('homes'));
create policy adam_republishes on portal.published_homes for update to portal_studio using (portal.staff_may('homes')) with check (portal.staff_may('homes'));
create policy import_publishes on portal.published_homes for insert to portal_importer with check (true);
create policy import_republishes on portal.published_homes for update to portal_importer using (true) with check (true);
create policy adam_publishes on portal.document_access for insert to portal_studio with check (portal.staff_may('homes'));
create policy adam_republishes on portal.document_access for update to portal_studio using (portal.staff_may('homes')) with check (portal.staff_may('homes'));
create policy import_publishes on portal.document_access for insert to portal_importer with check (true);
create policy import_republishes on portal.document_access for update to portal_importer using (true) with check (true);

-- The library from stage 2 is now for those who work here, and is changed only by those who may change homes.
do $$
declare t text;
begin
  foreach t in array array['stores', 'listings', 'listing_overrides', 'profile', 'media', 'documents', 'translations', 'sync_runs'] loop
    execute format('create policy only_staff on portal.%I as restrictive for select to portal_studio using (portal.is_staff())', t);
  end loop;
  foreach t in array array['stores', 'listings', 'listing_overrides', 'profile', 'media', 'documents', 'translations', 'published'] loop
    execute format('create policy only_homes_in on portal.%I as restrictive for insert to portal_studio with check (portal.staff_may(''homes''))', t);
    execute format('create policy only_homes_up on portal.%I as restrictive for update to portal_studio using (portal.staff_may(''homes'')) with check (portal.staff_may(''homes''))', t);
  end loop;
end $$;
create policy only_adam on portal.audit_log as restrictive for select to portal_studio using (portal.is_owner());

-- The Studio
grant select on portal.users, portal.roles, portal.memberships, portal.client_cards, portal.invitations, portal.rooms, portal.room_homes, portal.attendances, portal.feedback, portal.observations, portal.questions, portal.applications,
  portal.seller_consents, portal.previews, portal.person_files, portal.messages, portal.settings to portal_studio;
create policy staff_reads on portal.users for select to portal_studio using (portal.staff_may('clients') or portal.staff_may('viewings') or (portal.is_staff() and id = portal.me()));
create policy staff_reads on portal.roles for select to portal_studio using (portal.staff_may('clients') or portal.staff_may('viewings') or (portal.is_staff() and user_id = portal.me()));
create policy staff_reads on portal.memberships for select to portal_studio using (portal.staff_may('clients') or portal.staff_may('viewings'));
create policy staff_reads on portal.client_cards for select to portal_studio using (portal.staff_may('clients'));
create policy staff_reads on portal.invitations for select to portal_studio using (case when kind = 'viewing' then portal.staff_may('viewings') else portal.staff_may('clients') end);
create policy staff_reads on portal.rooms for select to portal_studio using (portal.staff_may('clients'));
create policy staff_reads on portal.room_homes for select to portal_studio using (portal.staff_may('clients'));
create policy staff_reads on portal.attendances for select to portal_studio using (portal.staff_may('viewings') or portal.staff_may('clients'));
create policy staff_reads on portal.feedback for select to portal_studio using (portal.staff_may('viewings'));
create policy staff_reads on portal.observations for select to portal_studio using (portal.staff_may('viewings'));
create policy staff_reads on portal.questions for select to portal_studio using (portal.staff_may('clients'));
create policy staff_reads on portal.applications for select to portal_studio using (portal.staff_may('clients'));
create policy staff_reads on portal.seller_consents for select to portal_studio using (portal.is_staff());
create policy staff_reads on portal.previews for select to portal_studio using (portal.is_staff());
create policy staff_reads on portal.person_files for select to portal_studio using (kind = 'voice' and portal.staff_may('clients'));
-- A sign-in link opens an account, so an assistant never sees one.
create policy staff_reads on portal.messages for select to portal_studio using (portal.is_owner() or (kind <> 'signin' and portal.staff_may('clients')));
create policy staff_reads on portal.settings for select to portal_studio using (portal.is_staff());

grant insert (id, name, email, phone, state, data, created_at), update (name, email, phone, state, data) on portal.users to portal_studio;
create policy staff_adds on portal.users for insert to portal_studio with check (state = 'active' and (portal.staff_may('clients') or portal.staff_may('viewings')));
create policy staff_changes on portal.users for update to portal_studio using (id <> 'adam' and (portal.is_owner() or (portal.staff_may('clients') and state <> 'leaving' and not portal.works_here(id))))
  with check (portal.is_owner() or state <> 'leaving');
grant insert, update (parts), delete on portal.roles to portal_studio;
create policy staff_adds on portal.roles for insert to portal_studio with check (role <> 'owner' and user_id <> 'adam' and (portal.is_owner() or (role <> 'assistant' and not portal.works_here(user_id) and (portal.staff_may('clients') or (role = 'viewing' and portal.staff_may('viewings'))))));
create policy adam_changes on portal.roles for update to portal_studio using (portal.is_owner() and role = 'assistant') with check (role = 'assistant');
create policy staff_takes on portal.roles for delete to portal_studio using (role <> 'owner' and (portal.is_owner() or (portal.staff_may('clients') and not portal.works_here(user_id))));
grant insert, delete on portal.memberships to portal_studio;
create policy staff_adds on portal.memberships for insert to portal_studio with check (portal.is_owner() or (not portal.works_here(user_id) and (portal.staff_may('clients') or (as_role = 'viewing' and portal.staff_may('viewings')))));
create policy staff_takes on portal.memberships for delete to portal_studio using (portal.is_owner() or (portal.staff_may('clients') and not portal.works_here(user_id)));
grant insert, update on portal.client_cards, portal.rooms to portal_studio;
grant insert, update, delete on portal.room_homes to portal_studio;
create policy staff_writes on portal.client_cards for all to portal_studio using (portal.staff_may('clients')) with check (portal.staff_may('clients'));
create policy staff_writes on portal.rooms for all to portal_studio using (portal.staff_may('clients')) with check (portal.staff_may('clients'));
create policy staff_writes on portal.room_homes for all to portal_studio using (portal.staff_may('clients')) with check (portal.staff_may('clients'));
grant insert, update (revoked_at) on portal.invitations to portal_studio;
create policy staff_adds on portal.invitations for insert to portal_studio
  with check (case kind when 'viewing' then portal.staff_may('viewings') when 'personal' then user_id <> 'adam' and (portal.is_owner() or (portal.staff_may('clients') and not portal.works_here(user_id))) else false end);
create policy staff_revokes on portal.invitations for update to portal_studio
  using (case when kind = 'viewing' then portal.staff_may('viewings') else portal.is_owner() or (portal.staff_may('clients') and not portal.works_here(user_id)) end) with check (true);
grant insert, update (checked_in_at, cancelled_at) on portal.attendances to portal_studio;
create policy staff_adds on portal.attendances for insert to portal_studio with check (portal.staff_may('viewings'));
create policy staff_changes on portal.attendances for update to portal_studio using (portal.staff_may('viewings')) with check (portal.staff_may('viewings'));
grant insert, update on portal.observations to portal_studio;
create policy staff_adds on portal.observations for insert to portal_studio with check (portal.staff_may('viewings'));
create policy staff_changes on portal.observations for update to portal_studio using (portal.staff_may('viewings')) with check (portal.staff_may('viewings'));
grant update (answer, answered_at) on portal.questions to portal_studio;
create policy staff_answers on portal.questions for update to portal_studio using (portal.staff_may('clients')) with check (portal.staff_may('clients'));
grant update (handled_at) on portal.applications to portal_studio;
create policy staff_handles on portal.applications for update to portal_studio using (portal.staff_may('clients')) with check (portal.staff_may('clients'));
grant insert on portal.seller_consents, portal.previews to portal_studio;
grant update (stopped_at) on portal.previews to portal_studio;
create policy adam_adds on portal.seller_consents for insert to portal_studio with check (portal.is_owner() and how = 'paper');
-- No preview without the rules Adam and Mäklarringen have agreed on, and a written yes from the seller of that home.
create policy adam_adds on portal.previews for insert to portal_studio with check (
  portal.is_owner()
  and until_at - from_at <= make_interval(days => (select (rules->'preview'->>'days')::int from portal.settings))
  and consent_id = (select c.id from portal.seller_consents c where c.listing_id = previews.listing_id order by c.at desc limit 1)
  and (select c.says from portal.seller_consents c where c.id = consent_id) = 'yes');
create policy adam_stops on portal.previews for update to portal_studio using (portal.is_owner()) with check (portal.is_owner());
grant insert on portal.person_files, portal.messages to portal_studio;
create policy staff_speaks on portal.person_files for insert to portal_studio with check (kind = 'voice' and portal.staff_may('clients'));
create policy staff_tells on portal.messages for insert to portal_studio with check (kind <> 'signin' and (portal.staff_may('clients') or portal.staff_may('viewings') or portal.staff_may('homes')));
grant update (rules) on portal.settings to portal_studio;
create policy adam_decides on portal.settings for update to portal_studio using (portal.is_owner()) with check (portal.is_owner());

-- Someone signed in
grant select on portal.users, portal.roles, portal.memberships, portal.rooms, portal.room_homes, portal.attendances, portal.diaries, portal.feedback, portal.questions, portal.seller_consents, portal.previews, portal.person_files, portal.settings to portal_person;
create policy own on portal.users for select to portal_person using (id = portal.me() and state = 'active');
create policy own on portal.roles for select to portal_person using (user_id = portal.me() and portal.is_active(portal.me()));
create policy own on portal.memberships for select to portal_person using (user_id = portal.me() and portal.is_active(portal.me()));
create policy own on portal.rooms for select to portal_person using (user_id = portal.me() and portal.is_active(portal.me()));
create policy own on portal.room_homes for select to portal_person using (user_id = portal.me() and portal.is_active(portal.me()));
create policy own on portal.attendances for select to portal_person using (user_id = portal.me() and portal.is_active(portal.me()));
create policy own on portal.diaries for select to portal_person using (user_id = portal.me() and portal.is_active(portal.me()));
create policy own on portal.feedback for select to portal_person using (user_id = portal.me() and portal.is_active(portal.me()));
create policy own on portal.questions for select to portal_person using (user_id = portal.me() and portal.is_active(portal.me()));
create policy own on portal.seller_consents for select to portal_person using (portal.sells(listing_id));
create policy own on portal.previews for select to portal_person using (portal.sells(listing_id) or portal.in_preview(listing_id));
create policy own on portal.person_files for select to portal_person using (user_id = portal.me() and portal.is_active(portal.me()));
create policy everyone_reads on portal.settings for select to portal_person using (portal.is_active(portal.me()));
grant update (name, email, phone, data) on portal.users to portal_person;
create policy own_changes on portal.users for update to portal_person using (id = portal.me() and state = 'active') with check (id = portal.me() and state = 'active');
grant insert (id, user_id, listing_id, viewing_id, start_at, created_at), update (cancelled_at) on portal.attendances to portal_person;
create policy own_signs_up on portal.attendances for insert to portal_person
  with check (user_id = portal.me() and portal.may_read_home(listing_id, coalesce((select h.open from portal.published_homes h where h.listing_id = attendances.listing_id and h.locale = 'sv'), false)));
create policy own_cancels on portal.attendances for update to portal_person using (user_id = portal.me() and portal.is_active(portal.me()) and checked_in_at is null) with check (user_id = portal.me());
grant insert, update on portal.diaries, portal.feedback to portal_person;
create policy own_adds on portal.diaries for insert to portal_person with check (user_id = portal.me() and portal.is_active(portal.me()));
create policy own_changes on portal.diaries for update to portal_person using (user_id = portal.me() and portal.is_active(portal.me())) with check (user_id = portal.me());
create policy own_adds on portal.feedback for insert to portal_person
  with check (user_id = portal.me() and portal.is_active(portal.me()) and exists (select from portal.attendances a where a.id = attendance_id and a.checked_in_at is not null));
create policy own_changes on portal.feedback for update to portal_person using (user_id = portal.me() and portal.is_active(portal.me())) with check (user_id = portal.me());
grant insert (id, user_id, listing_id, kind, text, at) on portal.questions to portal_person;
create policy own_asks on portal.questions for insert to portal_person with check (user_id = portal.me() and portal.is_active(portal.me()));
grant insert on portal.seller_consents, portal.person_files to portal_person;
create policy own_answers on portal.seller_consents for insert to portal_person with check (user_id = portal.me() and how = 'portal' and portal.sells(listing_id));
create policy own_pictures on portal.person_files for insert to portal_person with check (user_id = portal.me() and kind = 'picture' and portal.is_active(portal.me()));

-- The door
grant select, insert, update (seen_at) on portal.users to portal_door;
grant select, insert on portal.roles, portal.memberships to portal_door;
grant select, insert, update (used_at, revoked_at) on portal.invitations to portal_door;
grant select, insert, update (checked_in_at, cancelled_at) on portal.attendances to portal_door;
grant insert on portal.applications, portal.messages to portal_door;
grant select, insert, update, delete on portal.sessions, portal.passkeys, portal.second_factors, portal.challenges to portal_door;
grant select, insert, delete on portal.attempts to portal_door;
create policy door_reads on portal.users for select to portal_door using (true);
create policy door_adds on portal.users for insert to portal_door with check (state = 'active');
create policy door_sees on portal.users for update to portal_door using (state = 'active') with check (true);
create policy door_reads on portal.roles for select to portal_door using (true);
-- A scanned code can only ever make a guest at a viewing.
create policy door_adds on portal.roles for insert to portal_door with check (role = 'viewing' and parts = '{}');
create policy door_reads on portal.memberships for select to portal_door using (as_role = 'viewing');
create policy door_adds on portal.memberships for insert to portal_door with check (as_role = 'viewing');
create policy door_reads on portal.invitations for select to portal_door using (true);
create policy door_adds on portal.invitations for insert to portal_door with check (kind = 'signin' and expires_at <= now() + interval '1 hour');
create policy door_uses on portal.invitations for update to portal_door using (true) with check (true);
create policy door_reads on portal.attendances for select to portal_door using (true);
create policy door_adds on portal.attendances for insert to portal_door with check (true);
create policy door_checks_in on portal.attendances for update to portal_door using (true) with check (true);
create policy door_takes_forms on portal.applications for insert to portal_door with check (handled_at is null);
create policy door_tells on portal.messages for insert to portal_door with check (kind = 'signin');
create policy door on portal.sessions for all to portal_door using (true) with check (true);
create policy door on portal.passkeys for all to portal_door using (true) with check (true);
create policy door on portal.second_factors for all to portal_door using (true) with check (true);
create policy door on portal.challenges for all to portal_door using (true) with check (true);
create policy door on portal.attempts for all to portal_door using (true) with check (true);

/* ---- Forgetting someone ---- */

-- The only way anything about a person is removed. A client may do it to themselves and Adam to a client, never an assistant.
-- Gives back the files that belonged to them, so that those can be thrown away too.
create function portal.forget_person(who text) returns setof text language plpgsql security definer set search_path = '' as $$
begin
  if portal.works_here(who) and not (portal.is_owner() and who <> 'adam') then raise exception 'permission denied: works here'; end if;
  if not (portal.is_owner() or (who = portal.me() and portal.is_active(who))) then raise exception 'permission denied: not yours'; end if;
  perform portal.note('forget', 'users', who);
  return query select f.file->>'path' from portal.person_files f where f.user_id = who;
  update portal.previews set chosen = array_remove(chosen, who) where who = any (chosen);
  delete from portal.users where id = who;
end $$;
create function portal.forget_application(which text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not portal.is_owner() then raise exception 'permission denied: not yours'; end if;
  delete from portal.applications where id = which;
end $$;

/* ---- The log ---- */

-- Who did what to whom. For people only that it happened: what was written stays out, so a forgotten person stays forgotten.
create function portal.note(what text, "where" text, which text) returns void language sql security definer set search_path = '' as $$
  insert into portal.audit_log (by, action, "table", row_id) values (coalesce(nullif(current_setting('role', true), 'none'), session_user) || coalesce(':' || portal.me(), ''), what, "where", which) $$;
create function portal.write_people_audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  one jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  was jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
begin
  if tg_op = 'UPDATE' and was - 'seen_at' = one - 'seen_at' then return null; end if;
  perform portal.note(
    lower(tg_op) || coalesce(' ' || (one->>'role'), ' ' || (one->>'as_role'), case when tg_op = 'UPDATE' and was->>'state' <> one->>'state' then ' ' || (one->>'state') end, ''),
    tg_table_name, coalesce(one->>'user_id', one->>'id', one->>'listing_id', 'rules'));
  return null;
end $$;
revoke all on function portal.note, portal.write_people_audit, portal.forget_person, portal.forget_application from public;
grant execute on function portal.forget_person to portal_person, portal_studio;
grant execute on function portal.forget_application to portal_studio;
grant execute on function portal.note to portal_person, portal_studio, portal_door;
do $$
declare name text;
begin
  foreach name in array array['users', 'roles', 'memberships', 'invitations', 'seller_consents', 'previews', 'settings', 'passkeys', 'second_factors', 'client_cards'] loop
    execute format('create trigger audit after insert or update or delete on portal.%I for each row execute function portal.write_people_audit()', name);
  end loop;
end $$;
