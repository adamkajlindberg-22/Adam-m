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
