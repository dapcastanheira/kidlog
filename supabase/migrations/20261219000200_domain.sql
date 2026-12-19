-- KIDLOG domain tables: children, calendar, tasks, healthcare, notifications,
-- dashboard, shopping list, photos, documents and audit log.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.event_sensitivity as enum ('normal', 'health');
create type public.task_priority as enum ('low', 'normal', 'high');
create type public.task_status as enum ('open', 'done');
create type public.dashboard_mode as enum ('overview', 'calendar', 'wall');
create type public.widget_size as enum ('small', 'medium', 'large');

-- ---------------------------------------------------------------------------
-- Children
-- ---------------------------------------------------------------------------
create table public.children (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  first_name text not null check (char_length(first_name) between 1 and 60),
  last_name text check (char_length(last_name) <= 60),
  date_of_birth date,
  gender text check (char_length(gender) <= 30),
  notes text check (char_length(notes) <= 4000),
  important_info text check (char_length(important_info) <= 4000),
  photo_path text,
  color text not null default '#F2C9B8' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index children_family_idx on public.children (family_id) where deleted_at is null;

create table public.child_guardians (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  member_id uuid not null references public.family_members (id) on delete cascade,
  relationship text check (char_length(relationship) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (child_id, member_id)
);
create index child_guardians_family_idx on public.child_guardians (family_id);

create table public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  child_id uuid references public.children (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  relationship text check (char_length(relationship) <= 40),
  phone text check (char_length(phone) <= 40),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index emergency_contacts_family_idx on public.emergency_contacts (family_id);

create table public.child_milestones (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  occurred_on date not null,
  notes text check (char_length(notes) <= 4000),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index child_milestones_child_idx on public.child_milestones (child_id, occurred_on desc);

-- ---------------------------------------------------------------------------
-- Calendar
-- ---------------------------------------------------------------------------
create table public.calendars (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  -- Future external sync (Google, Apple/iCloud, Outlook). 'kidlog' = internal.
  source text not null default 'kidlog' check (source in ('kidlog', 'google', 'apple', 'outlook')),
  external_id text,
  sync_token text,
  last_synced_at timestamptz,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index calendars_family_idx on public.calendars (family_id);
create unique index calendars_one_default on public.calendars (family_id) where is_default;

create table public.event_categories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9_]{1,40}$'),
  name text not null check (char_length(name) between 1 and 40),
  color text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  icon text not null default 'calendar',
  is_health boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (family_id, key)
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  calendar_id uuid not null references public.calendars (id) on delete cascade,
  category_id uuid references public.event_categories (id) on delete set null,
  title text not null check (char_length(title) between 1 and 140),
  description text check (char_length(description) <= 4000),
  location text check (char_length(location) <= 300),
  color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  -- IANA zone the event was created in. Recurrences expand in this zone so a
  -- weekly 16:00 class stays at 16:00 across daylight-saving changes.
  timezone text not null default 'Europe/Berlin',
  -- RFC 5545 RRULE body, e.g. 'FREQ=WEEKLY;BYDAY=WE'. Null = single event.
  rrule text check (rrule is null or rrule ~ '^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)'),
  recurrence_until timestamptz,
  sensitivity public.event_sensitivity not null default 'normal',
  source text not null default 'kidlog' check (source in ('kidlog', 'google', 'apple', 'outlook')),
  external_id text,
  external_etag text,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (ends_at >= starts_at)
);
create index events_family_time_idx on public.events (family_id, starts_at) where deleted_at is null;
create index events_recurring_idx on public.events (family_id) where rrule is not null and deleted_at is null;
create unique index events_external_idx on public.events (calendar_id, external_id) where external_id is not null;

-- A changed or cancelled single occurrence of a recurring event.
create table public.event_exceptions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  original_start timestamptz not null,
  is_cancelled boolean not null default false,
  title text check (char_length(title) between 1 and 140),
  description text check (char_length(description) <= 4000),
  location text check (char_length(location) <= 300),
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, original_start),
  check (ends_at is null or starts_at is null or ends_at >= starts_at)
);
create index event_exceptions_family_idx on public.event_exceptions (family_id);

-- Who an event belongs to: a family member, a child, or both.
create table public.event_attendees (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  member_id uuid references public.family_members (id) on delete cascade,
  child_id uuid references public.children (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((member_id is null) <> (child_id is null))
);
create unique index event_attendees_member_uq on public.event_attendees (event_id, member_id) where member_id is not null;
create unique index event_attendees_child_uq on public.event_attendees (event_id, child_id) where child_id is not null;
create index event_attendees_family_idx on public.event_attendees (family_id);

create table public.event_reminders (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  minutes_before int not null check (minutes_before between 0 and 40320),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, minutes_before)
);
create index event_reminders_family_idx on public.event_reminders (family_id);

-- ---------------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------------
create table public.task_categories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9_]{1,40}$'),
  name text not null check (char_length(name) between 1 and 40),
  color text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  icon text not null default 'check',
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (family_id, key)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 140),
  description text check (char_length(description) <= 4000),
  category_id uuid references public.task_categories (id) on delete set null,
  child_id uuid references public.children (id) on delete set null,
  priority public.task_priority not null default 'normal',
  due_at timestamptz,
  rrule text check (rrule is null or rrule ~ '^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)'),
  reminder_minutes_before int check (reminder_minutes_before between 0 and 40320),
  status public.task_status not null default 'open',
  completed_at timestamptz,
  completed_by uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index tasks_family_status_idx on public.tasks (family_id, status, due_at) where deleted_at is null;

