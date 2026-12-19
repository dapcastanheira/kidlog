-- KIDLOG RPCs. Multi-step or privileged operations run here as
-- SECURITY DEFINER functions that check the caller's role themselves.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function private.sha256_hex(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(extensions.digest(p, 'sha256'), 'hex');
$$;

create or replace function private.random_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
$$;

create or replace function private.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v uuid := auth.uid();
begin
  if v is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  return v;
end;
$$;

create or replace function private.is_valid_timezone(p text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from pg_catalog.pg_timezone_names where name = p);
$$;

-- ---------------------------------------------------------------------------
-- Family creation: family + admin membership + default calendar/categories.
-- ---------------------------------------------------------------------------
create or replace function public.create_family(
  p_name text,
  p_timezone text default 'Europe/Berlin',
  p_display_name text default null,
  p_color text default '#C9DDED'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_family uuid;
begin
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Sign in with an account to create a family' using errcode = '42501';
  end if;
  if not private.is_valid_timezone(p_timezone) then
    raise exception 'Unknown time zone %', p_timezone using errcode = '22023';
  end if;

  insert into public.families (name, timezone, created_by, updated_by)
  values (trim(p_name), p_timezone, v_user, v_user)
  returning id into v_family;

  insert into public.family_members (family_id, user_id, role, display_name, color)
  values (
    v_family, v_user, 'admin',
    coalesce(nullif(trim(p_display_name), ''), (select display_name from public.profiles where id = v_user), ''),
    p_color
  );

  if nullif(trim(p_display_name), '') is not null then
    update public.profiles set display_name = trim(p_display_name)
    where id = v_user and display_name = '';
  end if;

  insert into public.calendars (family_id, name, is_default) values (v_family, 'Family', true);

  insert into public.event_categories (family_id, key, name, color, icon, is_health, sort_order) values
    (v_family, 'personal', 'Personal', '#D7CBE8', 'user', false, 10),
    (v_family, 'work', 'Work', '#C9DDED', 'briefcase', false, 20),
    (v_family, 'school', 'Kindergarten / School', '#F1E3A7', 'school', false, 30),
    (v_family, 'activities', 'Sports & activities', '#A9BDAA', 'activity', false, 40),
    (v_family, 'doctor', 'Doctor / Healthcare', '#F2C9B8', 'stethoscope', true, 50),
    (v_family, 'vaccination', 'Vaccination', '#E7B9A6', 'syringe', true, 60),
    (v_family, 'family', 'Family', '#E9D3B0', 'home', false, 70),
    (v_family, 'other', 'Other', '#D9DDD6', 'dots', false, 80);

  insert into public.task_categories (family_id, key, name, color, icon, sort_order) values
    (v_family, 'household', 'Household', '#A9BDAA', 'home', 10),
    (v_family, 'shopping', 'Shopping', '#F1E3A7', 'cart', 20),
    (v_family, 'children', 'Children', '#F2C9B8', 'child', 30),
    (v_family, 'healthcare', 'Healthcare', '#E7B9A6', 'stethoscope', 40),
    (v_family, 'administration', 'Administration', '#C9DDED', 'file', 50),
    (v_family, 'personal', 'Personal', '#D7CBE8', 'user', 60);

  insert into public.notification_preferences (user_id, family_id) values (v_user, v_family);

  return v_family;
end;
$$;

-- ---------------------------------------------------------------------------
-- Invitations
-- ---------------------------------------------------------------------------
-- Returns the plain token once. Only its SHA-256 hash is stored.
create or replace function public.create_invitation(
  p_family_id uuid,
  p_email text default null,
  p_role public.family_role default 'parent'
)
returns table (invitation_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_token text := private.random_token();
  v_id uuid;
  v_expires timestamptz;
begin
  if not private.is_family_admin(p_family_id) then
    raise exception 'Only a family admin can invite members' using errcode = '42501';
  end if;
  if p_role not in ('parent', 'caregiver') then
    raise exception 'Invitations can only grant parent or caregiver roles' using errcode = '22023';
  end if;

  insert into public.family_invitations (family_id, email, role, token_hash, invited_by)
  values (p_family_id, nullif(lower(trim(p_email)), ''), p_role, private.sha256_hex(v_token), v_user)
  returning id, family_invitations.expires_at into v_id, v_expires;

  return query select v_id, v_token, v_expires;
end;
$$;

-- Safe preview for the invite screen (family name, inviter) before accepting.
create or replace function public.preview_invitation(p_token text)
returns table (family_name text, invited_by_name text, role public.family_role, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select f.name, coalesce(p.display_name, ''), i.role, i.expires_at
  from public.family_invitations i
  join public.families f on f.id = i.family_id and f.deleted_at is null
  left join public.profiles p on p.id = i.invited_by
  where i.token_hash = private.sha256_hex(p_token)
    and i.accepted_at is null
    and i.revoked_at is null
    and i.expires_at > now();
$$;

create or replace function public.accept_invitation(
  p_token text,
  p_display_name text default null,
  p_color text default '#D7CBE8'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_inv public.family_invitations%rowtype;
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Sign in with an account to accept an invitation' using errcode = '42501';
  end if;

  select * into v_inv
  from public.family_invitations
  where token_hash = private.sha256_hex(p_token)
  for update;

  if not found or v_inv.revoked_at is not null or v_inv.expires_at <= now() then
    raise exception 'This invitation is invalid or has expired' using errcode = '22023';
  end if;
  if v_inv.accepted_at is not null then
    raise exception 'This invitation has already been used' using errcode = '22023';
  end if;
  if v_inv.email is not null and v_inv.email <> v_email then
    raise exception 'This invitation was sent to a different email address' using errcode = '42501';
  end if;

  insert into public.family_members (family_id, user_id, role, display_name, color)
  values (
    v_inv.family_id, v_user, v_inv.role,
    coalesce(nullif(trim(p_display_name), ''), (select display_name from public.profiles where id = v_user), ''),
    p_color
  )
  on conflict (family_id, user_id) do update
    set deleted_at = null, role = excluded.role;

  if nullif(trim(p_display_name), '') is not null then
    update public.profiles set display_name = trim(p_display_name)
    where id = v_user and display_name = '';
  end if;

  update public.family_invitations
  set accepted_at = now(), accepted_by = v_user
  where id = v_inv.id;

  insert into public.notification_preferences (user_id, family_id)
  values (v_user, v_inv.family_id)
  on conflict (user_id, family_id) do nothing;

  return v_inv.family_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tablet pairing
-- ---------------------------------------------------------------------------
create or replace function public.create_pairing_code(p_family_id uuid, p_device_name text default 'Kitchen tablet')
returns table (code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_code text := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
  v_expires timestamptz;
begin
  if not private.is_family_parent(p_family_id) then
    raise exception 'Only parents can pair a dashboard' using errcode = '42501';
  end if;

  -- One live code per family at a time.
  update public.dashboard_pairing_codes set used_at = now()
  where family_id = p_family_id and used_at is null;

  insert into public.dashboard_pairing_codes (family_id, code_hash, device_name, created_by)
  values (p_family_id, private.sha256_hex(v_code), coalesce(nullif(trim(p_device_name), ''), 'Kitchen tablet'), v_user)
  returning dashboard_pairing_codes.expires_at into v_expires;

  return query select v_code, v_expires;
end;
$$;

-- Called by the tablet after an anonymous sign-in. Turns that anonymous
-- user into the family's dashboard device.
create or replace function public.redeem_pairing_code(p_code text)
returns table (family_id uuid, device_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_pc public.dashboard_pairing_codes%rowtype;
  v_member uuid;
  v_device uuid;
  v_config uuid;
begin
  if exists (select 1 from public.family_members m where m.user_id = v_user and m.role <> 'dashboard' and m.deleted_at is null) then
    raise exception 'Pair a tablet from a separate device session, not a parent account' using errcode = '42501';
  end if;

  select * into v_pc
  from public.dashboard_pairing_codes pc
  where pc.code_hash = private.sha256_hex(trim(p_code))
    and pc.used_at is null
    and pc.expires_at > now()
  order by pc.created_at desc
  limit 1
  for update;

  if not found then
    raise exception 'That code is invalid or has expired' using errcode = '22023';
  end if;

  update public.dashboard_pairing_codes set used_at = now() where id = v_pc.id;

  insert into public.family_members (family_id, user_id, role, display_name, color)
  values (v_pc.family_id, v_user, 'dashboard', v_pc.device_name, '#D9DDD6')
  on conflict on constraint family_members_family_id_user_id_key do update set deleted_at = null
  returning id into v_member;

  insert into public.dashboard_devices (family_id, member_id, name)
  values (v_pc.family_id, v_member, v_pc.device_name)
  on conflict on constraint dashboard_devices_member_id_key do update set revoked_at = null
  returning id into v_device;

  insert into public.dashboard_configs (family_id, device_id)
  values (v_pc.family_id, v_device)
  on conflict on constraint dashboard_configs_device_id_key do nothing;

  select dc.id into v_config from public.dashboard_configs dc where dc.device_id = v_device;

  insert into public.dashboard_widgets (family_id, config_id, mode, widget_key, position, size)
  select v_pc.family_id, v_config, w.mode::public.dashboard_mode, w.key, w.pos, w.size::public.widget_size
  from (values
    ('overview', 'today', 1, 'large'), ('overview', 'appointments', 2, 'medium'),
    ('overview', 'tasks', 3, 'medium'), ('overview', 'children', 4, 'medium'),
    ('overview', 'reminders', 5, 'small'),
    ('calendar', 'week', 1, 'large'), ('calendar', 'tasks', 2, 'medium'),
    ('calendar', 'appointments', 3, 'small'),
    ('wall', 'photos', 1, 'large'), ('wall', 'today', 2, 'medium'),
    ('wall', 'upcoming', 3, 'medium'), ('wall', 'shopping', 4, 'medium'),
    ('wall', 'reminders', 5, 'small'), ('wall', 'tasks', 6, 'small')
  ) as w (mode, key, pos, size)
  on conflict on constraint dashboard_widgets_config_id_mode_widget_key_key do nothing;

  insert into public.dashboard_device_secrets (device_id, family_id)
  values (v_device, v_pc.family_id)
  on conflict on constraint dashboard_device_secrets_pkey do nothing;

  update public.profiles set display_name = v_pc.device_name, is_device = true where id = v_user;

  return query select v_pc.family_id, v_device;
end;
$$;

create or replace function public.dashboard_heartbeat()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.dashboard_devices d set last_seen_at = now()
  from public.family_members m
  where m.id = d.member_id and m.user_id = auth.uid();
$$;

create or replace function public.revoke_dashboard_device(p_device_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dev public.dashboard_devices%rowtype;
begin
  select * into v_dev from public.dashboard_devices where id = p_device_id;
  if not found or not private.is_family_parent(v_dev.family_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.dashboard_devices set revoked_at = now() where id = p_device_id;
  update public.family_members set deleted_at = now() where id = v_dev.member_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Dashboard PIN
-- ---------------------------------------------------------------------------
create or replace function public.set_dashboard_pin(p_device_id uuid, p_pin text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_family uuid;
begin
  select family_id into v_family from public.dashboard_devices where id = p_device_id;
  if v_family is null or not private.is_family_parent(v_family) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_pin is not null and p_pin !~ '^[0-9]{4,8}$' then
    raise exception 'PIN must be 4 to 8 digits' using errcode = '22023';
  end if;
  update public.dashboard_device_secrets
  set pin_hash = case when p_pin is null then null else extensions.crypt(p_pin, extensions.gen_salt('bf')) end,
      failed_attempts = 0, locked_until = null
  where device_id = p_device_id;
  update public.dashboard_configs set pin_enabled = (p_pin is not null) where device_id = p_device_id;
end;
$$;

-- Called by the tablet itself. Five wrong tries lock it for five minutes.
create or replace function public.verify_dashboard_pin(p_pin text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sec public.dashboard_device_secrets%rowtype;
begin
  select s.* into v_sec
  from public.dashboard_device_secrets s
  join public.dashboard_devices d on d.id = s.device_id
  join public.family_members m on m.id = d.member_id
  where m.user_id = auth.uid() and d.revoked_at is null
  for update of s;

  if not found then
    return false;
  end if;
  if v_sec.pin_hash is null then
    return true;
  end if;
  if v_sec.locked_until is not null and v_sec.locked_until > now() then
    return false;
  end if;
  if extensions.crypt(p_pin, v_sec.pin_hash) = v_sec.pin_hash then
    update public.dashboard_device_secrets set failed_attempts = 0, locked_until = null where device_id = v_sec.device_id;
    return true;
  end if;
  update public.dashboard_device_secrets
  set failed_attempts = failed_attempts + 1,
      locked_until = case when failed_attempts + 1 >= 5 then now() + interval '5 minutes' end
  where device_id = v_sec.device_id;
  return false;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tasks and shopping: the tablet may tick things off, nothing more.
-- ---------------------------------------------------------------------------
create or replace function public.set_task_completed(p_task_id uuid, p_completed boolean)
returns public.tasks
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.tasks;
begin
  select * into v_task from public.tasks where id = p_task_id and deleted_at is null;
  if not found or not private.has_family_role(
    v_task.family_id, array['admin', 'parent', 'caregiver', 'dashboard']::public.family_role[]
  ) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  update public.tasks
  set status = case when p_completed then 'done'::public.task_status else 'open'::public.task_status end,
      completed_at = case when p_completed then now() end,
      completed_by = case when p_completed then auth.uid() end
  where id = p_task_id
  returning * into v_task;

  return v_task;
end;
$$;

create or replace function public.set_shopping_item_checked(p_item_id uuid, p_checked boolean)
returns public.shopping_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item public.shopping_items;
begin
  select * into v_item from public.shopping_items where id = p_item_id and deleted_at is null;
  if not found or not private.is_family_member(v_item.family_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.shopping_items
  set checked = p_checked, checked_at = case when p_checked then now() end
  where id = p_item_id
  returning * into v_item;
  return v_item;
end;
$$;

-- ---------------------------------------------------------------------------
-- Medical appointments: appointment + linked, scrubbed calendar event,
-- written together so they never drift.
-- ---------------------------------------------------------------------------
create or replace function public.save_medical_appointment(
  p_family_id uuid,
  p_child_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_timezone text,
  p_doctor_name text default null,
  p_facility text default null,
  p_address text default null,
  p_reason text default null,
  p_notes text default null,
  p_follow_up_on date default null,
  p_reminder_minutes int[] default array[1440, 60],
  p_appointment_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event uuid;
  v_appt uuid := p_appointment_id;
  v_child_name text;
  v_category uuid;
  v_calendar uuid;
  v_member uuid;
  m int;
begin
  if not private.is_family_parent(p_family_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select first_name into v_child_name from public.children
  where id = p_child_id and family_id = p_family_id and deleted_at is null;
  if v_child_name is null then
    raise exception 'Child not found' using errcode = '22023';
  end if;

  select id into v_category from public.event_categories where family_id = p_family_id and key = 'doctor';
  select id into v_calendar from public.calendars where family_id = p_family_id and is_default;

  if v_appt is null then
    insert into public.events (family_id, calendar_id, category_id, title, starts_at, ends_at, timezone, sensitivity)
    values (p_family_id, v_calendar, v_category, 'Doctor appointment · ' || v_child_name,
            p_starts_at, p_ends_at, p_timezone, 'health')
    returning id into v_event;

    insert into public.medical_appointments (
      family_id, child_id, event_id, doctor_name, facility, address, reason, notes, follow_up_on
    ) values (
      p_family_id, p_child_id, v_event, p_doctor_name, p_facility, p_address, p_reason, p_notes, p_follow_up_on
    ) returning id into v_appt;
  else
    select event_id into v_event from public.medical_appointments
    where id = v_appt and family_id = p_family_id;
    if v_event is null then
      raise exception 'Appointment not found' using errcode = '22023';
    end if;
    update public.medical_appointments
    set child_id = p_child_id, doctor_name = p_doctor_name, facility = p_facility,
        address = p_address, reason = p_reason, notes = p_notes, follow_up_on = p_follow_up_on
    where id = v_appt;
    update public.events
    set title = 'Doctor appointment · ' || v_child_name, starts_at = p_starts_at,
        ends_at = p_ends_at, timezone = p_timezone
    where id = v_event;
    delete from public.event_attendees where event_id = v_event and child_id is not null;
    delete from public.event_reminders where event_id = v_event;
  end if;

  insert into public.event_attendees (family_id, event_id, child_id) values (p_family_id, v_event, p_child_id);

  foreach m in array coalesce(p_reminder_minutes, '{}') loop
    insert into public.event_reminders (family_id, event_id, minutes_before)
    values (p_family_id, v_event, m) on conflict do nothing;
  end loop;

  return v_appt;
end;
$$;

-- Vaccination record with an optional all-day reminder on next_due_on.
create or replace function public.save_vaccination(
  p_family_id uuid,
  p_child_id uuid,
  p_vaccine_name text,
  p_dose_number int default null,
  p_administered_on date default null,
  p_next_due_on date default null,
  p_provider_name text default null,
  p_notes text default null,
  p_create_reminder boolean default true,
  p_vaccination_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_vaccination_id;
  v_event uuid;
  v_child_name text;
  v_tz text;
  v_category uuid;
  v_calendar uuid;
  v_start timestamptz;
begin
  if not private.is_family_parent(p_family_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select first_name into v_child_name from public.children
  where id = p_child_id and family_id = p_family_id and deleted_at is null;
  if v_child_name is null then
    raise exception 'Child not found' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.vaccinations (family_id, child_id, vaccine_name, dose_number, administered_on, next_due_on, provider_name, notes)
    values (p_family_id, p_child_id, p_vaccine_name, p_dose_number, p_administered_on, p_next_due_on, p_provider_name, p_notes)
    returning id into v_id;
  else
    update public.vaccinations
    set child_id = p_child_id, vaccine_name = p_vaccine_name, dose_number = p_dose_number,
        administered_on = p_administered_on, next_due_on = p_next_due_on,
        provider_name = p_provider_name, notes = p_notes
    where id = v_id and family_id = p_family_id
    returning reminder_event_id into v_event;
    if not found then
      raise exception 'Vaccination not found' using errcode = '22023';
    end if;
  end if;

  select reminder_event_id into v_event from public.vaccinations where id = v_id;

  if p_next_due_on is not null and p_create_reminder then
    select timezone into v_tz from public.families where id = p_family_id;
    select id into v_category from public.event_categories where family_id = p_family_id and key = 'vaccination';
    select id into v_calendar from public.calendars where family_id = p_family_id and is_default;
    v_start := (p_next_due_on::timestamp) at time zone v_tz;

    if v_event is null then
      insert into public.events (family_id, calendar_id, category_id, title, starts_at, ends_at, all_day, timezone, sensitivity)
      values (p_family_id, v_calendar, v_category, 'Vaccination due · ' || v_child_name,
              v_start, v_start + interval '1 day' - interval '1 second', true, v_tz, 'health')
      returning id into v_event;
      update public.vaccinations set reminder_event_id = v_event where id = v_id;
      insert into public.event_attendees (family_id, event_id, child_id) values (p_family_id, v_event, p_child_id);
      insert into public.event_reminders (family_id, event_id, minutes_before) values (p_family_id, v_event, 10080), (p_family_id, v_event, 1440);
    else
      update public.events
      set starts_at = v_start, ends_at = v_start + interval '1 day' - interval '1 second',
          title = 'Vaccination due · ' || v_child_name, deleted_at = null
      where id = v_event;
    end if;
  elsif v_event is not null then
    update public.events set deleted_at = now() where id = v_event;
  end if;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- GDPR: delete a whole family (admin only). Storage files are removed by the
-- delete-family Edge Function before it calls this.
-- ---------------------------------------------------------------------------
create or replace function public.delete_family(p_family_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_family_admin(p_family_id) then
    raise exception 'Only a family admin can delete the family' using errcode = '42501';
  end if;
  delete from public.audit_log where family_id = p_family_id;
  delete from public.families where id = p_family_id;
end;
$$;

-- Lock down: functions are callable only by signed-in users.
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.create_family(text, text, text, text),
  public.create_invitation(uuid, text, public.family_role),
  public.preview_invitation(text),
  public.accept_invitation(text, text, text),
  public.create_pairing_code(uuid, text),
  public.redeem_pairing_code(text),
  public.dashboard_heartbeat(),
  public.revoke_dashboard_device(uuid),
  public.set_dashboard_pin(uuid, text),
  public.verify_dashboard_pin(text),
  public.set_task_completed(uuid, boolean),
  public.set_shopping_item_checked(uuid, boolean),
  public.save_medical_appointment(uuid, uuid, timestamptz, timestamptz, text, text, text, text, text, text, date, int[], uuid),
  public.save_vaccination(uuid, uuid, text, int, date, date, text, text, boolean, uuid),
  public.delete_family(uuid)
to authenticated;

alter default privileges in schema public revoke execute on functions from public, anon;
