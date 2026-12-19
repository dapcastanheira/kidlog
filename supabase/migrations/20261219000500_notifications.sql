-- Push notifications.
--
-- Flow: database triggers queue "family activity" notifications (a partner
-- added an event, you were assigned a task). Every minute pg_cron calls the
-- dispatch-notifications Edge Function, which plans due reminders with the
-- shared recurrence engine, inserts them (dedupe_key makes this idempotent),
-- claims everything that is due and sends it through the Expo push service.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- ---------------------------------------------------------------------------
-- Schema additions
-- ---------------------------------------------------------------------------
alter table public.notifications
  add column attempts int not null default 0,
  add column claimed_at timestamptz,
  add column failed_at timestamptz,
  add column last_error text check (char_length(last_error) <= 500);

drop index if exists public.notifications_due_idx;
create index notifications_due_idx on public.notifications (scheduled_for)
  where sent_at is null and failed_at is null;

-- Supabase's default privileges grant every table to authenticated, which
-- made the earlier column-level grant moot. People may only mark rows read.
revoke insert, update, delete on public.notifications from authenticated, anon;
grant update (read_at) on public.notifications to authenticated;

alter table public.notification_preferences
  add column family_activity boolean not null default true;

-- ---------------------------------------------------------------------------
-- Device registration
-- ---------------------------------------------------------------------------
-- A phone's token is unique; when someone else signs in on the same phone the
-- token moves to them. Direct upserts cannot do that under RLS, hence an RPC.
create or replace function public.register_push_token(
  p_token text,
  p_platform text,
  p_device_name text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Only signed-in parents can register for notifications' using errcode = '42501';
  end if;
  if p_token !~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{10,200}\]$' then
    raise exception 'Invalid push token' using errcode = '22023';
  end if;
  insert into public.push_tokens (user_id, token, platform, device_name, last_seen_at)
  values (v_user, p_token, p_platform, left(p_device_name, 80), now())
  on conflict (token) do update
    set user_id = excluded.user_id,
        platform = excluded.platform,
        device_name = excluded.device_name,
        last_seen_at = now();
end;
$$;

create or replace function public.unregister_push_token(p_token text) returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;