create table public.task_assignments (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  member_id uuid not null references public.family_members (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (task_id, member_id)
);
create index task_assignments_family_idx on public.task_assignments (family_id);

-- ---------------------------------------------------------------------------
-- Healthcare (parents and admins only)
-- ---------------------------------------------------------------------------
create table public.healthcare_providers (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  specialty text check (char_length(specialty) <= 80),
  facility text check (char_length(facility) <= 120),
  address text check (char_length(address) <= 300),
  phone text check (char_length(phone) <= 40),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index healthcare_providers_family_idx on public.healthcare_providers (family_id);

-- Date and time live on the linked calendar event (single source of truth).
create table public.medical_appointments (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  event_id uuid not null unique references public.events (id) on delete cascade,
  provider_id uuid references public.healthcare_providers (id) on delete set null,
  doctor_name text check (char_length(doctor_name) <= 120),
  facility text check (char_length(facility) <= 120),
  address text check (char_length(address) <= 300),
  reason text check (char_length(reason) <= 300),
  notes text check (char_length(notes) <= 4000),
  follow_up_on date,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index medical_appointments_child_idx on public.medical_appointments (child_id);
create index medical_appointments_family_idx on public.medical_appointments (family_id);

-- Parents enter every date; KIDLOG never infers or prescribes a schedule.
create table public.vaccinations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  vaccine_name text not null check (char_length(vaccine_name) between 1 and 120),
  dose_number int check (dose_number between 1 and 20),
  administered_on date,
  next_due_on date,
  provider_id uuid references public.healthcare_providers (id) on delete set null,
  provider_name text check (char_length(provider_name) <= 120),
  notes text check (char_length(notes) <= 4000),
  document_id uuid,
  -- Optional all-day calendar reminder for next_due_on.
  reminder_event_id uuid unique references public.events (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (administered_on is not null or next_due_on is not null)
);
create index vaccinations_child_idx on public.vaccinations (child_id, administered_on desc);
create index vaccinations_family_idx on public.vaccinations (family_id);

create table public.health_records (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  kind text not null check (kind in ('allergy', 'medication', 'condition', 'note', 'other')),
  title text not null check (char_length(title) between 1 and 140),
  details text check (char_length(details) <= 4000),
  recorded_on date not null default current_date,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index health_records_child_idx on public.health_records (child_id);

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('ios', 'android', 'web')),
  device_name text check (char_length(device_name) <= 80),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);

create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  event_reminders boolean not null default true,
  task_reminders boolean not null default true,
  health_reminders boolean not null default true,
  overdue_reminders boolean not null default true,
  -- Off by default: previews never show medical details unless opted in.
  show_health_details boolean not null default false,
  default_event_minutes_before int not null default 30 check (default_event_minutes_before between 0 and 40320),
  quiet_hours_start time,
  quiet_hours_end time,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, family_id)
);

