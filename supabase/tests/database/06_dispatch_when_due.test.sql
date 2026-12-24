-- The cron tick calls the dispatcher only when something may be due.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, is_anonymous, created_at, updated_at)
values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'dad@example.com', '{}'::jsonb, false, now(), now());
select set_config('role', 'authenticated', true), set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated","email":"dad@example.com"}', true);
create temp table ids (k text primary key, v uuid);
insert into ids select 'family', public.create_family('The Silvas', 'Europe/Prague', 'Daniel', '#C9DDED');
insert into ids select 'calendar', id from public.calendars where is_default;
reset role;

-- Anything already waiting in the live database must not affect the checks.
update public.events set deleted_at = now() where family_id <> (select v from ids where k = 'family');
update public.tasks set deleted_at = now() where family_id <> (select v from ids where k = 'family');
update public.notifications set sent_at = now() where sent_at is null;

create or replace function pg_temp.due(p text) returns boolean language sql as
  $$ select private.dispatch_may_be_due(p::timestamptz) $$;

select ok(not pg_temp.due('2030-06-01 10:00+00'), 'Nothing planned: no call');

insert into public.events (id, family_id, calendar_id, title, starts_at, ends_at, timezone, rrule) values
  ('a0000000-0000-0000-0000-000000000001', (select v from ids where k = 'family'), (select v from ids where k = 'calendar'),
   'Dentist', '2030-06-03 10:00+00', '2030-06-03 11:00+00', 'Europe/Prague', null),
  -- 17:00 in Prague: 16:00 UTC in winter, 15:00 UTC in summer.
  ('a0000000-0000-0000-0000-000000000002', (select v from ids where k = 'family'), (select v from ids where k = 'calendar'),
   'Swimming', '2030-01-02 16:00+00', '2030-01-02 17:00+00', 'Europe/Prague', 'FREQ=WEEKLY;BYDAY=WE');
insert into public.event_reminders (family_id, event_id, minutes_before) values
  ((select v from ids where k = 'family'), 'a0000000-0000-0000-0000-000000000001', 1440),
  ((select v from ids where k = 'family'), 'a0000000-0000-0000-0000-000000000002', 30);

select ok(pg_temp.due('2030-06-02 10:00+00'), 'Single event: due at its reminder time');
select ok(pg_temp.due('2030-06-02 09:59:30+00'), 'Single event: due in the minute before');
select ok(not pg_temp.due('2030-06-02 09:50+00'), 'Single event: not ten minutes early');
select ok(not pg_temp.due('2030-06-02 10:10+00'), 'Single event: not long after');
select ok(pg_temp.due('2030-01-09 15:30+00'), 'Weekly event: due in winter time');
select ok(pg_temp.due('2030-07-10 14:30+00'), 'Weekly event: same clock time in summer');
select ok(not pg_temp.due('2030-07-10 15:30+00'), 'Weekly event: not an hour late in summer');

insert into public.event_exceptions (family_id, event_id, original_start, starts_at, ends_at) values
  ((select v from ids where k = 'family'), 'a0000000-0000-0000-0000-000000000002',
   '2030-07-10 15:00+00', '2030-07-10 08:00+00', '2030-07-10 09:00+00');
select ok(pg_temp.due('2030-07-10 07:30+00'), 'A moved occurrence is due at its new time');

insert into public.tasks (id, family_id, title, due_at, reminder_minutes_before) values
  ('b0000000-0000-0000-0000-000000000001', (select v from ids where k = 'family'), 'Pack bag', '2030-06-05 18:00+00', 60);
select ok(pg_temp.due('2030-06-05 17:00+00') and pg_temp.due('2030-06-05 18:00+00'), 'Task: due at the heads-up and at the due time');
update public.tasks set status = 'done' where id = 'b0000000-0000-0000-0000-000000000001';
select ok(not pg_temp.due('2030-06-05 18:00+00'), 'A finished task is not due');

insert into public.notifications (family_id, user_id, kind, title, dedupe_key, scheduled_for) values
  ((select v from ids where k = 'family'), '11111111-1111-1111-1111-111111111111', 'family', 'Hello', 'test:06', '2030-06-07 07:00+00');
select ok(not pg_temp.due('2030-06-07 06:59+00'), 'A message held for quiet hours waits');
select ok(pg_temp.due('2030-06-07 07:00+00'), 'A waiting message is sent when its time comes');
update public.notifications set sent_at = '2030-06-07 07:00+00' where dedupe_key = 'test:06';
select ok(not pg_temp.due('2030-06-07 07:01+00'), 'A sent message is not due again');

select is((select command from cron.job where jobname = 'kidlog-dispatch-notifications'),
  'select private.dispatch_tick()', 'The cron job uses the check');

select * from finish();
rollback;
