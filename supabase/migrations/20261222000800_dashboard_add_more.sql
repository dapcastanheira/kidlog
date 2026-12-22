-- Lets a paired family display (tablet) add tasks, doctor appointments,
-- vaccinations and children, not only events.
-- The functions only create. They return nothing, and the "dashboard" role
-- still has no read access to medical_appointments or vaccinations, so medical
-- details typed on the tablet can be read back on the parents' phones only.

-- The family of the calling display. Raises for everyone else.
create or replace function private.require_dashboard_family()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_family uuid;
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
  return v_family;
end;
$$;

create or replace function public.dashboard_create_task(
  p_title text,
  p_description text default null,
  p_category_id uuid default null,
  p_child_id uuid default null,
  p_priority public.task_priority default 'normal',
  p_due_at timestamptz default null,
  p_rrule text default null,
  p_member_ids uuid[] default '{}'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family uuid := private.require_dashboard_family();
  v_task uuid;
  v_id uuid;
begin
  if p_category_id is not null and not exists (
    select 1 from public.task_categories c
    where c.id = p_category_id and c.family_id = v_family and c.deleted_at is null
  ) then
    raise exception 'Category not found' using errcode = '22023';
  end if;

  insert into public.tasks (family_id, title, description, category_id, child_id, priority, due_at, rrule)
  values (v_family, trim(p_title), nullif(trim(p_description), ''), p_category_id, p_child_id,
          coalesce(p_priority, 'normal'), p_due_at, case when p_due_at is not null then p_rrule end)
  returning id into v_task;

  foreach v_id in array coalesce(p_member_ids, '{}') loop
    insert into public.task_assignments (family_id, task_id, member_id) values (v_family, v_task, v_id);
  end loop;
end;
$$;

-- Same rows as save_medical_appointment, create only.
create or replace function public.dashboard_create_appointment(
  p_child_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_doctor_name text default null,
  p_facility text default null,
  p_address text default null,
  p_reason text default null,
  p_notes text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family uuid := private.require_dashboard_family();
  v_child_name text;
  v_event uuid;
begin
  select first_name into v_child_name from public.children
  where id = p_child_id and family_id = v_family and deleted_at is null;
  if v_child_name is null then
    raise exception 'Child not found' using errcode = '22023';
  end if;

  insert into public.events (family_id, calendar_id, category_id, title, starts_at, ends_at, timezone, sensitivity)
  values (
    v_family,
    (select id from public.calendars where family_id = v_family and is_default),
    (select id from public.event_categories where family_id = v_family and key = 'doctor'),
    'Doctor appointment · ' || v_child_name, p_starts_at, p_ends_at,
    (select timezone from public.families where id = v_family), 'health'
  )
  returning id into v_event;

  insert into public.medical_appointments (family_id, child_id, event_id, doctor_name, facility, address, reason, notes)
  values (v_family, p_child_id, v_event, nullif(trim(p_doctor_name), ''), nullif(trim(p_facility), ''),
          nullif(trim(p_address), ''), nullif(trim(p_reason), ''), nullif(trim(p_notes), ''));

  insert into public.event_attendees (family_id, event_id, child_id) values (v_family, v_event, p_child_id);
  insert into public.event_reminders (family_id, event_id, minutes_before)
  values (v_family, v_event, 1440), (v_family, v_event, 60);
end;
$$;

-- Same rows as save_vaccination, create only.
create or replace function public.dashboard_create_vaccination(
  p_child_id uuid,
  p_vaccine_name text,
  p_dose_number int default null,
  p_administered_on date default null,
  p_next_due_on date default null,
  p_provider_name text default null,
  p_notes text default null,
  p_create_reminder boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family uuid := private.require_dashboard_family();
  v_child_name text;
  v_tz text;
  v_start timestamptz;
  v_event uuid;
begin
  select first_name into v_child_name from public.children
  where id = p_child_id and family_id = v_family and deleted_at is null;
  if v_child_name is null then
    raise exception 'Child not found' using errcode = '22023';
  end if;

  if p_next_due_on is not null and p_create_reminder then
    select timezone into v_tz from public.families where id = v_family;
    v_start := (p_next_due_on::timestamp) at time zone v_tz;
    insert into public.events (family_id, calendar_id, category_id, title, starts_at, ends_at, all_day, timezone, sensitivity)
    values (
      v_family,
      (select id from public.calendars where family_id = v_family and is_default),
      (select id from public.event_categories where family_id = v_family and key = 'vaccination'),
      'Vaccination due · ' || v_child_name,
      v_start, v_start + interval '1 day' - interval '1 second', true, v_tz, 'health'
    )
    returning id into v_event;
    insert into public.event_attendees (family_id, event_id, child_id) values (v_family, v_event, p_child_id);
    insert into public.event_reminders (family_id, event_id, minutes_before)
    values (v_family, v_event, 10080), (v_family, v_event, 1440);
  end if;

  insert into public.vaccinations (
    family_id, child_id, vaccine_name, dose_number, administered_on, next_due_on, provider_name, notes, reminder_event_id
  ) values (
    v_family, p_child_id, trim(p_vaccine_name), p_dose_number, p_administered_on, p_next_due_on,
    nullif(trim(p_provider_name), ''), nullif(trim(p_notes), ''), v_event
  );
end;
$$;

create or replace function public.dashboard_create_child(
  p_first_name text,
  p_color text,
  p_last_name text default null,
  p_date_of_birth date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family uuid := private.require_dashboard_family();
begin
  insert into public.children (family_id, first_name, last_name, date_of_birth, color)
  values (v_family, trim(p_first_name), nullif(trim(p_last_name), ''), p_date_of_birth, p_color);
end;
$$;

revoke all on function
  private.require_dashboard_family(),
  public.dashboard_create_task(text, text, uuid, uuid, public.task_priority, timestamptz, text, uuid[]),
  public.dashboard_create_appointment(uuid, timestamptz, timestamptz, text, text, text, text, text),
  public.dashboard_create_vaccination(uuid, text, int, date, date, text, text, boolean),
  public.dashboard_create_child(text, text, text, date)
from public, anon;
grant execute on function
  public.dashboard_create_task(text, text, uuid, uuid, public.task_priority, timestamptz, text, uuid[]),
  public.dashboard_create_appointment(uuid, timestamptz, timestamptz, text, text, text, text, text),
  public.dashboard_create_vaccination(uuid, text, int, date, date, text, text, boolean),
  public.dashboard_create_child(text, text, text, date)
to authenticated;