-- Queue + inbox. dedupe_key stops the same reminder being sent twice when a
-- user has several devices or the scheduler runs twice.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('event', 'task', 'health', 'vaccination', 'overdue', 'family')),
  title text not null,
  body text,
  data jsonb not null default '{}'::jsonb,
  dedupe_key text not null unique,
  scheduled_for timestamptz not null default now(),
  sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notifications_due_idx on public.notifications (scheduled_for) where sent_at is null;
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Tablet dashboard
-- ---------------------------------------------------------------------------
create table public.dashboard_devices (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  member_id uuid not null unique references public.family_members (id) on delete cascade,
  name text not null default 'Kitchen tablet' check (char_length(name) between 1 and 60),
  last_seen_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index dashboard_devices_family_idx on public.dashboard_devices (family_id);

create table public.dashboard_pairing_codes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  code_hash text not null,
  device_name text not null default 'Kitchen tablet',
  created_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default now() + interval '15 minutes',
  used_at timestamptz,
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index dashboard_pairing_codes_hash_idx on public.dashboard_pairing_codes (code_hash) where used_at is null;

create table public.dashboard_configs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  device_id uuid not null unique references public.dashboard_devices (id) on delete cascade,
  mode public.dashboard_mode not null default 'overview',
  -- Empty array = show everyone.
  visible_member_ids uuid[] not null default '{}',
  visible_child_ids uuid[] not null default '{}',
  theme text not null default 'auto' check (theme in ('day', 'night', 'auto')),
  night_starts time not null default '21:00',
  night_ends time not null default '06:30',
  dim_brightness numeric(3, 2) not null default 0.25 check (dim_brightness between 0.05 and 1),
  day_brightness numeric(3, 2) not null default 0.8 check (day_brightness between 0.05 and 1),
  screensaver_after_minutes int check (screensaver_after_minutes between 1 and 240),
  photo_slideshow boolean not null default true,
  photo_interval_seconds int not null default 20 check (photo_interval_seconds between 5 and 600),
  privacy_mode boolean not null default false,
  pin_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.dashboard_widgets (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  config_id uuid not null references public.dashboard_configs (id) on delete cascade,
  mode public.dashboard_mode not null,
  widget_key text not null check (widget_key in (
    'clock', 'greeting', 'today', 'upcoming', 'appointments', 'tasks',
    'children', 'reminders', 'week', 'photos', 'shopping'
  )),
  position int not null default 0,
  size public.widget_size not null default 'medium',
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (config_id, mode, widget_key)
);

-- ---------------------------------------------------------------------------
-- Shopping list and photos (minimal, for the Family Wall)
-- ---------------------------------------------------------------------------
create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  quantity text check (char_length(quantity) <= 40),
  checked boolean not null default false,
  checked_at timestamptz,
  sort_order int not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index shopping_items_family_idx on public.shopping_items (family_id) where deleted_at is null;

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  storage_path text not null,
  caption text check (char_length(caption) <= 200),
  taken_on date,
  show_on_wall boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index photos_family_idx on public.photos (family_id) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- Documents (Phase 2 UI; schema ready now)
-- ---------------------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 140),
  kind text not null default 'other' check (kind in ('birth_certificate', 'medical', 'insurance', 'vaccination', 'school', 'other')),
  storage_path text not null,
  mime_type text,
  size_bytes bigint,
  is_sensitive boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index documents_family_idx on public.documents (family_id);

