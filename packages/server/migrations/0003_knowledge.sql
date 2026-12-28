-- Knowledge: the text of the documents, Adam's own answers and rates, talks with the concierge, watches, and what the AI costs.
-- The same roles as before. What someone may be answered from is decided here, row by row: the concierge asks as the reader.

-- Adam's layer on the knowledge base that comes with the code. One row, like his profile.
create table portal.guide (
  only_one boolean primary key default true check (only_one),
  edit jsonb not null,
  updated_at timestamptz not null default now()
);
-- When each page of a source was last read by the portal itself, and which of our quotes no longer stand there.
create table portal.knowledge_sources (
  url text primary key check (url like 'https://%'),
  checked_at timestamptz not null,
  ok boolean not null,
  lost jsonb not null default '[]'
);
-- Which version of a file the portal has read, and what an annual report says in figures. Apart from the files themselves,
-- because a document that Adam has put in is his, while the reading of it is the import's.
create table portal.document_reads (
  document_id text primary key references portal.documents,
  hash text not null,
  report jsonb,
  read_at timestamptz not null default now()
);
create table portal.document_pages (
  document_id text not null references portal.documents,
  page int not null check (page > 0),
  text text not null,
  scanned boolean not null default false,
  primary key (document_id, page)
);

create table portal.conversations (
  id portal.key_id primary key,
  user_id text not null references portal.users on delete cascade,
  listing_id text references portal.listings,
  started_at timestamptz not null default now(),
  -- Set when the client sends the talk to Adam. Until then nobody else can read it.
  shared_at timestamptz,
  unique (id, user_id)
);
create index on portal.conversations (user_id);
create table portal.conversation_turns (
  id portal.key_id primary key,
  conversation_id text not null,
  user_id text not null,
  -- The question, the answer and its sources.
  turn jsonb not null,
  at timestamptz not null default now(),
  foreign key (conversation_id, user_id) references portal.conversations (id, user_id) on delete cascade
);
create index on portal.conversation_turns (conversation_id);
create table portal.saved_searches (
  id portal.key_id primary key,
  user_id text not null references portal.users on delete cascade,
  wish jsonb not null,
  created_at timestamptz not null default now()
);
create index on portal.saved_searches (user_id);
-- Saved homes, the figures from the calculator and places to measure from. The client's own.
create table portal.plans (
  user_id text primary key references portal.users on delete cascade,
  plan jsonb not null
);
create table portal.ai_usage (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  -- Whose question it was goes when they do. The cost stays.
  user_id text references portal.users on delete set null,
  kind text not null check (kind in ('chat', 'picture')),
  tokens jsonb not null default '{}',
  cost numeric not null check (cost >= 0)
);
create index on portal.ai_usage (at);

do $$
declare name text;
begin
  foreach name in array array['guide', 'knowledge_sources', 'document_reads', 'document_pages', 'conversations', 'conversation_turns', 'saved_searches', 'plans', 'ai_usage'] loop
    execute format('alter table portal.%I enable row level security', name);
  end loop;
end $$;

-- General knowledge. It goes out with the pages, and is changed only by those who may change homes.
grant select on portal.guide to portal_studio, portal_importer;
grant insert, update on portal.guide to portal_studio;
create policy staff_reads on portal.guide for select to portal_studio using (portal.is_staff());
create policy import_reads on portal.guide for select to portal_importer using (true);
create policy adam_adds on portal.guide for insert to portal_studio with check (portal.staff_may('homes'));
create policy adam_changes on portal.guide for update to portal_studio using (portal.staff_may('homes')) with check (portal.staff_may('homes'));
create function portal.write_guide_audit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into portal.audit_log (by, action, "table", row_id, before, after)
  values (coalesce(nullif(current_setting('role', true), 'none'), session_user) || coalesce(':' || portal.me(), ''), lower(tg_op), 'guide', 'guide', case when tg_op = 'UPDATE' then old.edit end, new.edit);
  return null;
end $$;
revoke all on function portal.write_guide_audit() from public;
create trigger audit after insert or update on portal.guide for each row execute function portal.write_guide_audit();
grant select, insert, update on portal.knowledge_sources to portal_importer;
grant select on portal.knowledge_sources to portal_studio;
create policy import_all on portal.knowledge_sources for all to portal_importer using (true) with check (true);
create policy staff_reads on portal.knowledge_sources for select to portal_studio using (portal.is_staff());

