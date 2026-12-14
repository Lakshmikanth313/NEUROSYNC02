-- NeuroSync Care & Privacy migration.
-- Safe to run repeatedly after supabase/schema.sql and supabase/recovery_engine.sql.

begin;

create table if not exists public.care_team (
  patient_id uuid not null references auth.users(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('therapist', 'caregiver')),
  linked_at timestamptz not null default now(),
  primary key (patient_id, member_id)
);

create table if not exists public.invite_codes (
  code text primary key
    check (code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'),
  patient_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  revoked boolean not null default false,
  redeemed_by uuid references auth.users(id) on delete set null,
  redeemed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.invite_codes
  add column if not exists redeemed_by uuid references auth.users(id) on delete set null,
  add column if not exists redeemed_at timestamptz;

alter table public.alerts
  add column if not exists acknowledged boolean not null default false,
  add column if not exists acknowledged_by uuid,
  add column if not exists acknowledged_at timestamptz;

create table if not exists public.invite_code_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  window_started_at timestamptz not null default now(),
  blocked_until timestamptz
);

create index if not exists invite_codes_patient_expiry_idx
  on public.invite_codes (patient_id, expires_at desc);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.invite_codes'::regclass
      and conname = 'invite_codes_unambiguous_code_check'
  ) then
    alter table public.invite_codes
      add constraint invite_codes_unambiguous_code_check
      check (code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$');
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.invite_codes'::regclass
      and conname = 'invite_codes_redemption_check'
  ) then
    alter table public.invite_codes
      add constraint invite_codes_redemption_check
      check (redeemed_by is null or redeemed_at is not null);
  end if;
end;
$$;

