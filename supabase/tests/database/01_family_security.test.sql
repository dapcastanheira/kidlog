-- Security and workflow tests for KIDLOG's database layer.
-- Run with: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

-- ---------------------------------------------------------------------------
-- Test helpers
-- ---------------------------------------------------------------------------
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

create or replace function pg_temp.act_as_postgres()
returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

grant execute on all functions in schema pg_temp to authenticated;

select pg_temp.make_user('11111111-1111-1111-1111-111111111111', 'dad@example.com');
select pg_temp.make_user('22222222-2222-2222-2222-222222222222', 'mum@example.com');
select pg_temp.make_user('33333333-3333-3333-3333-333333333333', 'stranger@example.com');
select pg_temp.make_user('44444444-4444-4444-4444-444444444444', null, true);

create temp table ids (k text primary key, v text);
grant all on ids to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Dad creates the family
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');

insert into ids select 'family', public.create_family('The Silvas', 'Europe/Lisbon', 'Daniel', '#C9DDED')::text;

insert into ids select 'calendar', id::text from public.calendars where is_default;
select is(
  (select role::text from public.family_members where user_id = auth.uid()),
  'admin', 'Family creator becomes admin');
select is(
  (select count(*)::int from public.event_categories where family_id = (select v::uuid from ids where k = 'family')),
  8, 'Eight default event categories are created');
select is(
  (select count(*)::int from public.calendars where family_id = (select v::uuid from ids where k = 'family') and is_default),
  1, 'A default family calendar exists');
select throws_ok(
  $$ select public.create_family('Bad zone', 'Mars/Olympus') $$,
  '22023', null, 'Unknown time zones are rejected');

-- ---------------------------------------------------------------------------
-- 2. Invitations
-- ---------------------------------------------------------------------------
insert into ids select 'invite', token from public.create_invitation((select v::uuid from ids where k = 'family'), 'mum@example.com');
insert into ids select 'open_invite', token from public.create_invitation((select v::uuid from ids where k = 'family'));

select is(
  (select count(*)::int from public.family_invitations where token_hash = (select v from ids where k = 'invite')),
  0, 'Invitation tokens are stored only as hashes');

select pg_temp.act_as('33333333-3333-3333-3333-333333333333', 'stranger@example.com');
select throws_ok(
  $$ select public.accept_invitation((select v from ids where k = 'invite')) $$,
  '42501', null, 'An invitation addressed to Mum cannot be used by someone else');
select is(
  (select count(*)::int from public.family_invitations), 0,
  'Non-admins cannot list invitations');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'mum@example.com');
select is(
  (select family_name from public.preview_invitation((select v from ids where k = 'invite'))),
  'The Silvas', 'Invite preview shows the family name');
select is(
  public.accept_invitation((select v from ids where k = 'invite'), 'Ana', '#D7CBE8'),
  (select v::uuid from ids where k = 'family'), 'Mum accepts the invitation');
select is(
  (select role::text from public.family_members where user_id = auth.uid()),
  'parent', 'Mum joins as a parent');
select throws_ok(
  $$ select public.accept_invitation((select v from ids where k = 'invite')) $$,
  '22023', null, 'An invitation cannot be used twice');
select throws_ok(
  $$ select public.create_invitation((select v::uuid from ids where k = 'family'), 'x@example.com') $$,
  '42501', null, 'Only admins can invite');
select throws_ok(
  $$ update public.family_members set role = 'admin' where user_id = auth.uid() $$,
  '42501', null, 'A parent cannot promote themselves to admin');

-- ---------------------------------------------------------------------------
-- 3. Child, event and shared calendar
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');

insert into public.children (family_id, first_name, date_of_birth, color)
values ((select v::uuid from ids where k = 'family'), 'Lea', '2022-03-14', '#F2C9B8');
insert into ids select 'child_id', id::text from public.children where first_name = 'Lea';

with e as (
  insert into public.events (family_id, calendar_id, category_id, title, starts_at, ends_at, timezone, rrule)
  select f.id, c.id, cat.id, 'Swimming', '2026-12-23 16:00+00', '2026-12-23 17:00+00', 'Europe/Lisbon', 'FREQ=WEEKLY;BYDAY=WE'
  from public.families f
  join public.calendars c on c.family_id = f.id and c.is_default
  join public.event_categories cat on cat.family_id = f.id and cat.key = 'activities'
  where f.id = (select v::uuid from ids where k = 'family')
  returning id
)
insert into ids select 'event', id::text from e;

select is(
  (select created_by from public.events where id = (select v::uuid from ids where k = 'event')),
  '11111111-1111-1111-1111-111111111111'::uuid, 'created_by is stamped from the JWT');

insert into public.event_attendees (family_id, event_id, child_id)
values ((select v::uuid from ids where k = 'family'), (select v::uuid from ids where k = 'event'), (select v::uuid from ids where k = 'child_id'));

select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'mum@example.com');
select is(
  (select title from public.events where id = (select v::uuid from ids where k = 'event')),
  'Swimming', 'Mum sees the event Dad created');
select lives_ok(
  $$ update public.events set location = 'City pool' where id = (select v::uuid from ids where k = 'event') $$,
  'Mum can edit the shared event');
select is(
  (select updated_by from public.events where id = (select v::uuid from ids where k = 'event')),
  '22222222-2222-2222-2222-222222222222'::uuid, 'updated_by records Mum');

-- ---------------------------------------------------------------------------
-- 4. Health records
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');

