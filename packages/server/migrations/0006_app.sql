-- The app: which phones a client wants to be told on, and a role that can do nothing but tell them.
--   portal_sender  takes the notices that wait for a phone, one at a time. It reaches no table at all, only the three
--                  functions below, so it never sees a name, an address or what a message is about beyond its kind.

do $$
begin
  if not exists (select from pg_roles where rolname = 'portal_sender') then create role portal_sender nologin noinherit; end if;
  if not pg_has_role(current_user, 'portal_sender', 'SET') then execute format('grant portal_sender to %I', current_user); end if;
end $$;
grant usage on schema portal to portal_sender;

-- A phone belongs to the session it was signed in with. Signing out, a pause or a removal takes it away at once.
create table portal.devices (
  token text primary key check (length(token) between 32 and 4096),
  user_id text not null references portal.users on delete cascade,
  session_id text not null references portal.sessions on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create index on portal.devices (user_id);
create index on portal.devices (session_id);
alter table portal.devices enable row level security;
grant select, insert, update, delete on portal.devices to portal_door;
create policy door on portal.devices for all to portal_door using (true) with check (true);

create function portal.has_app(who text) returns boolean language sql stable security definer set search_path = '' as
  $$ select case when exists (select from portal.devices d join portal.sessions s on s.id = d.session_id where d.user_id = who and s.expires_at > now()) then true end $$;

-- Takes what waits, so that two senders never tell the same thing twice. What has waited half a day is no longer news.
create function portal.take_pushes(most int) returns table (id text, kind text, language text, phones jsonb) language sql security definer set search_path = '' as $$
  with due as (
    select m.id from portal.messages m join portal.users u on u.id = m.user_id
    where m.sent_at is null and m.message->>'channel' = 'push' and m.at > now() - interval '12 hours' and u.state = 'active'
    order by m.at limit most for update of m skip locked),
  taken as (update portal.messages m set sent_at = now() from due where m.id = due.id returning m.id, m.kind, m.user_id)
  select t.id::text, t.kind, coalesce(u.data->>'language', 'sv'),
    (select coalesce(jsonb_agg(jsonb_build_object('token', d.token, 'platform', d.platform)), '[]')
     from portal.devices d join portal.sessions s on s.id = d.session_id where d.user_id = t.user_id and s.expires_at > now())
  from taken t join portal.users u on u.id = t.user_id $$;
-- The phones could not be reached this time.
create function portal.give_back_push(which text) returns void language sql security definer set search_path = '' as
  $$ update portal.messages set sent_at = null where id = which and message->>'channel' = 'push' $$;
-- The app is no longer on that phone.
create function portal.drop_device(gone text) returns void language sql security definer set search_path = '' as
  $$ delete from portal.devices where token = gone $$;

revoke all on function portal.has_app(text), portal.take_pushes(int), portal.give_back_push(text), portal.drop_device(text) from public;
grant execute on function portal.has_app(text) to portal_studio, portal_person, portal_door;
grant execute on function portal.take_pushes(int), portal.give_back_push(text), portal.drop_device(text) to portal_sender;

/* ---- Those who try the app for a store ---- */

-- They are clients like any other, except that they are no part of any number. A visitor nobody knows is counted.
create function portal.is_counted(who text) returns boolean language sql stable security definer set search_path = '' as $$
  select not portal.works_here(who) and not exists (select from portal.users u where u.id = who and coalesce((u.data->>'trial')::boolean, false)) $$;
revoke all on function portal.is_counted(text) from public;
create or replace function portal.buyers_like(home jsonb, besides text[]) returns int language sql stable security definer set search_path = '' as $$
  select count(distinct s.user_id)::int from portal.saved_searches s join portal.users u on u.id = s.user_id
  where u.state = 'active' and portal.is_counted(s.user_id) and s.user_id <> all (besides) and portal.suits(home, s.wish) $$;
create or replace function portal.sale_numbers(listing text) returns jsonb language sql stable security definer set search_path = '' as $$
  with counted as (
    select u.id from portal.users u
    where portal.is_counted(u.id) and not exists (select from portal.memberships m where m.user_id = u.id and m.listing_id = listing and m.as_role = 'seller')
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
create or replace function portal.count_view(listing text) returns void language sql security definer set search_path = '' as $$
  insert into portal.home_views (listing_id, day, n)
  select h.listing_id, (now() at time zone 'Europe/Stockholm')::date, 1 from portal.published_homes h
  where h.listing_id = listing and h.locale = 'sv' and h.open and portal.is_counted(portal.me()) and not portal.sells(listing)
  on conflict (listing_id, day) do update set n = portal.home_views.n + 1 $$;