revoke all on function public.register_push_token(text, text, text) from public, anon;
revoke all on function public.unregister_push_token(text) from public, anon;
grant execute on function public.register_push_token(text, text, text) to authenticated;
grant execute on function public.unregister_push_token(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Family activity notifications (queued by triggers)
-- ---------------------------------------------------------------------------
create or replace function private.member_name(p_family_id uuid, p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(m.display_name, ''), nullif(p.display_name, ''), 'Someone')
  from public.family_members m
  left join public.profiles p on p.id = m.user_id
  where m.family_id = p_family_id and m.user_id = p_user_id
  limit 1;
$$;

create or replace function private.notify_event_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_actor text;
  v_when text;
begin
  if new.created_by is null or new.deleted_at is not null or new.source <> 'kidlog' then
    return null;
  end if;
  select timezone into v_tz from public.families where id = new.family_id;
  v_actor := coalesce(private.member_name(new.family_id, new.created_by), 'Someone');
  v_when := case
    when new.all_day then to_char(new.starts_at at time zone coalesce(v_tz, new.timezone), 'Dy DD Mon')
    else to_char(new.starts_at at time zone coalesce(v_tz, new.timezone), 'Dy DD Mon, HH24:MI')
  end;

  insert into public.notifications (family_id, user_id, kind, title, body, data, dedupe_key)
  select new.family_id, m.user_id, 'family',
         v_actor || ' added ' || new.title,
         v_when || case when new.rrule is not null then ' · repeats' else '' end,
         jsonb_build_object('url', '/event/' || new.id, 'event_id', new.id),
         'evnew:' || new.id || ':' || m.user_id
  from public.family_members m
  join public.notification_preferences np on np.user_id = m.user_id and np.family_id = m.family_id
  where m.family_id = new.family_id
    and m.deleted_at is null
    and m.role in ('admin', 'parent')
    and m.user_id <> new.created_by
    and np.family_activity
  on conflict (dedupe_key) do nothing;
  return null;
end;
$$;

create trigger events_notify_created after insert on public.events
  for each row execute function private.notify_event_created();

create or replace function private.notify_task_assigned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
  v_task record;
  v_user uuid;
begin
  select t.id, t.title, t.status, t.deleted_at into v_task from public.tasks t where t.id = new.task_id;
  select m.user_id into v_user from public.family_members m
    where m.id = new.member_id and m.deleted_at is null and m.role in ('admin', 'parent', 'caregiver');
  if v_user is null or v_actor_id is null or v_user = v_actor_id
     or v_task.deleted_at is not null or v_task.status <> 'open' then
    return null;
  end if;
  if not exists (
    select 1 from public.notification_preferences
    where user_id = v_user and family_id = new.family_id and family_activity
  ) then
    return null;
  end if;

  insert into public.notifications (family_id, user_id, kind, title, body, data, dedupe_key)
  values (
    new.family_id, v_user, 'family',
    coalesce(private.member_name(new.family_id, v_actor_id), 'Someone') || ' gave you a task',
    v_task.title,
    jsonb_build_object('url', '/tasks', 'task_id', v_task.id),
    'taskassign:' || new.task_id || ':' || new.member_id
  )
  on conflict (dedupe_key) do nothing;
  return null;
end;
$$;

create trigger task_assignments_notify after insert on public.task_assignments
  for each row execute function private.notify_task_assigned();

-- ---------------------------------------------------------------------------
-- Dispatcher RPCs (service role only)
-- ---------------------------------------------------------------------------
-- Everything planReminders() needs, in one round trip.
create or replace function public.dispatch_candidates(p_now timestamptz default now())
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with live_families as (
    select id, timezone from public.families where deleted_at is null
  ),
  ev as (
    select e.*, coalesce(c.is_health, false) or e.sensitivity = 'health' as is_health,
           (select array_agg(r.minutes_before order by r.minutes_before)
              from public.event_reminders r where r.event_id = e.id) as reminders
    from public.events e
    join live_families f on f.id = e.family_id
    left join public.event_categories c on c.id = e.category_id
    where e.deleted_at is null
      and exists (select 1 from public.event_reminders r where r.event_id = e.id)
      and (
        (e.rrule is null and e.starts_at between p_now - interval '1 day' and p_now + interval '29 days')
        or (e.rrule is not null and e.starts_at <= p_now + interval '29 days'
            and (e.recurrence_until is null or e.recurrence_until >= p_now - interval '1 day'))
      )
  )
  select jsonb_build_object(
    'family_timezones', coalesce((select jsonb_object_agg(id, timezone) from live_families), '{}'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'family_id', family_id, 'title', title, 'starts_at', starts_at, 'ends_at', ends_at,
        'all_day', all_day, 'timezone', timezone, 'rrule', rrule, 'recurrence_until', recurrence_until,
        'is_health', is_health, 'reminders', to_jsonb(reminders))) from ev), '[]'::jsonb),
    'exceptions', coalesce((select jsonb_agg(jsonb_build_object(
        'event_id', x.event_id, 'original_start', x.original_start, 'is_cancelled', x.is_cancelled,
        'title', x.title, 'starts_at', x.starts_at, 'ends_at', x.ends_at))
      from public.event_exceptions x where x.event_id in (select id from ev where rrule is not null)), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id, 'family_id', t.family_id, 'title', t.title, 'due_at', t.due_at,
        'reminder_minutes_before', t.reminder_minutes_before,
        'assignee_member_ids', coalesce((select jsonb_agg(a.member_id) from public.task_assignments a
                                         where a.task_id = t.id), '[]'::jsonb)))
      from public.tasks t
      join live_families f on f.id = t.family_id
      where t.deleted_at is null and t.status = 'open' and t.due_at is not null
        and t.due_at between p_now - interval '1 hour' and p_now + interval '29 days'), '[]'::jsonb),
    'recipients', coalesce((select jsonb_agg(jsonb_build_object(
        'family_id', m.family_id, 'user_id', m.user_id, 'member_id', m.id,
        'prefs', jsonb_build_object(
          'event_reminders', np.event_reminders, 'task_reminders', np.task_reminders,
          'health_reminders', np.health_reminders, 'overdue_reminders', np.overdue_reminders)))
      from public.family_members m
      join live_families f on f.id = m.family_id
      join public.notification_preferences np on np.user_id = m.user_id and np.family_id = m.family_id
      where m.deleted_at is null and m.role in ('admin', 'parent')), '[]'::jsonb)
  );
