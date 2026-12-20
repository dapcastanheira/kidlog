-- Lets a paired family display (tablet) add simple calendar events.
-- The tablet's "dashboard" role still cannot write tables directly; this RPC
-- only creates normal (non-health) events in the tablet's own family.

create or replace function public.dashboard_create_event(
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_all_day boolean default false,
  p_category_id uuid default null,
  p_member_ids uuid[] default '{}',
  p_child_ids uuid[] default '{}',
  p_rrule text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family uuid;
  v_tz text;
  v_calendar uuid;
  v_event uuid;
  v_id uuid;
begin
  select m.family_id into v_family
  from public.family_members m
  join public.dashboard_devices d on d.member_id = m.id
  where m.user_id = auth.uid()
    and m.role = 'dashboard'
    and m.deleted_at is null
    and d.revoked_at is null
  limit 1;
  if v_family is null then
    raise exception 'Only a paired family display can use this' using errcode = '42501';
  end if;
  if p_category_id is not null and not exists (
    select 1 from public.event_categories c
    where c.id = p_category_id and c.family_id = v_family and not c.is_health and c.deleted_at is null
  ) then
    raise exception 'Health events can only be added from a parent''s phone' using errcode = '42501';
  end if;

  select timezone into v_tz from public.families where id = v_family;
  select id into v_calendar from public.calendars where family_id = v_family and is_default;

  insert into public.events (family_id, calendar_id, category_id, title, starts_at, ends_at, all_day, timezone, rrule, sensitivity)
  values (v_family, v_calendar, p_category_id, trim(p_title), p_starts_at, p_ends_at, coalesce(p_all_day, false), v_tz, p_rrule, 'normal')
  returning id into v_event;

  foreach v_id in array coalesce(p_member_ids, '{}') loop
    insert into public.event_attendees (family_id, event_id, member_id) values (v_family, v_event, v_id);
  end loop;
  foreach v_id in array coalesce(p_child_ids, '{}') loop
    insert into public.event_attendees (family_id, event_id, child_id) values (v_family, v_event, v_id);
  end loop;
  insert into public.event_reminders (family_id, event_id, minutes_before) values (v_family, v_event, 30);

  return v_event;
end;
$$;

revoke all on function public.dashboard_create_event(text, timestamptz, timestamptz, boolean, uuid, uuid[], uuid[], text) from public, anon;
grant execute on function public.dashboard_create_event(text, timestamptz, timestamptz, boolean, uuid, uuid[], uuid[], text) to authenticated;