grant select, insert, update on portal.document_reads to portal_importer;
grant select on portal.document_reads to portal_studio;
create policy import_all on portal.document_reads for all to portal_importer using (true) with check (true);
create policy staff_reads on portal.document_reads for select to portal_studio using (portal.is_staff());

-- The text of a document is read by those who may open the document, and by nobody else. The rule is asked for, not repeated.
grant select, insert, update on portal.document_pages to portal_importer;
grant select on portal.document_pages to portal_person, portal_studio;
create policy import_all on portal.document_pages for all to portal_importer using (true) with check (true);
create policy as_the_document on portal.document_pages for select to portal_person, portal_studio using (exists (select from portal.document_access d where d.document_id = document_pages.document_id));

-- Talks. The client's own, until they are sent to Adam.
grant select, insert, delete on portal.conversations to portal_person;
grant update (listing_id, shared_at) on portal.conversations to portal_person;
grant select, insert on portal.conversation_turns to portal_person;
grant select on portal.conversations, portal.conversation_turns to portal_studio;
create policy own on portal.conversations for select to portal_person using (user_id = portal.me() and portal.is_active(portal.me()));
create policy own_starts on portal.conversations for insert to portal_person with check (user_id = portal.me() and portal.is_active(portal.me()));
create policy own_shares on portal.conversations for update to portal_person using (user_id = portal.me() and portal.is_active(portal.me())) with check (user_id = portal.me());
create policy own_forgets on portal.conversations for delete to portal_person using (user_id = portal.me() and portal.is_active(portal.me()));
create policy own on portal.conversation_turns for select to portal_person using (user_id = portal.me() and portal.is_active(portal.me()));
create policy own_adds on portal.conversation_turns for insert to portal_person with check (user_id = portal.me() and portal.is_active(portal.me()));
create policy only_sent on portal.conversations for select to portal_studio using (shared_at is not null and portal.staff_may('clients'));
create policy only_sent on portal.conversation_turns for select to portal_studio
  using (exists (select from portal.conversations c where c.id = conversation_id and c.shared_at is not null and at <= c.shared_at) and portal.staff_may('clients'));

-- Watches. The client is told that Adam sees them: they are how he knows what to call about.
grant select, insert, update, delete on portal.saved_searches to portal_person;
grant select on portal.saved_searches to portal_studio;
create policy own on portal.saved_searches for all to portal_person using (user_id = portal.me() and portal.is_active(portal.me())) with check (user_id = portal.me() and portal.is_active(portal.me()));
create policy staff_reads on portal.saved_searches for select to portal_studio using (portal.staff_may('clients') or portal.staff_may('homes'));
grant select, insert, update on portal.plans to portal_person;
create policy own on portal.plans for all to portal_person using (user_id = portal.me() and portal.is_active(portal.me())) with check (user_id = portal.me() and portal.is_active(portal.me()));

-- What the AI has cost. Only Adam sees the rows; the ceiling needs no more than the sum.
grant insert (user_id, kind, tokens, cost) on portal.ai_usage to portal_person, portal_studio;
grant select on portal.ai_usage to portal_studio;
create policy own_adds on portal.ai_usage for insert to portal_person with check (user_id = portal.me() and portal.is_active(portal.me()));
create policy staff_adds on portal.ai_usage for insert to portal_studio with check (user_id = portal.me() and portal.is_staff());
create policy adam_reads on portal.ai_usage for select to portal_studio using (portal.is_owner());
create function portal.ai_spent() returns table (month numeric, mine_today bigint) language sql stable security definer set search_path = '' as $$
  select coalesce(sum(cost), 0), count(*) filter (where user_id = portal.me() and at > now() - interval '24 hours')
  from portal.ai_usage where at >= date_trunc('month', now() at time zone 'Europe/Stockholm') at time zone 'Europe/Stockholm' $$;
revoke all on function portal.ai_spent() from public;
grant execute on function portal.ai_spent() to portal_person, portal_studio;
