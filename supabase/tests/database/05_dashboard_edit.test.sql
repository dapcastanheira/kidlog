-- What the paired tablet may change and delete, and what it still cannot read.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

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
with e as (insert into public.events (family_id, calendar_id, title, starts_at, ends_at)
  select family_id, id, 'Theirs', now(), now() from public.calendars where family_id = pg_temp.id('other_family') returning id)
insert into ids select 'other_event', id::text from e;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
insert into ids select 'family', public.create_family('The Silvas', 'Europe/Lisbon', 'Daniel', '#C9DDED')::text;
insert into ids select 'dad', id::text from public.family_members where user_id = auth.uid();
insert into ids select 'category', id::text from public.task_categories where key = 'household';
with c as (insert into public.children (family_id, first_name) values (pg_temp.id('family'), 'Lea') returning id)
insert into ids select 'child', id::text from c;
insert into ids select 'code', code from public.create_pairing_code(pg_temp.id('family'));

insert into ids select 'health_category', id::text from public.event_categories where family_id = pg_temp.id('family') and key = 'doctor';
with e as (insert into public.events (family_id, calendar_id, title, description, location, starts_at, ends_at, rrule)
  select family_id, id, 'Swimming', 'Bring towel', 'Pool', '2027-01-06 16:00+00', '2027-01-06 17:00+00', 'FREQ=WEEKLY;BYDAY=WE'
  from public.calendars where family_id = pg_temp.id('family') returning id)
insert into ids select 'event', id::text from e;
insert into public.event_attendees (family_id, event_id, member_id) values (pg_temp.id('family'), pg_temp.id('event'), pg_temp.id('dad'));
insert into public.event_reminders (family_id, event_id, minutes_before) values (pg_temp.id('family'), pg_temp.id('event'), 1440);
insert into ids select 'appt', public.save_medical_appointment(pg_temp.id('family'), pg_temp.id('child'),
  '2027-01-07 09:00+00', '2027-01-07 09:30+00', 'Europe/Lisbon', 'Dr. Costa', null, null, 'Rash')::text;
insert into ids select 'appt_event', event_id::text from public.medical_appointments;
insert into ids select 'vacc', public.save_vaccination(pg_temp.id('family'), pg_temp.id('child'), 'MMR', 1, null, '2027-02-01')::text;
insert into ids select 'vacc_event', reminder_event_id::text from public.vaccinations;

select throws_ok($$ select public.dashboard_delete_event(pg_temp.id('event')) $$, '42501', null,
  'A parent account cannot use the tablet functions');

select pg_temp.act_as('44444444-4444-4444-4444-444444444444', null, true);
select throws_ok($$ select public.dashboard_delete_event(pg_temp.id('event')) $$, '42501', null, 'An unpaired device cannot delete');
select public.redeem_pairing_code((select v from ids where k = 'code'));

-- Direct writes stay closed.
update public.events set title = 'Hacked';
select is((select count(*)::int from public.events where title = 'Hacked'), 0, 'Tablet still cannot write the table directly');
select throws_ok($$ select private.require_dashboard_event(pg_temp.id('event')) $$, '42501', null, 'The helper is not callable');

-- One date of a series
select lives_ok($$ select public.dashboard_update_occurrence(pg_temp.id('event'), '2027-01-13 16:00+00', 'Swimming gala',
  '2027-01-13 15:00+00', '2027-01-13 17:00+00') $$, 'Tablet can edit one date');
select is((select title from public.event_exceptions), 'Swimming gala', 'The date has its own title');
select lives_ok($$ select public.dashboard_delete_event(pg_temp.id('event'), '2027-01-13 16:00+00') $$, 'Tablet can cancel one date');
select ok((select is_cancelled from public.event_exceptions), 'The date is cancelled');
select is((select deleted_at from public.events where id = pg_temp.id('event')), null, 'The series stays');

-- Whole event
select lives_ok($$ select public.dashboard_update_event(pg_temp.id('event'), ' Swim class ', '2027-01-06 16:00+00', '2027-01-06 17:00+00',
  false, null, 'Pool', '{}', array[pg_temp.id('child')], 'FREQ=WEEKLY;BYDAY=WE') $$, 'Tablet can edit an event');
select is((select title || '/' || description from public.events where id = pg_temp.id('event')), 'Swim class/Bring towel', 'Title changes, notes are kept');
select results_eq($$ select member_id, child_id from public.event_attendees where event_id = pg_temp.id('event') $$,
  $$ values (null::uuid, pg_temp.id('child')) $$, 'People are replaced');
select is((select minutes_before from public.event_reminders where event_id = pg_temp.id('event')), 1440, 'Reminders are kept');
select is((select count(*)::int from public.event_exceptions), 1, 'Cancelled dates survive when the times stay the same');
select public.dashboard_update_event(pg_temp.id('event'), 'Swim class', '2027-01-06 17:00+00', '2027-01-06 18:00+00', p_rrule => 'FREQ=WEEKLY;BYDAY=WE');
select is((select count(*)::int from public.event_exceptions), 0, 'They are dropped when the series moves');
select throws_ok($$ select public.dashboard_update_event(pg_temp.id('event'), 'x', now(), now(), false, pg_temp.id('health_category')) $$,
  '22023', null, 'A normal event cannot become a health event');
select throws_ok($$ select public.dashboard_update_event(pg_temp.id('other_event'), 'x', now(), now()) $$, '22023', null, 'Not another family''s event');
select throws_ok($$ select public.dashboard_delete_event(pg_temp.id('other_event')) $$, '22023', null, 'Nor delete it');

-- Health
select throws_ok($$ select public.dashboard_update_event(pg_temp.id('appt_event'), 'x', now(), now()) $$, '42501', null,
  'Tablet cannot rewrite a health event');
select lives_ok($$ select public.dashboard_move_appointment(pg_temp.id('appt_event'), '2027-01-08 09:00+00', '2027-01-08 09:30+00') $$,
  'Tablet can move an appointment');
select throws_ok($$ select public.dashboard_move_appointment(pg_temp.id('vacc_event'), now(), now()) $$, '22023', null,
  'A vaccination date only changes in its record');
select is((select count(*)::int from public.medical_appointments), 0, 'Tablet still cannot read appointment details');
select public.dashboard_delete_event(pg_temp.id('vacc_event'));

select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
select is((select a.reason || ' ' || (e.starts_at at time zone 'UTC')::date from public.medical_appointments a join public.events e on e.id = a.event_id),
  'Rash 2027-01-08', 'The details are intact after the move');
select is((select v.deleted_at from public.vaccinations v join public.events e on e.id = v.reminder_event_id where e.deleted_at is not null), null,
  'Deleting a vaccination reminder keeps the vaccination record');

select pg_temp.act_as('44444444-4444-4444-4444-444444444444', null, true);
select public.dashboard_delete_event(pg_temp.id('appt_event'));
select public.dashboard_delete_event(pg_temp.id('event'));
select throws_ok($$ select public.dashboard_delete_event(pg_temp.id('event')) $$, '22023', null, 'A deleted event cannot be deleted twice');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111', 'dad@example.com');
select isnt((select deleted_at from public.medical_appointments), null, 'The appointment goes with its calendar entry');

select public.revoke_dashboard_device((select id from public.dashboard_devices));
select pg_temp.act_as('44444444-4444-4444-4444-444444444444', null, true);
select throws_ok($$ select public.dashboard_delete_event(pg_temp.id('event')) $$, '42501', null, 'An unpaired tablet can no longer delete');

select set_config('role', 'postgres', true);
select * from finish();
rollback;
