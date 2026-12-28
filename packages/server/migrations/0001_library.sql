-- The library behind the portal. Nobody reads or writes a table without a policy that says so.
--
-- Three roles, taken on inside each transaction:
--   anon             a visitor. Reads the finished pages and nothing else.
--   portal_importer  the reading of Mäklarringen's page. Cannot write in Adam's layer or among his own homes.
--   portal_studio    Adam in the Studio. Cannot change what the source has said.
-- No role can delete anything. A home that is gone is hidden and flagged.

create schema portal;

do $$
declare name text;
begin
  foreach name in array array['anon', 'portal_importer', 'portal_studio'] loop
    if not exists (select from pg_roles where rolname = name) then
      execute format('create role %I nologin noinherit', name);
    end if;
    if not pg_has_role(current_user, name, 'SET') then
      execute format('grant %I to %I', name, current_user);
    end if;
  end loop;
end $$;
revoke all on schema portal from public;
grant usage on schema portal to anon, portal_importer, portal_studio;

-- Written the same way everywhere, because the times are compared as text in the pages.
create function portal.iso(t timestamptz) returns text language sql stable
  return to_char(t at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');

create table portal.stores (
  source text primary key,
  synced_at timestamptz not null,
  agent jsonb
);
create table portal.listings (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  source text not null references portal.stores,
  facts jsonb not null check (facts->>'id' = id),
  slug text not null unique generated always as (facts->>'slug') stored,
  first_seen timestamptz not null,
  last_seen timestamptz not null,
  missing_since timestamptz
);
create index on portal.listings (source);
-- Adam's layer. A table of its own, so that what he writes and what the source says never meet in one row.
create table portal.listing_overrides (
  listing_id text primary key references portal.listings,
  edit jsonb not null check (edit->>'id' = listing_id),
  updated_at timestamptz not null default now()
);
create table portal.profile (
  only_one boolean primary key default true check (only_one),
  edit jsonb not null,
  updated_at timestamptz not null default now()
);
create table portal.media (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  owner text not null check (owner in ('source', 'adam')),
  picture jsonb not null
);
create table portal.documents (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  file jsonb not null
);
create table portal.translations (
  swedish text primary key,
  english text not null
);
create table portal.sync_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  started_by text not null check (started_by in ('schedule', 'adam', 'hand')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'ok', 'failed')),
  report jsonb,
  failed_files jsonb,
  error jsonb
);
create index on portal.sync_runs (started_at desc);
-- Two readings of the same source never run at once.
create unique index one_run_at_a_time on portal.sync_runs (source) where status = 'running';

-- The finished pages, one row per language. All a visitor can ever reach.
create table portal.published (
  locale text primary key check (locale in ('sv', 'en')),
  portal jsonb not null,
  published_at timestamptz not null default now()
);

create table portal.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  by text not null,
  action text not null,
  "table" text not null,
  row_id text not null,
  before jsonb,
  after jsonb
);

alter table portal.stores enable row level security;
alter table portal.listings enable row level security;
alter table portal.listing_overrides enable row level security;
alter table portal.profile enable row level security;
alter table portal.media enable row level security;
alter table portal.documents enable row level security;
alter table portal.translations enable row level security;
alter table portal.sync_runs enable row level security;
alter table portal.published enable row level security;
alter table portal.audit_log enable row level security;

-- Visitor
grant select on portal.published to anon;
create policy everyone_reads on portal.published for select to anon, portal_importer, portal_studio using (true);

-- Import
grant select on portal.stores, portal.listings, portal.listing_overrides, portal.profile, portal.media, portal.documents, portal.translations, portal.sync_runs, portal.published to portal_importer, portal_studio;
create policy staff_reads on portal.stores for select to portal_importer, portal_studio using (true);
create policy staff_reads on portal.listings for select to portal_importer, portal_studio using (true);
create policy staff_reads on portal.listing_overrides for select to portal_importer, portal_studio using (true);
create policy staff_reads on portal.profile for select to portal_importer, portal_studio using (true);
create policy staff_reads on portal.media for select to portal_importer, portal_studio using (true);
create policy staff_reads on portal.documents for select to portal_importer, portal_studio using (true);
create policy staff_reads on portal.translations for select to portal_importer, portal_studio using (true);
create policy staff_reads on portal.sync_runs for select to portal_importer, portal_studio using (true);