insert into ids select 'appt', public.save_medical_appointment(
  (select v::uuid from ids where k = 'family'), (select v::uuid from ids where k = 'child_id'),
  '2027-01-10 09:30+00', '2027-01-10 10:00+00', 'Europe/Lisbon',
  'Dr. Costa', 'Clinic Norte', 'Rua A 1', 'Check-up', 'Bring vaccination booklet')::text;

insert into ids select 'vacc', public.save_vaccination(
  (select v::uuid from ids where k = 'family'), (select v::uuid from ids where k = 'child_id'),
  'MMR', 2, null, '2027-02-01', 'Clinic Norte', null, true)::text;

select is(
  (select e.sensitivity::text || '|' || coalesce(e.location, '-') || '|' || e.title
   from public.medical_appointments a join public.events e on e.id = a.event_id
   where a.id = (select v::uuid from ids where k = 'appt')),
  'health|-|Doctor appointment · Lea', 'Appointment creates a scrubbed calendar event');
select ok(
  (select reminder_event_id is not null from public.vaccinations where id = (select v::uuid from ids where k = 'vacc')),
  'Vaccination with a next date gets a calendar reminder');
select is(
  (select count(*)::int from public.event_reminders er join public.medical_appointments a on a.event_id = er.event_id
   where a.id = (select v::uuid from ids where k = 'appt')),
  2, 'Appointment reminders are stored');
select ok(
  (select count(*) > 0 from public.audit_log where table_name = 'vaccinations'
     and record_id = (select v::uuid from ids where k = 'vacc') and changed_by = auth.uid()),
  'Vaccination changes are written to the audit log with the author');

select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'mum@example.com');
select is(
  (select doctor_name from public.medical_appointments where id = (select v::uuid from ids where k = 'appt')),
  'Dr. Costa', 'Mum can see the appointment details');
select is(
  (select count(*)::int from public.vaccinations), 1, 'Mum can see the vaccination');
select is(
  (select count(*)::int from public.audit_log), 0, 'Parents who are not admin cannot read the audit log');

-- ---------------------------------------------------------------------------
-- 5. Outsider gets nothing (spec acceptance: "Access denied by backend RLS")
-- ---------------------------------------------------------------------------
select pg_temp.act_as('33333333-3333-3333-3333-333333333333', 'stranger@example.com');
select is((select count(*)::int from public.families), 0, 'Outsider cannot see the family');
select is((select count(*)::int from public.children), 0, 'Outsider cannot see children');
select is((select count(*)::int from public.events), 0, 'Outsider cannot see events');
select is((select count(*)::int from public.medical_appointments), 0, 'Outsider cannot see medical appointments');
select is((select count(*)::int from public.vaccinations), 0, 'Outsider cannot see vaccinations');
select is((select count(*)::int from public.profiles where id <> auth.uid()), 0, 'Outsider cannot see family profiles');
select throws_ok(
  $$ insert into public.events (family_id, calendar_id, title, starts_at, ends_at)
     values ((select v::uuid from ids where k = 'family'), (select v::uuid from ids where k = 'calendar'), 'Intrusion', now(), now()) $$,
  '42501', null, 'Outsider cannot write into the family calendar');
select throws_ok(
  $$ insert into public.children (family_id, first_name) values ((select v::uuid from ids where k = 'family'), 'Fake') $$,
  '42501', null, 'Outsider cannot add a child to the family');
select throws_ok(
  $$ select public.save_medical_appointment((select v::uuid from ids where k = 'family'), (select v::uuid from ids where k = 'child_id'),
     now(), now(), 'Europe/Lisbon') $$,
  '42501', null, 'Outsider cannot create a medical appointment');
select throws_ok(
  $$ select public.set_task_completed(gen_random_uuid(), true) $$,
  '42501', null, 'Outsider cannot complete tasks');

-- ---------------------------------------------------------------------------
-- 6. Tablet pairing and dashboard role
-- ---------------------------------------------------------------------------
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
insert into ids select 'code', code from public.create_pairing_code((select v::uuid from ids where k = 'family'));
with t as (
  insert into public.tasks (family_id, title) values ((select v::uuid from ids where k = 'family'), 'Book pediatrician') returning id
)
insert into ids select 'task', id::text from t;

select pg_temp.act_as('44444444-4444-4444-4444-444444444444', null, true);
select throws_ok(
  $$ select public.redeem_pairing_code('000000x') $$,
  '22023', null, 'A wrong pairing code is rejected');
select is(
  (select family_id from public.redeem_pairing_code((select v from ids where k = 'code'))),
  (select v::uuid from ids where k = 'family'), 'Tablet pairs with the code');
select is((select count(*)::int from public.events where deleted_at is null), 3, 'Tablet sees family events');
select is((select count(*)::int from public.medical_appointments), 0, 'Tablet cannot read medical appointment details');
select is((select count(*)::int from public.vaccinations), 0, 'Tablet cannot read vaccination records');
select is((select count(*)::int from public.dashboard_widgets), 14, 'Tablet gets default widgets for three modes');
select throws_ok(
  $$ insert into public.events (family_id, calendar_id, title, starts_at, ends_at)
     values ((select v::uuid from ids where k = 'family'), (select v::uuid from ids where k = 'calendar'), 'Tablet edit', now(), now()) $$,
  '42501', null, 'Tablet cannot create events');
select is(
  (select status::text from public.set_task_completed((select v::uuid from ids where k = 'task'), true)),
  'done', 'Tablet can tick off a task');
select throws_ok(
  $$ select public.create_family('Tablet family') $$,
  '42501', null, 'Anonymous tablet session cannot create a family');

select pg_temp.act_as_postgres();
select * from finish();
rollback;