create table public.document_associations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  document_id uuid not null references public.documents (id) on delete cascade,
  child_id uuid references public.children (id) on delete cascade,
  vaccination_id uuid references public.vaccinations (id) on delete cascade,
  medical_appointment_id uuid references public.medical_appointments (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index document_associations_family_idx on public.document_associations (family_id);

alter table public.vaccinations
  add constraint vaccinations_document_fk foreign key (document_id) references public.documents (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Audit log for sensitive changes
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  family_id uuid,
  table_name text not null,
  record_id uuid,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  changed_by uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_family_idx on public.audit_log (family_id, created_at desc);

create or replace function private.write_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into public.audit_log (family_id, table_name, record_id, action, changed_by, old_data, new_data)
  values (
    (v_row ->> 'family_id')::uuid,
    tg_table_name,
    (v_row ->> 'id')::uuid,
    tg_op,
    auth.uid(),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers: updated_at, actor stamps, audit
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'children', 'child_guardians', 'emergency_contacts', 'child_milestones',
    'calendars', 'event_categories', 'events', 'event_exceptions', 'event_attendees',
    'event_reminders', 'task_categories', 'tasks', 'task_assignments',
    'healthcare_providers', 'medical_appointments', 'vaccinations', 'health_records',
    'push_tokens', 'notification_preferences', 'notifications',
    'dashboard_devices', 'dashboard_pairing_codes', 'dashboard_configs', 'dashboard_widgets',
    'shopping_items', 'photos', 'documents', 'document_associations'
  ] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function private.set_updated_at()',
      t || '_updated_at', t
    );
  end loop;

  foreach t in array array[
    'children', 'child_milestones', 'events', 'event_exceptions', 'tasks',
    'medical_appointments', 'vaccinations', 'health_records', 'shopping_items',
    'photos', 'documents'
  ] loop
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function private.set_actor()',
      t || '_actor', t
    );
  end loop;

  foreach t in array array[
    'children', 'emergency_contacts', 'family_members', 'medical_appointments',
    'vaccinations', 'health_records', 'documents', 'healthcare_providers'
  ] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function private.write_audit()',
      t || '_audit', t
    );
  end loop;
end;
$$;