create or replace function public.can_view_patient(patient_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select auth.uid() is not null
    and (
      public.is_owner(patient_uuid)
      or public.is_linked_care_team(patient_uuid)
    );
$$;

revoke all on function public.can_view_patient(uuid) from public, anon, authenticated;

create or replace function public.neurosync_guard_alert_acknowledgement()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if (to_jsonb(new) - 'acknowledged' - 'acknowledged_by' - 'acknowledged_at')
      is distinct from
     (to_jsonb(old) - 'acknowledged' - 'acknowledged_by' - 'acknowledged_at') then
    raise exception 'Alert fields other than acknowledgement cannot be changed';
  end if;

  if old.acknowledged then
    if new.acknowledged is distinct from old.acknowledged
        or new.acknowledged_by is distinct from old.acknowledged_by
        or new.acknowledged_at is distinct from old.acknowledged_at then
      raise exception 'An acknowledged alert cannot be changed again';
    end if;
    return new;
  end if;

  if new.acknowledged then
    if auth.uid() is not null then
      new.acknowledged_by := auth.uid();
    elsif current_user not in ('service_role', 'postgres') then
      raise exception 'Authentication is required to acknowledge an alert';
    end if;
    new.acknowledged_at := now();
  elsif new.acknowledged_by is distinct from old.acknowledged_by
      or new.acknowledged_at is distinct from old.acknowledged_at then
    raise exception 'Acknowledgement fields require acknowledged=true';
  end if;

  return new;
end;
$$;

drop trigger if exists alerts_guard_acknowledgement
  on public.alerts;
create trigger alerts_guard_acknowledgement
before update on public.alerts
for each row
execute function public.neurosync_guard_alert_acknowledgement();

revoke all on function public.neurosync_guard_alert_acknowledgement()
  from public, anon, authenticated;

drop policy if exists alerts_no_client_write on public.alerts;
drop policy if exists alerts_update_acknowledgement on public.alerts;
create policy alerts_update_acknowledgement
on public.alerts
for update
to authenticated
using (public.is_owner(patient_id) or public.is_linked_care_team(patient_id))
with check (public.is_owner(patient_id) or public.is_linked_care_team(patient_id));

drop policy if exists alerts_insert_denied on public.alerts;
create policy alerts_insert_denied
on public.alerts
for insert
to anon, authenticated
with check (false);

drop policy if exists alerts_delete_denied on public.alerts;
create policy alerts_delete_denied
on public.alerts
for delete
to anon, authenticated
using (false);

revoke insert, delete, update on public.alerts from public, anon, authenticated;
grant update (acknowledged, acknowledged_by, acknowledged_at)
  on public.alerts to authenticated;
grant select, insert, update, delete
  on public.alerts, public.care_team, public.invite_codes
  to service_role;

create or replace function public.acknowledge_alert(alert_uuid uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication is required to acknowledge an alert';
  end if;

  update public.alerts
  set acknowledged = true
  where id = alert_uuid
    and public.can_view_patient(patient_id);

  if not found then
    raise exception 'Alert not found or you do not have permission to acknowledge it';
  end if;
end;
$$;

revoke all on function public.acknowledge_alert(uuid) from public, anon;
grant execute on function public.acknowledge_alert(uuid) to authenticated;

create or replace function public.acknowledge_all_alerts(patient_uuid uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  acknowledged_count integer;
begin
  if auth.uid() is null or not public.can_view_patient(patient_uuid) then
    raise exception 'You do not have permission to acknowledge these alerts';
  end if;

  update public.alerts
  set acknowledged = true
  where alerts.patient_id = patient_uuid
    and alerts.acknowledged = false;

  get diagnostics acknowledged_count = row_count;
  return acknowledged_count;
end;
$$;

revoke all on function public.acknowledge_all_alerts(uuid) from public, anon;
grant execute on function public.acknowledge_all_alerts(uuid) to authenticated;

alter table public.care_team enable row level security;
alter table public.invite_codes enable row level security;
alter table public.invite_code_attempts enable row level security;

drop policy if exists care_team_select_owner on public.care_team;
create policy care_team_select_owner
on public.care_team
for select
to authenticated
using (public.is_owner(patient_id));

drop policy if exists care_team_select_member on public.care_team;
create policy care_team_select_member
on public.care_team
for select
to authenticated
using (member_id = auth.uid());

drop policy if exists care_team_no_client_write on public.care_team;
create policy care_team_no_client_write
on public.care_team
for all
to authenticated
using (false)
with check (false);

drop policy if exists invite_codes_select_owner on public.invite_codes;
create policy invite_codes_select_owner
on public.invite_codes
for select
to authenticated
using (public.is_owner(patient_id));

drop policy if exists invite_codes_no_client_write on public.invite_codes;
create policy invite_codes_no_client_write
on public.invite_codes
for all
to authenticated
using (false)
with check (false);

revoke insert, update, delete on public.care_team from public, anon, authenticated;
revoke insert, update, delete on public.invite_codes from public, anon, authenticated;
revoke all on public.invite_code_attempts from public, anon, authenticated;
grant select on public.care_team, public.invite_codes to authenticated;

drop policy if exists profiles_select_care_team_members on public.profiles;
create policy profiles_select_care_team_members
on public.profiles
for select
to authenticated
using (
  exists (
    select 1
    from public.care_team
    where care_team.patient_id = auth.uid()
      and care_team.member_id = profiles.id
  )
);

create or replace function public.generate_invite_code()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  v_role text;
  sharing_enabled boolean;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  random_bytes bytea;
  generated_code text;
  expiry timestamptz := now() + interval '48 hours';
  inserted_rows integer;
begin
  if current_user_id is null then
    return jsonb_build_object('success', false, 'error', 'Authentication is required');
  end if;

  select role into v_role
  from public.profiles
  where id = current_user_id;

  if v_role is distinct from 'patient' then
    return jsonb_build_object('success', false, 'error', 'Only patients can generate invite codes');
  end if;

  select coalesce(consents.sharing_with_care_team, false)
    into sharing_enabled
  from public.consents
  where user_id = current_user_id;

  if coalesce(sharing_enabled, false) is not true then
    return jsonb_build_object('success', false, 'error', 'Enable care-team sharing before generating an invite code');
  end if;

  for attempt in 1..10 loop
    random_bytes := uuid_send(gen_random_uuid());
    generated_code := '';
    for char_index in 0..5 loop
      generated_code := generated_code
        || substr(alphabet, (get_byte(random_bytes, char_index) & 31) + 1, 1);
    end loop;

    insert into public.invite_codes (code, patient_id, expires_at, revoked)
    values (generated_code, current_user_id, expiry, false)
    on conflict (code) do nothing;

    get diagnostics inserted_rows = row_count;
    if inserted_rows = 1 then
      update public.invite_codes
      set revoked = true
      where patient_id = current_user_id
        and code <> generated_code
        and revoked = false
        and redeemed_at is null;

      return jsonb_build_object(
        'success', true,
        'code', generated_code,
        'expires_at', expiry
      );
    end if;
  end loop;

  return jsonb_build_object('success', false, 'error', 'Could not create a unique invite code; please try again');
end;
$$;

create or replace function public.revoke_invite_code()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  v_role text;
  revoked_rows integer;
begin
  if current_user_id is null then
    return jsonb_build_object('success', false, 'error', 'Authentication is required');
  end if;

  select role into v_role
  from public.profiles
  where id = current_user_id;

  if v_role is distinct from 'patient' then
    return jsonb_build_object('success', false, 'error', 'Only patients can revoke invite codes');
  end if;

  update public.invite_codes
  set revoked = true
  where patient_id = current_user_id
    and revoked = false
    and redeemed_at is null;

  get diagnostics revoked_rows = row_count;
  return jsonb_build_object('success', true, 'revoked', true, 'count', revoked_rows);
end;
$$;

create or replace function public.redeem_invite_code(code text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  v_role text;
  v_attempt_count integer;
  window_started timestamptz;
  blocked_until_time timestamptz;
  invite public.invite_codes%rowtype;
  patient_sharing boolean;
  patient_name text;
  failure_message text;
  count_as_failed_attempt boolean := false;
begin
  if current_user_id is null then
    return jsonb_build_object('success', false, 'error', 'Authentication is required');
  end if;

  select role into v_role
  from public.profiles
  where id = current_user_id;

  if v_role is null or v_role not in ('therapist', 'caregiver') then
    return jsonb_build_object('success', false, 'error', 'Only therapists or caregivers can redeem invite codes');
  end if;

  insert into public.invite_code_attempts (user_id)
  values (current_user_id)
  on conflict (user_id) do nothing;

  select invite_code_attempts.attempt_count,
         invite_code_attempts.window_started_at,
         invite_code_attempts.blocked_until
    into v_attempt_count, window_started, blocked_until_time
  from public.invite_code_attempts
  where user_id = current_user_id
  for update;

  if blocked_until_time is not null and blocked_until_time > now() then
    return jsonb_build_object(
      'success', false,
      'error', 'Too many invalid invite attempts. Try again in 15 minutes.'
    );
  end if;

  if window_started <= now() - interval '15 minutes' then
    v_attempt_count := 0;
    update public.invite_code_attempts
    set attempt_count = 0,
        window_started_at = now(),
        blocked_until = null
    where user_id = current_user_id;
  end if;

  if $1 is null or upper(btrim($1)) !~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$' then
    failure_message := 'Invalid invite code';
    count_as_failed_attempt := true;
  else
    select *
      into invite
    from public.invite_codes
    where invite_codes.code = upper(btrim($1))
    for update;

    if not found then
      failure_message := 'Invalid invite code';
      count_as_failed_attempt := true;
    elsif invite.revoked then
      failure_message := 'Invite code has been revoked';
      count_as_failed_attempt := true;
    elsif invite.expires_at <= now() then
      failure_message := 'Invite code has expired';
      count_as_failed_attempt := true;
    elsif invite.redeemed_at is not null or invite.redeemed_by is not null then
      failure_message := 'Invite code has already been used';
      count_as_failed_attempt := true;
    elsif invite.patient_id = current_user_id then
      failure_message := 'You cannot redeem your own invite code';
    else
      select coalesce(consents.sharing_with_care_team, false)
        into patient_sharing
      from public.consents
      where user_id = invite.patient_id;

      if coalesce(patient_sharing, false) is not true then
        failure_message := 'The patient has disabled care-team sharing';
      end if;
    end if;
  end if;

  if failure_message is not null then
    if count_as_failed_attempt then
      v_attempt_count := v_attempt_count + 1;
      if v_attempt_count >= 5 then
        blocked_until_time := now() + interval '15 minutes';
      else
        blocked_until_time := null;
      end if;

      update public.invite_code_attempts
      set attempt_count = v_attempt_count,
          blocked_until = blocked_until_time
      where user_id = current_user_id;

      if v_attempt_count >= 5 then
        failure_message := 'Too many invalid invite attempts. Try again in 15 minutes.';
      end if;
    end if;

    return jsonb_build_object('success', false, 'error', failure_message);
  end if;

  insert into public.care_team (patient_id, member_id, role, linked_at)
  values (invite.patient_id, current_user_id, v_role, now())
  on conflict (patient_id, member_id)
  do update set role = excluded.role, linked_at = now();

  update public.invite_codes
  set redeemed_by = current_user_id,
      redeemed_at = now()
  where invite_codes.code = invite.code;

  delete from public.invite_code_attempts
  where user_id = current_user_id;

  select full_name into patient_name
  from public.profiles
  where id = invite.patient_id;

  return jsonb_build_object(
    'success', true,
    'patient_id', invite.patient_id,
    'patient_name', coalesce(patient_name, 'Patient'),
    'role', v_role,
    'linked_at', now()
  );
end;
$$;

revoke all on function public.generate_invite_code() from public, anon;
revoke all on function public.revoke_invite_code() from public, anon;
revoke all on function public.redeem_invite_code(text) from public, anon;
grant execute on function public.generate_invite_code() to authenticated;
grant execute on function public.revoke_invite_code() to authenticated;
grant execute on function public.redeem_invite_code(text) to authenticated;

do $$
declare
  table_name text;
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    execute 'create publication supabase_realtime';
  end if;

  foreach table_name in array array[
    'alerts',
    'care_team',
    'invite_codes',
    'consents',
    'patient_profiles',
    'daily_logs',
    'exercise_sessions',
    'clinical_assessments',
    'recovery_index',
    'recovery_index_history',
    'rom_measurements',
    'rehab_plans',
    'rehab_plan_completions',
    'doctor_reports'
  ] loop
    if to_regclass(format('public.%I', table_name)) is not null
      and not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = table_name
      ) then
      execute format(
        'alter publication supabase_realtime add table public.%I',
        table_name
      );
    end if;
  end loop;
end;
$$;

commit;

-- Verification queries: run after the migration (and again after a second run).
select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'alerts' and column_name in (
      'acknowledged', 'acknowledged_by', 'acknowledged_at'
    ))
    or (table_name = 'invite_codes' and column_name in (
      'code', 'patient_id', 'expires_at', 'revoked', 'redeemed_by', 'redeemed_at'
    ))
    or (table_name = 'care_team' and column_name in (
      'patient_id', 'member_id', 'role', 'linked_at'
    ))
  )
order by table_name, ordinal_position;

select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('alerts', 'care_team', 'invite_codes', 'profiles')
order by tablename, policyname;

select tgname, tgenabled
from pg_trigger
where tgrelid = 'public.alerts'::regclass
  and not tgisinternal
order by tgname;

select
  has_table_privilege('anon', 'public.alerts', 'INSERT') as anon_can_insert_alerts,
  has_table_privilege('authenticated', 'public.alerts', 'INSERT') as authenticated_can_insert_alerts,
  has_table_privilege('anon', 'public.alerts', 'DELETE') as anon_can_delete_alerts,
  has_table_privilege('authenticated', 'public.alerts', 'DELETE') as authenticated_can_delete_alerts,
  has_column_privilege('authenticated', 'public.alerts', 'acknowledged', 'UPDATE') as authenticated_can_update_acknowledged,
  has_column_privilege('authenticated', 'public.alerts', 'message', 'UPDATE') as authenticated_can_update_message;

select p.proname,
       pg_get_function_identity_arguments(p.oid) as arguments,
       p.prosecdef as security_definer,
       p.proconfig as function_settings,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_can_execute,
       has_function_privilege('anon', p.oid, 'execute') as anon_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'can_view_patient', 'acknowledge_alert', 'acknowledge_all_alerts', 'generate_invite_code',
    'revoke_invite_code', 'redeem_invite_code'
  )
order by p.proname;

select pubname, schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
  and tablename in ('alerts', 'care_team', 'invite_codes', 'consents')
order by tablename;
