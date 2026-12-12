-- Run this in the Supabase SQL Editor to restore profile creation and repair
-- existing Auth users whose profile or consent row is missing.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'patient'
    check (role in ('patient', 'therapist', 'caregiver')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.consents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  health_data boolean not null default true,
  analysis boolean not null default false,
  sharing_with_care_team boolean not null default false,
  notifications boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_owner(user_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() = user_uuid;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data->>'role', 'patient');
  if requested_role not in ('patient', 'therapist', 'caregiver') then
    requested_role := 'patient';
  end if;

  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(new.raw_user_meta_data->>'name', ''),
      ''
    ),
    requested_role
  )
  on conflict (id) do nothing;

  insert into public.consents (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

insert into public.profiles (id, full_name, role)
select
  users.id,
  coalesce(
    nullif(users.raw_user_meta_data->>'full_name', ''),
    nullif(users.raw_user_meta_data->>'name', ''),
    ''
  ),
  case
    when users.raw_user_meta_data->>'role' in ('patient', 'therapist', 'caregiver')
      then users.raw_user_meta_data->>'role'
    else 'patient'
  end
from auth.users as users
on conflict (id) do nothing;

insert into public.consents (user_id)
select users.id
from auth.users as users
on conflict (user_id) do nothing;

alter table public.profiles enable row level security;
alter table public.consents enable row level security;

drop policy if exists "profiles_select_owner" on public.profiles;
create policy "profiles_select_owner"
on public.profiles for select to authenticated
using (is_owner(id) or is_linked_care_team(id));

drop policy if exists "profiles_insert_owner" on public.profiles;
create policy "profiles_insert_owner"
on public.profiles for insert to authenticated
with check (is_owner(id));

drop policy if exists "profiles_update_owner" on public.profiles;
create policy "profiles_update_owner"
on public.profiles for update to authenticated
using (is_owner(id))
with check (is_owner(id));

drop policy if exists "consents_select_owner" on public.consents;
create policy "consents_select_owner"
on public.consents for select to authenticated
using (is_owner(user_id));

drop policy if exists "consents_insert_owner" on public.consents;
create policy "consents_insert_owner"
on public.consents for insert to authenticated
with check (is_owner(user_id));

drop policy if exists "consents_update_owner" on public.consents;
create policy "consents_update_owner"
on public.consents for update to authenticated
using (is_owner(user_id))
with check (is_owner(user_id));