-- Child rows must belong to the same family as the row that references them.
create or replace function private.check_same_family()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean := true;
begin
  if tg_table_name = 'events' then
    select c.family_id = new.family_id into v_ok from public.calendars c where c.id = new.calendar_id;
  elsif tg_table_name in ('event_attendees', 'event_reminders', 'event_exceptions') then
    select e.family_id = new.family_id into v_ok from public.events e where e.id = new.event_id;
    if v_ok and tg_table_name = 'event_attendees' then
      if new.member_id is not null then
        select m.family_id = new.family_id into v_ok from public.family_members m where m.id = new.member_id;
      else
        select c.family_id = new.family_id into v_ok from public.children c where c.id = new.child_id;
      end if;
    end if;
  elsif tg_table_name = 'task_assignments' then
    select t.family_id = new.family_id into v_ok from public.tasks t where t.id = new.task_id;
    if v_ok then
      select m.family_id = new.family_id into v_ok from public.family_members m where m.id = new.member_id;
    end if;
  elsif tg_table_name in ('medical_appointments', 'vaccinations', 'health_records', 'child_milestones', 'child_guardians') then
    select c.family_id = new.family_id into v_ok from public.children c where c.id = new.child_id;
  elsif tg_table_name = 'tasks' then
    if new.child_id is not null then
      select c.family_id = new.family_id into v_ok from public.children c where c.id = new.child_id;
    end if;
  elsif tg_table_name = 'dashboard_widgets' then
    select d.family_id = new.family_id into v_ok from public.dashboard_configs d where d.id = new.config_id;
  end if;
  if v_ok is not true then
    raise exception 'Referenced record belongs to another family' using errcode = '42501';
  end if;
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'events', 'event_attendees', 'event_reminders', 'event_exceptions', 'task_assignments',
    'medical_appointments', 'vaccinations', 'health_records', 'child_milestones',
    'child_guardians', 'tasks', 'dashboard_widgets'
  ] loop
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function private.check_same_family()',
      t || '_same_family', t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  -- Everyone in the family (including the tablet) can read; parents write.
  foreach t in array array[
    'children', 'child_milestones', 'calendars', 'event_categories', 'events',
    'event_exceptions', 'event_attendees', 'event_reminders', 'task_categories',
    'tasks', 'task_assignments', 'shopping_items', 'photos', 'dashboard_devices',
    'dashboard_configs', 'dashboard_widgets', 'child_guardians'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.is_family_member(family_id))',
      t || '_select', t
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (private.is_family_parent(family_id))',
      t || '_insert', t
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (private.is_family_parent(family_id)) with check (private.is_family_parent(family_id))',
      t || '_update', t
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (private.is_family_parent(family_id))',
      t || '_delete', t
    );
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;

  -- Parents and admins only: health data, emergency contacts, documents.
  foreach t in array array[
    'healthcare_providers', 'medical_appointments', 'vaccinations', 'health_records',
    'emergency_contacts', 'documents', 'document_associations'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (private.is_family_parent(family_id)) with check (private.is_family_parent(family_id))',
      t || '_parents', t
    );
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

-- Pairing codes: never readable by clients; only through RPCs.
alter table public.dashboard_pairing_codes enable row level security;

-- PIN hashes live in their own table with RLS on and no policies, so no
-- client can ever read them. Only security-definer RPCs touch it.
create table public.dashboard_device_secrets (
  device_id uuid primary key references public.dashboard_devices (id) on delete cascade,
  family_id uuid not null references public.families (id) on delete cascade,
  pin_hash text,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.dashboard_device_secrets enable row level security;
create trigger dashboard_device_secrets_updated_at before update on public.dashboard_device_secrets
  for each row execute function private.set_updated_at();

-- Personal rows.
alter table public.push_tokens enable row level security;
create policy push_tokens_own on public.push_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.push_tokens to authenticated;

alter table public.notification_preferences enable row level security;
create policy notification_preferences_own on public.notification_preferences for all to authenticated
  using (user_id = (select auth.uid()) and private.is_family_member(family_id))
  with check (user_id = (select auth.uid()) and private.is_family_member(family_id));
grant select, insert, update, delete on public.notification_preferences to authenticated;

alter table public.notifications enable row level security;
create policy notifications_own_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_own_read on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

alter table public.audit_log enable row level security;
create policy audit_log_admin on public.audit_log for select to authenticated
  using (family_id is not null and private.is_family_admin(family_id));
grant select on public.audit_log to authenticated;

-- ---------------------------------------------------------------------------
-- Health events on the shared calendar carry no medical details.
-- Title is generated ("Doctor appointment · Lea"); details stay in the
-- parents-only medical_appointments / vaccinations tables.
-- ---------------------------------------------------------------------------
create or replace function private.scrub_health_event()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.sensitivity = 'health' then
    new.description := null;
    new.location := null;
  end if;
  return new;
end;
$$;
create trigger events_scrub_health before insert or update on public.events
  for each row execute function private.scrub_health_event();

-- ---------------------------------------------------------------------------
-- Realtime: publish the tables devices subscribe to.
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table
  public.events, public.event_exceptions, public.event_attendees,
  public.tasks, public.task_assignments, public.children, public.family_members,
  public.shopping_items, public.photos, public.dashboard_configs, public.dashboard_widgets,
  public.medical_appointments, public.vaccinations;
