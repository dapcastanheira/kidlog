-- Notification queue, device registration and dispatcher RPCs.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

create or replace function pg_temp.make_user(p_id uuid, p_email text, p_anon boolean default false)
returns void language sql as $$
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, is_anonymous, created_at, updated_at)
  values (p_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          p_email, '{}'::jsonb, p_anon, now(), now());
$$;

create or replace function pg_temp.act_as(p_id uuid, p_email text, p_anon boolean default false)
returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object(
    'sub', p_id, 'role', 'authenticated', 'email', p_email, 'is_anonymous', p_anon)::text, true);
end;
$$;

create or replace function pg_temp.act_as_service()
returns void language plpgsql as $$
begin
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
end;
$$;

grant execute on all functions in schema pg_temp to authenticated, service_role;

select pg_temp.make_user('11111111-1111-1111-1111-111111111111', 'dad@example.com');
select pg_temp.make_user('22222222-2222-2222-2222-222222222222', 'mum@example.com');
select pg_temp.make_user('44444444-4444-4444-4444-444444444444', null, true);

create temp table ids (k text primary key, v text);
grant all on ids to authenticated, service_role;

-- Family with two parents.
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
insert into ids select 'family', public.create_family('The Silvas', 'Europe/Lisbon', 'Daniel', '#C9DDED')::text;
insert into ids select 'calendar', id::text from public.calendars where is_default;
insert into ids select 'invite', token from public.create_invitation((select v::uuid from ids where k = 'family'), 'mum@example.com');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'mum@example.com');
select public.accept_invitation((select v from ids where k = 'invite'), 'Ana', '#D7CBE8');

-- ---------------------------------------------------------------------------
-- Device registration
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ select public.register_push_token('ExponentPushToken[abcdefghijklmnop]', 'android', 'Pixel') $$,
  'A parent can register a phone');
select throws_ok(
  $$ select public.register_push_token('not-a-token', 'android') $$,
  '22023', null, 'Malformed tokens are rejected');

-- Dad signs in on Mum's phone: the token moves to him.
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
select public.register_push_token('ExponentPushToken[abcdefghijklmnop]', 'android', 'Pixel');
select is(
  (select user_id from public.push_tokens where token = 'ExponentPushToken[abcdefghijklmnop]'),
  '11111111-1111-1111-1111-111111111111'::uuid, 'A token moves to whoever signed in last');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'mum@example.com');
select is((select count(*)::int from public.push_tokens), 0, 'Mum no longer sees the moved token');
select public.register_push_token('ExponentPushToken[mumphone1234567]', 'ios', 'iPhone');

select pg_temp.act_as('44444444-4444-4444-4444-444444444444', null, true);
select throws_ok(
  $$ select public.register_push_token('ExponentPushToken[tablet123456789]', 'android') $$,
  '42501', null, 'The anonymous tablet cannot register for push');

-- ---------------------------------------------------------------------------
-- Family activity
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
with e as (
  insert into public.events (family_id, calendar_id, title, starts_at, ends_at, timezone)
  values ((select v::uuid from ids where k = 'family'), (select v::uuid from ids where k = 'calendar'),
          'Swimming lesson', '2026-12-23T17:00:00Z', '2026-12-23T18:00:00Z', 'Europe/Lisbon')
  returning id
) insert into ids select 'event', id::text from e;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'mum@example.com');
select results_eq(
  $$ select title, body from public.notifications where kind = 'family' $$,
  $$ values ('Daniel added Swimming lesson'::text, 'Wed 23 Dec, 17:00'::text) $$,
  'Mum is told when Dad adds an event, in family time');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
select is((select count(*)::int from public.notifications), 0, 'Dad is not notified about his own event');

-- Mum assigns a task to Dad.
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'mum@example.com');
with t as (
  insert into public.tasks (family_id, title) values ((select v::uuid from ids where k = 'family'), 'Pay school trip')
  returning id
) insert into ids select 'task', id::text from t;
insert into public.task_assignments (family_id, task_id, member_id)
select (select v::uuid from ids where k = 'family'), (select v::uuid from ids where k = 'task'), m.id
from public.family_members m where m.user_id = '11111111-1111-1111-1111-111111111111';

select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
select results_eq(
  $$ select title, body, data ->> 'url' from public.notifications $$,
  $$ values ('Ana gave you a task'::text, 'Pay school trip'::text, '/tasks'::text) $$,
  'Dad is told when Mum assigns him a task');
select throws_ok(
  $$ update public.notifications set title = 'hacked' $$,
  '42501', null, 'People can only mark notifications read, not rewrite them');
select lives_ok(
  $$ update public.notifications set read_at = now() $$, 'People can mark their notifications read');

-- Turning off family activity stops these.
update public.notification_preferences set family_activity = false;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'mum@example.com');
insert into public.events (family_id, calendar_id, title, starts_at, ends_at)
values ((select v::uuid from ids where k = 'family'), (select v::uuid from ids where k = 'calendar'),
        'Parents evening', now() + interval '2 days', now() + interval '2 days 1 hour');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
select is((select count(*)::int from public.notifications where title like '%Parents evening'), 0,
  'Family activity can be switched off');

-- ---------------------------------------------------------------------------
-- Dispatcher RPCs
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.dispatch_candidates() $$, '42501', null, 'Parents cannot call the dispatcher');

select pg_temp.act_as_service();
insert into public.event_reminders (family_id, event_id, minutes_before)
values ((select v::uuid from ids where k = 'family'), (select v::uuid from ids where k = 'event'), 30);
select is(
  jsonb_array_length(public.dispatch_candidates('2026-12-23T16:00:00Z') -> 'events'), 1,
  'Events with reminders are offered to the planner');
select is(
  jsonb_array_length(public.dispatch_candidates('2026-12-23T16:00:00Z') -> 'recipients'), 2,
  'Both parents are reminder recipients');

-- Claim and complete.
create temp table claimed as select * from public.claim_due_notifications(100);
select is((select count(*)::int from claimed where 'ExponentPushToken[mumphone1234567]' = any (tokens)), 1,
  'Claimed notifications carry the recipient''s phones');
select is((select count(*)::int from public.claim_due_notifications(100)), 0,
  'A second run does not claim the same notifications');

select public.complete_notifications(
  (select jsonb_agg(jsonb_build_object('id', id, 'status', 'sent')) from claimed),
  array['ExponentPushToken[mumphone1234567]']);
select is((select count(*)::int from public.notifications where id in (select id from claimed) and sent_at is null), 0,
  'Completed notifications are marked sent and dead tokens are removed');

select * from finish();
rollback;