grant insert, update on portal.stores, portal.media, portal.documents, portal.sync_runs, portal.published to portal_importer;
grant insert (id, source, facts, first_seen, last_seen, missing_since), update (facts, last_seen, missing_since) on portal.listings to portal_importer;
create policy import_adds on portal.stores for insert to portal_importer with check (source <> 'adam');
create policy import_changes on portal.stores for update to portal_importer using (source <> 'adam') with check (source <> 'adam');
create policy import_adds on portal.listings for insert to portal_importer with check (source <> 'adam');
create policy import_changes on portal.listings for update to portal_importer using (source <> 'adam') with check (source <> 'adam');
create policy import_adds on portal.media for insert to portal_importer with check (owner = 'source');
create policy import_changes on portal.media for update to portal_importer using (owner = 'source') with check (owner = 'source');
create policy import_adds on portal.documents for insert to portal_importer with check (id not like 'ADAM-%');
create policy import_changes on portal.documents for update to portal_importer using (id not like 'ADAM-%') with check (id not like 'ADAM-%');
create policy import_adds on portal.sync_runs for insert to portal_importer with check (true);
-- A finished run is history and stays as it was.
create policy import_finishes on portal.sync_runs for update to portal_importer using (status = 'running') with check (true);
create policy import_publishes on portal.published for insert to portal_importer with check (true);
create policy import_republishes on portal.published for update to portal_importer using (true) with check (true);

-- Adam
grant insert, update on portal.stores, portal.listing_overrides, portal.profile, portal.translations, portal.published to portal_studio;
grant insert (id, source, facts, first_seen, last_seen, missing_since), update (facts, last_seen) on portal.listings to portal_studio;
grant insert on portal.media, portal.documents to portal_studio;
grant select on portal.audit_log to portal_studio;
create policy adam_adds on portal.stores for insert to portal_studio with check (source = 'adam');
create policy adam_changes on portal.stores for update to portal_studio using (source = 'adam') with check (source = 'adam');
create policy adam_adds on portal.listings for insert to portal_studio with check (source = 'adam');
create policy adam_changes on portal.listings for update to portal_studio using (source = 'adam') with check (source = 'adam');
create policy adam_adds on portal.listing_overrides for insert to portal_studio with check (true);
create policy adam_changes on portal.listing_overrides for update to portal_studio using (true) with check (true);
create policy adam_adds on portal.profile for insert to portal_studio with check (true);
create policy adam_changes on portal.profile for update to portal_studio using (true) with check (true);
create policy adam_adds on portal.translations for insert to portal_studio with check (true);
create policy adam_changes on portal.translations for update to portal_studio using (true) with check (true);
create policy adam_adds on portal.media for insert to portal_studio with check (owner = 'adam');
create policy adam_adds on portal.documents for insert to portal_studio with check (id like 'ADAM-%');
create policy adam_publishes on portal.published for insert to portal_studio with check (true);
create policy adam_republishes on portal.published for update to portal_studio using (true) with check (true);
create policy adam_reads on portal.audit_log for select to portal_studio using (true);

-- Every change of a home, of Adam's layer and of his profile is written down by the database itself.
create function portal.write_audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  old_row jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end;
  new_row jsonb := to_jsonb(new);
begin
  -- Being seen again is not a change.
  if old_row - array['last_seen', 'updated_at'] = new_row - array['last_seen', 'updated_at'] then return null; end if;
  insert into portal.audit_log (by, action, "table", row_id, before, after)
  values (coalesce(nullif(current_setting('role', true), 'none'), session_user), lower(tg_op), tg_table_name, coalesce(new_row->>'id', new_row->>'listing_id', 'profile'), old_row, new_row);
  return null;
end $$;
revoke all on function portal.write_audit() from public;
create trigger audit after insert or update on portal.listings for each row execute function portal.write_audit();
create trigger audit after insert or update on portal.listing_overrides for each row execute function portal.write_audit();
create trigger audit after insert or update on portal.profile for each row execute function portal.write_audit();

create function portal.keep_audit() returns trigger language plpgsql as $$
begin
  raise exception 'The audit log can be read but not changed';
end $$;
create trigger keep before update or delete or truncate on portal.audit_log for each statement execute function portal.keep_audit();
