-- What the paired tablet may add, and what it still cannot read.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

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
grant execute on all functions in schema pg_temp to authenticated;

select pg_temp.make_user('11111111-1111-1111-1111-111111111111', 'dad@example.com');
select pg_temp.make_user('33333333-3333-3333-3333-333333333333', 'stranger@example.com');
select pg_temp.make_user('44444444-4444-4444-4444-444444444444', null, true);

create temp table ids (k text primary key, v text);
grant all on ids to authenticated;
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select v::uuid from ids where k = p $$;
grant execute on function pg_temp.id(text) to authenticated;

-- Another family, to prove nothing crosses over.
select pg_temp.act_as('33333333-3333-3333-3333-333333333333', 'stranger@example.com');
insert into ids select 'other_family', public.create_family('Others', 'Europe/Berlin', 'Sam', '#C9DDED')::text;
with c as (insert into public.children (family_id, first_name) values (pg_temp.id('other_family'), 'Max') returning id)
insert into ids select 'other_child', id::text from c;
insert into ids select 'other_category', id::text from public.task_categories where key = 'household';

select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
insert into ids select 'family', public.create_family('The Silvas', 'Europe/Lisbon', 'Daniel', '#C9DDED')::text;
insert into ids select 'dad', id::text from public.family_members where user_id = auth.uid();
insert into ids select 'category', id::text from public.task_categories where key = 'household';
with c as (insert into public.children (family_id, first_name) values (pg_temp.id('family'), 'Lea') returning id)
insert into ids select 'child', id::text from c;
insert into ids select 'code', code from public.create_pairing_code(pg_temp.id('family'));

select throws_ok($$ select public.dashboard_create_shopping_item('Milk') $$, '42501', null,
  'A parent account cannot use the tablet functions');

select pg_temp.act_as('44444444-4444-4444-4444-444444444444', null, true);
select throws_ok($$ select public.dashboard_create_task('Too early') $$, '42501', null,
  'An unpaired device cannot add anything');
select public.redeem_pairing_code((select v from ids where k = 'code'));

-- Shopping list
select lives_ok($$ select public.dashboard_create_shopping_item(' Milk ') $$, 'Tablet can add a shopping item');
select is((select title from public.shopping_items where family_id = pg_temp.id('family')), 'Milk',
  'The item lands on the tablet''s own family list');
select throws_ok($$ select public.dashboard_create_shopping_item('  ') $$, '23514', null, 'An empty item is refused');
select throws_ok($$ insert into public.children (family_id, first_name) values (pg_temp.id('family'), 'Eva') $$, '42501', null,
  'Tablet cannot add a child');

-- Task
select lives_ok($$ select public.dashboard_create_task('Buy nappies', null, pg_temp.id('category'), pg_temp.id('child'),
  'high', now(), 'FREQ=WEEKLY', array[pg_temp.id('dad')]) $$, 'Tablet can add a task');
select is((select count(*)::int from public.task_assignments where member_id = pg_temp.id('dad')), 1, 'The task is assigned');
select throws_ok($$ select public.dashboard_create_task('x', null, null, pg_temp.id('other_child')) $$, '42501', null,
  'A task cannot point at another family''s child');
select throws_ok($$ select public.dashboard_create_task('x', null, pg_temp.id('other_category')) $$, '22023', null,
  'A task cannot use another family''s category');

-- Doctor appointment
select lives_ok($$ select public.dashboard_create_appointment(pg_temp.id('child'), now(), now() + interval '30 minutes',
  'Dr. Costa', 'City clinic', null, 'Rash') $$, 'Tablet can add a doctor appointment');
select is((select title from public.events where sensitivity = 'health'), 'Doctor appointment · Lea',
  'The calendar shows a neutral title');
select is((select count(*)::int from public.medical_appointments), 0, 'Tablet cannot read the appointment details back');
select throws_ok($$ select public.dashboard_create_appointment(pg_temp.id('other_child'), now(), now()) $$, '22023', null,
  'No appointments for another family''s child');

-- Vaccination
select lives_ok($$ select public.dashboard_create_vaccination(pg_temp.id('child'), 'MMR', 1, current_date, current_date + 60) $$,
  'Tablet can add a vaccination');
select is((select count(*)::int from public.vaccinations), 0, 'Tablet cannot read the vaccination back');
select is((select count(*)::int from public.events where title = 'Vaccination due · Lea' and all_day), 1,
  'The next dose is on the calendar');
select throws_ok($$ select public.dashboard_create_vaccination(pg_temp.id('child'), 'MMR') $$, '23514', null,
  'A vaccination needs a date');
select throws_ok($$ select public.dashboard_create_vaccination(pg_temp.id('other_child'), 'MMR', 1, current_date) $$, '22023', null,
  'No vaccinations for another family''s child');

-- A parent sees everything that was typed on the tablet.
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
select is((select reason from public.medical_appointments), 'Rash', 'Parent can read the appointment details');
select is((select count(*)::int from public.event_reminders r join public.medical_appointments a on a.event_id = r.event_id), 2,
  'The appointment has its two default reminders');
select isnt((select reminder_event_id from public.vaccinations), null, 'The vaccination is linked to its reminder');

-- Unpairing ends it.
select public.revoke_dashboard_device((select id from public.dashboard_devices));
select pg_temp.act_as('44444444-4444-4444-4444-444444444444', null, true);
select throws_ok($$ select public.dashboard_create_task('After unpairing') $$, '42501', null, 'An unpaired tablet can no longer add tasks');
select throws_ok($$ select public.dashboard_create_shopping_item('Milk') $$, '42501', null, 'An unpaired tablet can no longer add shopping items');

select set_config('role', 'postgres', true);
select * from finish();
rollback;