$$;

-- Claims due notifications so overlapping runs never send twice. Returns each
-- one with the recipient's tokens, quiet hours and family time zone.
create or replace function public.claim_due_notifications(p_limit int default 500)
returns table (
  id uuid,
  user_id uuid,
  title text,
  body text,
  data jsonb,
  attempts int,
  tokens text[],
  quiet_hours_start time,
  quiet_hours_end time,
  timezone text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with due as (
    select n.id from public.notifications n
    where n.sent_at is null and n.failed_at is null
      and n.scheduled_for <= now()
      and (n.claimed_at is null or n.claimed_at < now() - interval '2 minutes')
    order by n.scheduled_for
    limit p_limit
    for update skip locked
  ),
  claimed as (
    update public.notifications n
       set claimed_at = now(), attempts = n.attempts + 1
      from due where n.id = due.id
    returning n.*
  )
  select c.id, c.user_id, c.title, c.body, c.data, c.attempts,
         coalesce((select array_agg(t.token) from public.push_tokens t where t.user_id = c.user_id), '{}'),
         np.quiet_hours_start, np.quiet_hours_end, f.timezone
  from claimed c
  join public.families f on f.id = c.family_id
  left join public.notification_preferences np on np.user_id = c.user_id and np.family_id = c.family_id;
end;
$$;

-- Records the outcome of a send. p_results: [{id, status: 'sent'|'retry'|'deferred', error?, until?}]
-- p_dead_tokens: tokens Expo reported as no longer registered.
create or replace function public.complete_notifications(p_results jsonb, p_dead_tokens text[] default '{}')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notifications n
     set sent_at = case when r.status = 'sent' then now() else n.sent_at end,
         scheduled_for = case when r.status = 'deferred' then (r.until)::timestamptz else n.scheduled_for end,
         attempts = case when r.status = 'deferred' then greatest(n.attempts - 1, 0) else n.attempts end,
         failed_at = case when r.status = 'retry' and n.attempts >= 5 then now() else n.failed_at end,
         last_error = left(r.error, 500),
         claimed_at = null
    from jsonb_to_recordset(p_results) as r(id uuid, status text, error text, until text)
   where n.id = r.id;

  delete from public.push_tokens where token = any (p_dead_tokens);
end;
$$;

revoke all on function public.dispatch_candidates(timestamptz) from public, anon, authenticated;
revoke all on function public.claim_due_notifications(int) from public, anon, authenticated;
revoke all on function public.complete_notifications(jsonb, text[]) from public, anon, authenticated;
grant execute on function public.dispatch_candidates(timestamptz) to service_role;
grant execute on function public.claim_due_notifications(int) to service_role;
grant execute on function public.complete_notifications(jsonb, text[]) to service_role;
grant select, insert, update on public.notifications to service_role;

-- ---------------------------------------------------------------------------
-- Scheduling
-- ---------------------------------------------------------------------------
-- The project URL and a shared secret live in Vault, so no key is stored in
-- the migration. Until both exist (e.g. a fresh local stack) the job is a no-op.
--   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
--   select vault.create_secret('<random>', 'dispatch_secret');
create or replace function private.invoke_dispatch()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'dispatch_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/dispatch-notifications',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-dispatch-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
end;
$$;

create or replace function private.cleanup_notifications()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.notifications where created_at < now() - interval '90 days';
  delete from public.push_tokens where last_seen_at < now() - interval '180 days';
$$;

select cron.schedule('kidlog-dispatch-notifications', '* * * * *', 'select private.invoke_dispatch()');
select cron.schedule('kidlog-cleanup-notifications', '17 3 * * *', 'select private.cleanup_notifications()');
