-- Run the notification dispatcher only when it may have something to do.
--
-- Calling the Edge Function every minute, day and night, produced most of the
-- project's remaining API and function logs. The cron job still ticks every
-- minute, but now asks the database first and only then makes the HTTP call.
--
-- dispatch_may_be_due() may say yes too often, never too rarely on purpose:
-- planReminders() (packages/shared/src/reminders.ts) stays the one place that
-- decides what is sent. As a safety net the dispatcher also runs every 15
-- minutes regardless, which is exactly how far back planReminders() looks, so
-- a reminder this check fails to foresee is late, not lost.

create or replace function private.dispatch_may_be_due(p_now timestamptz default now())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    -- Queued and waiting to be sent (same test as claim_due_notifications).
    exists (
      select 1 from public.notifications n
      where n.sent_at is null and n.failed_at is null
        and n.scheduled_for <= p_now
        and (n.claimed_at is null or n.claimed_at < p_now - interval '2 minutes')
    )
    -- Single events whose reminder time is around now.
    or exists (
      select 1 from public.events e
      join public.event_reminders r on r.event_id = e.id
      where e.deleted_at is null and e.rrule is null
        and e.starts_at - make_interval(mins => r.minutes_before) > p_now - interval '3 minutes'
        and e.starts_at - make_interval(mins => r.minutes_before) <= p_now + interval '1 minute'
    )
    -- Recurring events: compare the time of day only, in the event's own zone,
    -- because that is where the series keeps its clock time.
    or exists (
      select 1 from public.events e
      join public.event_reminders r on r.event_id = e.id
      cross join lateral (
        select mod(
          (extract(epoch from (e.starts_at at time zone e.timezone)::time)
           - extract(epoch from ((p_now + make_interval(mins => r.minutes_before)) at time zone e.timezone)::time)
           + 86400 + 180)::numeric, 86400) as ahead
      ) t
      where e.deleted_at is null and e.rrule is not null
        and (e.recurrence_until is null or e.recurrence_until >= p_now - interval '1 day')
        and t.ahead > 0 and t.ahead <= 240
    )
    -- Single occurrences moved to another time.
    or exists (
      select 1 from public.event_exceptions x
      join public.event_reminders r on r.event_id = x.event_id
      where x.starts_at is not null and not x.is_cancelled
        and x.starts_at - make_interval(mins => r.minutes_before) > p_now - interval '3 minutes'
        and x.starts_at - make_interval(mins => r.minutes_before) <= p_now + interval '1 minute'
    )
    -- Tasks: the heads-up before the due time, and the nudge at it.
    or exists (
      select 1 from public.tasks t
      cross join lateral (values (0), (t.reminder_minutes_before)) m(minutes)
      where t.deleted_at is null and t.status = 'open' and m.minutes is not null
        and t.due_at - make_interval(mins => m.minutes) > p_now - interval '3 minutes'
        and t.due_at - make_interval(mins => m.minutes) <= p_now + interval '1 minute'
    );
$$;

create or replace function private.dispatch_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if extract(minute from now())::int % 15 = 0 or private.dispatch_may_be_due() then
    perform private.invoke_dispatch();
  end if;
end;
$$;

revoke all on function private.dispatch_may_be_due(timestamptz) from public, anon, authenticated;
revoke all on function private.dispatch_tick() from public, anon, authenticated;

-- Same job name, so this replaces the every-minute call.
select cron.schedule('kidlog-dispatch-notifications', '* * * * *', 'select private.dispatch_tick()');
