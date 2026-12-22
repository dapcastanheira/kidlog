-- Browser subscriptions, web push keys and the test notification.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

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

-- A well-formed subscription for the given endpoint.
create or replace function pg_temp.subscribe(p_endpoint text) returns void language sql as $$
  select public.register_web_push(p_endpoint, repeat('B', 87), repeat('a', 22), 'iPhone');
$$;

grant execute on all functions in schema pg_temp to authenticated, service_role;

select pg_temp.make_user('11111111-1111-1111-1111-111111111111', 'dad@example.com');
select pg_temp.make_user('22222222-2222-2222-2222-222222222222', 'mum@example.com');
select pg_temp.make_user('44444444-4444-4444-4444-444444444444', null, true);

create temp table ids (k text primary key, v text);
grant all on ids to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Registration
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
insert into ids select 'family', public.create_family('The Silvas', 'Europe/Lisbon', 'Daniel', '#C9DDED')::text;

select lives_ok($$ select pg_temp.subscribe('https://web.push.apple.com/abc') $$, 'Apple endpoints are accepted');
select lives_ok($$ select pg_temp.subscribe('https://fcm.googleapis.com/fcm/send/abc') $$, 'Google endpoints are accepted');
select throws_ok($$ select pg_temp.subscribe('https://evil.example.com/abc') $$, '22023', null,
  'Other hosts are rejected');
select throws_ok($$ select pg_temp.subscribe('https://evilpush.apple.com.example.com/abc') $$, '22023', null,
  'Lookalike hosts are rejected');
select throws_ok($$ select pg_temp.subscribe('https://fcm.googleapis.com@evil.example.com/abc') $$, '22023', null,
  'Hosts hidden behind credentials are rejected');
select throws_ok($$ select pg_temp.subscribe('http://web.push.apple.com/abc') $$, '22023', null,
  'Plain http is rejected');
select throws_ok(
  $$ select public.register_web_push('https://web.push.apple.com/x', 'short', repeat('a', 22)) $$, '22023', null,
  'Malformed keys are rejected');
select throws_ok($$ select * from public.web_push_subscriptions $$, '42501', null,
  'Subscriptions cannot be read directly');
select throws_ok(
  $$ insert into public.web_push_subscriptions (user_id, endpoint, p256dh, auth)
     values ('11111111-1111-1111-1111-111111111111', 'https://evil.example.com', 'x', 'y') $$,
  '42501', null, 'Subscriptions cannot be written around the RPC');

select pg_temp.act_as('44444444-4444-4444-4444-444444444444', null, true);
select throws_ok($$ select pg_temp.subscribe('https://web.push.apple.com/tablet') $$, '42501', null,
  'The anonymous tablet cannot subscribe');

-- Mum signs in on the browser Dad used; then Dad can no longer remove it.
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'mum@example.com');
select pg_temp.subscribe('https://web.push.apple.com/abc');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
select public.unregister_web_push('https://web.push.apple.com/abc');
select pg_temp.act_as_service();
select is((select user_id from public.web_push_subscriptions where endpoint = 'https://web.push.apple.com/abc'),
  '22222222-2222-2222-2222-222222222222'::uuid, 'A browser belongs to whoever signed in last');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'mum@example.com');
select public.unregister_web_push('https://web.push.apple.com/abc');
select pg_temp.act_as_service();
select is((select count(*)::int from public.web_push_subscriptions where endpoint = 'https://web.push.apple.com/abc'), 0,
  'Signing out removes the browser');

-- ---------------------------------------------------------------------------
-- Keys
-- ---------------------------------------------------------------------------
create temp table first_pair as select public.init_web_push_vapid('PUB1', 'PRIV1') as pair;
select is(public.init_web_push_vapid('PUB2', 'PRIV2'), (select pair from first_pair), 'The first key pair is never replaced');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
select isnt(public.web_push_public_key(), null, 'A signed-in person can read the public key');
select throws_ok($$ select public.dispatch_config() $$, '42501', null, 'Nobody signed in can read the private key');
select throws_ok($$ select public.init_web_push_vapid('a', 'b') $$, '42501', null, 'Nobody signed in can set keys');

-- ---------------------------------------------------------------------------
-- Test notification
-- ---------------------------------------------------------------------------
select public.send_test_notification((select v::uuid from ids where k = 'family'));
select public.send_test_notification((select v::uuid from ids where k = 'family'));
select is((select count(*)::int from public.notifications), 1, 'Pressing the test button twice sends one notification');
select is((select data ->> 'test' from public.notifications), 'true', 'It is marked as a test');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'mum@example.com');
select throws_ok(
  $$ select public.send_test_notification((select v::uuid from ids where k = 'family')) $$, '42501', null,
  'Only parents of the family can send a test');

select * from finish();
rollback;
