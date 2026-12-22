-- Lets a paired family display (tablet) change and delete calendar events.
-- The "dashboard" role still cannot write tables directly, and still has no
-- read access to medical_appointments or vaccinations. For health events it can
-- only move an appointment to another time or delete the calendar entry; none of
-- these functions return anything about the medical details.

-- The calling display's own live event, locked for the change.
create or replace function private.require_dashboard_event(p_event_id uuid)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family uuid := private.require_dashboard_family();
  v_event public.events;
begin
  select * into v_event from public.events
  where id = p_event_id and family_id = v_family and deleted_at is null
  for update;
  if v_event.id is null then
    raise exception 'This event no longer exists' using errcode = '22023';
  end if;
  return v_event;
end;
$$;

-- Edits a single event or a whole series. Notes and reminders are kept.
create or replace function public.dashboard_update_event(
  p_event_id uuid,
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_all_day boolean default false,
  p_category_id uuid default null,
  p_location text default null,
  p_member_ids uuid[] default '{}',
  p_child_ids uuid[] default '{}',
  p_rrule text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events := private.require_dashboard_event(p_event_id);
begin
  if v_event.sensitivity = 'health' then
    raise exception 'Health events can only be edited from a parent''s phone' using errcode = '42501';
  end if;
  if p_category_id is not null and not exists (
    select 1 from public.event_categories c
    where c.id = p_category_id and c.family_id = v_event.family_id and not c.is_health and c.deleted_at is null
  ) then
    raise exception 'Category not found' using errcode = '22023';
  end if;

  update public.events
  set title = trim(p_title), starts_at = p_starts_at, ends_at = p_ends_at,
      all_day = coalesce(p_all_day, false), category_id = p_category_id,
      location = nullif(trim(p_location), ''), rrule = p_rrule,
      timezone = (select timezone from public.families where id = v_event.family_id)
  where id = v_event.id;

  -- Changes to single dates are tied to the old times. Once the series moves,
  -- they would show up as extra events.
  if (p_starts_at, p_rrule) is distinct from (v_event.starts_at, v_event.rrule) then
    delete from public.event_exceptions where event_id = v_event.id;
  end if;

  delete from public.event_attendees a
  where a.event_id = v_event.id
    and not coalesce(a.member_id = any (p_member_ids), false)
    and not coalesce(a.child_id = any (p_child_ids), false);
  insert into public.event_attendees (family_id, event_id, member_id)
  select v_event.family_id, v_event.id, m from unnest(p_member_ids) m
  on conflict do nothing;
  insert into public.event_attendees (family_id, event_id, child_id)
  select v_event.family_id, v_event.id, c from unnest(p_child_ids) c
  on conflict do nothing;
end;
$$;

-- Edits one date of a repeating event.
create or replace function public.dashboard_update_occurrence(
  p_event_id uuid,
  p_original_start timestamptz,
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events := private.require_dashboard_event(p_event_id);
begin
  if v_event.sensitivity = 'health' or v_event.rrule is null then
    raise exception 'Only a repeating event has single dates to edit' using errcode = '22023';
  end if;
  insert into public.event_exceptions (family_id, event_id, original_start, title, starts_at, ends_at)
  values (v_event.family_id, v_event.id, p_original_start, trim(p_title), p_starts_at, p_ends_at)
  on conflict (event_id, original_start) do update
  set is_cancelled = false, title = excluded.title, starts_at = excluded.starts_at, ends_at = excluded.ends_at;
end;
$$;

-- Moves a doctor appointment. Its details stay as they are and stay private.
create or replace function public.dashboard_move_appointment(
  p_event_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events := private.require_dashboard_event(p_event_id);
begin
  if not exists (
    select 1 from public.medical_appointments a where a.event_id = v_event.id and a.deleted_at is null
  ) then
    raise exception 'Only doctor appointments can be moved here' using errcode = '22023';
  end if;
  update public.events set starts_at = p_starts_at, ends_at = p_ends_at where id = v_event.id;
end;
$$;

-- Deletes an event, or with p_original_start only that date of a series.
-- Same effect as on a phone: rows are marked as deleted, an appointment goes
-- with its calendar entry, and a vaccination record outlives its reminder.
create or replace function public.dashboard_delete_event(
  p_event_id uuid,
  p_original_start timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events := private.require_dashboard_event(p_event_id);
begin
  if p_original_start is not null then
    if v_event.rrule is null then
      raise exception 'Only a repeating event has single dates to cancel' using errcode = '22023';
    end if;
    insert into public.event_exceptions (family_id, event_id, original_start, is_cancelled)
    values (v_event.family_id, v_event.id, p_original_start, true)
    on conflict (event_id, original_start) do update set is_cancelled = true;
    return;
  end if;

  update public.medical_appointments set deleted_at = now() where event_id = v_event.id and deleted_at is null;
  update public.events set deleted_at = now() where id = v_event.id;
end;
$$;

revoke all on function
  private.require_dashboard_event(uuid),
  public.dashboard_update_event(uuid, text, timestamptz, timestamptz, boolean, uuid, text, uuid[], uuid[], text),
  public.dashboard_update_occurrence(uuid, timestamptz, text, timestamptz, timestamptz),
  public.dashboard_move_appointment(uuid, timestamptz, timestamptz),
  public.dashboard_delete_event(uuid, timestamptz)
from public, anon;
grant execute on function
  public.dashboard_update_event(uuid, text, timestamptz, timestamptz, boolean, uuid, text, uuid[], uuid[], text),
  public.dashboard_update_occurrence(uuid, timestamptz, text, timestamptz, timestamptz),
  public.dashboard_move_appointment(uuid, timestamptz, timestamptz),
  public.dashboard_delete_event(uuid, timestamptz)
to authenticated;
