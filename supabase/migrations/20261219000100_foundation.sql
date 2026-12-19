-- KIDLOG foundation: shared helpers, accounts, families, membership and invitations.
-- Every family-owned table carries family_id and is protected by RLS through
-- private.has_family_role(). Helpers live in the non-exposed "private" schema.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.family_role as enum ('admin', 'parent', 'caregiver', 'dashboard');

-- ---------------------------------------------------------------------------
-- Generic triggers
-- ---------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Stamps created_by / updated_by from the caller's JWT. Never trusts client values.
create or replace function private.set_actor()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
  else
    new.created_by := old.created_by;
  end if;
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  avatar_path text,
  locale text not null default 'en',
  timezone text not null default 'Europe/Berlin',
  is_device boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, is_device)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', ''),
    coalesce(new.is_anonymous, false)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Families and membership
-- ---------------------------------------------------------------------------
create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  timezone text not null default 'Europe/Berlin',
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create trigger families_updated_at before update on public.families
  for each row execute function private.set_updated_at();
create trigger families_actor before insert or update on public.families
  for each row execute function private.set_actor();

create table public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.family_role not null,
  display_name text not null default '' check (char_length(display_name) <= 80),
  color text not null default '#C9DDED' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (family_id, user_id)
);

create index family_members_user_idx on public.family_members (user_id) where deleted_at is null;
create trigger family_members_updated_at before update on public.family_members
  for each row execute function private.set_updated_at();

-- Core authorisation helper. SECURITY DEFINER so policies on family_members
-- itself do not recurse.
create or replace function private.has_family_role(
  p_family_id uuid,
  p_roles public.family_role[] default array['admin', 'parent']::public.family_role[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.family_members m
    join public.families f on f.id = m.family_id
    where m.family_id = p_family_id
      and m.user_id = auth.uid()
      and m.deleted_at is null
      and f.deleted_at is null
      and m.role = any (p_roles)
  );
$$;

create or replace function private.is_family_member(p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_family_role(
    p_family_id,
    array['admin', 'parent', 'caregiver', 'dashboard']::public.family_role[]
  );
$$;

create or replace function private.is_family_parent(p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_family_role(p_family_id, array['admin', 'parent']::public.family_role[]);
$$;

create or replace function private.is_family_admin(p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_family_role(p_family_id, array['admin']::public.family_role[]);
$$;

grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Invitations (single-use, hashed, expiring)
-- ---------------------------------------------------------------------------
create table public.family_invitations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families (id) on delete cascade,
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.family_role not null default 'parent' check (role in ('parent', 'caregiver')),
  token_hash text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index family_invitations_family_idx on public.family_invitations (family_id);
create trigger family_invitations_updated_at before update on public.family_invitations
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.family_invitations enable row level security;

-- Profiles: yourself, plus people who share a family with you.
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.family_members theirs
      where theirs.user_id = profiles.id
        and theirs.deleted_at is null
        and private.is_family_member(theirs.family_id)
    )
  );
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Families: members read, admins update. Creation goes through create_family().
create policy families_select on public.families for select to authenticated
  using (private.is_family_member(id));
create policy families_update on public.families for update to authenticated
  using (private.is_family_admin(id)) with check (private.is_family_admin(id));

-- Membership: members see their family; you may edit your own colour/name;
-- admins manage everyone. Inserts happen only through security-definer RPCs.
create policy family_members_select on public.family_members for select to authenticated
  using (private.is_family_member(family_id));
create policy family_members_update_self on public.family_members for update to authenticated
  using (user_id = (select auth.uid()) and role <> 'dashboard')
  with check (user_id = (select auth.uid()) and role <> 'dashboard');
create policy family_members_update_admin on public.family_members for update to authenticated
  using (private.is_family_admin(family_id)) with check (private.is_family_admin(family_id));

-- Role changes are admin-only even through the self-update policy.
create or replace function private.guard_member_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     or new.user_id is distinct from old.user_id
     or new.family_id is distinct from old.family_id then
    if not private.is_family_admin(old.family_id) then
      raise exception 'Only a family admin can change roles' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger family_members_guard before update on public.family_members
  for each row execute function private.guard_member_role();

create policy family_invitations_admin on public.family_invitations for select to authenticated
  using (private.is_family_admin(family_id));
create policy family_invitations_revoke on public.family_invitations for update to authenticated
  using (private.is_family_admin(family_id)) with check (private.is_family_admin(family_id));

grant select, update on public.profiles to authenticated;
grant select, update on public.families to authenticated;
grant select, update on public.family_members to authenticated;
grant select, update on public.family_invitations to authenticated;
