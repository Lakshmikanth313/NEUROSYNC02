-- NeuroSync ROM measurements, atomic camera-session saves, and photo saves.
-- Requires the existing NeuroSync schema and fixed Recovery Engine.
-- Idempotent: safe to execute more than once.

begin;

do $$
begin
  if to_regprocedure('public.recompute_recovery_index(uuid)') is null then
    raise exception 'Install the fixed Recovery Engine before this migration.';
  end if;
  if to_regprocedure('public.is_linked_care_team(uuid)') is null then
    raise exception 'Expected public.is_linked_care_team(uuid) from supabase/schema.sql.';
  end if;
end;
$$;

alter table public.exercise_sessions
  add column if not exists sets_completed integer not null default 0,
  add column if not exists stopped_early boolean not null default false,
  add column if not exists stop_reason text,
  add column if not exists fatigue_level integer,
  add column if not exists tracked_by_camera boolean not null default false,
  add column if not exists reps_counted integer not null default 0,
  add column if not exists best_rom_deg numeric,
  add column if not exists avg_rom_deg numeric,
  add column if not exists target_rom_deg numeric,
  add column if not exists compensation_flag boolean not null default false,
  add column if not exists smoothness_score numeric,
  add column if not exists rom_per_rep jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.exercise_sessions'::regclass
      and conname = 'neurosync_exercise_sets_completed_check'
  ) then
    alter table public.exercise_sessions
      add constraint neurosync_exercise_sets_completed_check
      check (sets_completed >= 0) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.exercise_sessions'::regclass
      and conname = 'neurosync_exercise_fatigue_level_check'
  ) then
    alter table public.exercise_sessions
      add constraint neurosync_exercise_fatigue_level_check
      check (fatigue_level is null or fatigue_level between 1 and 10) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.exercise_sessions'::regclass
      and conname = 'neurosync_exercise_stop_reason_check'
  ) then
    alter table public.exercise_sessions
      add constraint neurosync_exercise_stop_reason_check
      check (stop_reason is null or char_length(stop_reason) <= 240) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.exercise_sessions'::regclass
      and conname = 'neurosync_exercise_reps_counted_check'
  ) then
    alter table public.exercise_sessions
      add constraint neurosync_exercise_reps_counted_check
      check (reps_counted >= 0) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.exercise_sessions'::regclass
      and conname = 'neurosync_exercise_best_rom_check'
  ) then
    alter table public.exercise_sessions
      add constraint neurosync_exercise_best_rom_check
      check (best_rom_deg is null or best_rom_deg between 0 and 360) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.exercise_sessions'::regclass
      and conname = 'neurosync_exercise_avg_rom_check'
  ) then
    alter table public.exercise_sessions
      add constraint neurosync_exercise_avg_rom_check
      check (avg_rom_deg is null or avg_rom_deg between 0 and 360) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.exercise_sessions'::regclass
      and conname = 'neurosync_exercise_target_rom_check'
  ) then
    alter table public.exercise_sessions
      add constraint neurosync_exercise_target_rom_check
      check (target_rom_deg is null or target_rom_deg between 0 and 360) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.exercise_sessions'::regclass
      and conname = 'neurosync_exercise_smoothness_check'
  ) then
    alter table public.exercise_sessions
      add constraint neurosync_exercise_smoothness_check
      check (smoothness_score is null or smoothness_score between 0 and 100) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.exercise_sessions'::regclass
      and conname = 'neurosync_exercise_rom_per_rep_array_check'
  ) then
    alter table public.exercise_sessions
      add constraint neurosync_exercise_rom_per_rep_array_check
      check (rom_per_rep is null or jsonb_typeof(rom_per_rep) = 'array')
      not valid;
  end if;
end;
$$;

create table if not exists public.rom_measurements (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid null references public.exercise_sessions(id) on delete set null,
  client_request_id uuid,
  exercise_id text not null,
  source text not null check (source in ('camera_live', 'gallery_photo')),
  joint text not null,
  side text not null check (side in ('left', 'right')),
  best_angle_deg numeric
    check (best_angle_deg is null or best_angle_deg between 0 and 360),
  avg_angle_deg numeric
    check (avg_angle_deg is null or avg_angle_deg between 0 and 360),
  target_angle_deg numeric
    check (target_angle_deg is null or target_angle_deg between 0 and 360),
  reps_counted integer
    check (reps_counted is null or reps_counted >= 0),
  confidence numeric
    check (confidence is null or confidence between 0 and 1),
  compensation_flag boolean not null default false,
  smoothness_score numeric
    check (smoothness_score is null or smoothness_score between 0 and 100),
  measured_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.rom_measurements
  add column if not exists client_request_id uuid;

create index if not exists rom_measurements_patient_measured_idx
  on public.rom_measurements (patient_id, measured_at desc);
create index if not exists rom_measurements_patient_exercise_idx
  on public.rom_measurements (patient_id, exercise_id);
create index if not exists rom_measurements_created_at_idx
  on public.rom_measurements (created_at desc);
create unique index if not exists rom_measurements_client_request_uidx
  on public.rom_measurements (patient_id, client_request_id)
  where client_request_id is not null;
create index if not exists rom_measurements_session_idx
  on public.rom_measurements (session_id)
  where session_id is not null;

alter table public.rom_measurements enable row level security;

drop policy if exists rom_measurements_select_owner_or_care_team
  on public.rom_measurements;
create policy rom_measurements_select_owner_or_care_team
  on public.rom_measurements
  for select to authenticated
  using (
    patient_id = auth.uid()
    or public.is_linked_care_team(patient_id)
  );

drop policy if exists rom_measurements_insert_owner
  on public.rom_measurements;
create policy rom_measurements_insert_owner
  on public.rom_measurements
  for insert to authenticated
  with check (patient_id = auth.uid());

drop policy if exists rom_measurements_update_owner
  on public.rom_measurements;
create policy rom_measurements_update_owner
  on public.rom_measurements
  for update to authenticated
  using (patient_id = auth.uid())
  with check (patient_id = auth.uid());

drop policy if exists rom_measurements_delete_owner
  on public.rom_measurements;
create policy rom_measurements_delete_owner
  on public.rom_measurements
  for delete to authenticated
  using (patient_id = auth.uid());

revoke all on table public.rom_measurements from public, anon, authenticated;
grant select, insert, update, delete
  on table public.rom_measurements to authenticated;

-- This RPC uses auth.uid() rather than accepting a patient ID. Both inserts
-- happen in the same PostgreSQL transaction; a failure rolls back both rows.
create or replace function public.save_camera_session(p_payload jsonb)
returns table(session_id uuid, measurement_id uuid)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  patient_uuid uuid := auth.uid();
  saved_session_id uuid;
  saved_measurement_id uuid;
  v_exercise_id text;
  v_joint text;
  v_side text;
  v_reps integer;
  v_duration_sec integer;
  v_pain_level integer;
  v_fatigue_level integer;
  v_sets_completed integer;
  v_stopped_early boolean;
  v_stop_reason text;
  v_reps_counted integer;
  v_best_angle numeric;
  v_avg_angle numeric;
  v_target_angle numeric;
  v_confidence numeric;
  v_compensation boolean;
  v_smoothness numeric;
  v_rom_per_rep jsonb;
  v_measured_at timestamptz;
  v_client_request_id uuid;
begin
  if patient_uuid is null then
    raise exception 'Sign in is required to save camera measurements.'
      using errcode = '28000';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Camera-session payload must be a JSON object.'
      using errcode = '22023';
  end if;
  if not coalesce(public.health_processing_enabled(patient_uuid), false) then
    raise exception 'Enable health-data processing consent before saving.'
      using errcode = '42501';
  end if;

  v_exercise_id := nullif(btrim(p_payload->>'exercise_id'), '');
  v_joint := coalesce(nullif(btrim(p_payload->>'joint'), ''),
    case p_payload->>'exercise_id'
      when 'ex_shoulder_reach' then 'shoulder_flexion'
      when 'ex_seated_march' then 'knee_flexion'
      else 'joint_angle'
    end);
  v_side := p_payload->>'side';
  v_reps_counted := coalesce(
    nullif(p_payload->>'reps_counted', '')::integer, 0);
  v_reps := coalesce(
    nullif(p_payload->>'reps', '')::integer, v_reps_counted);
  v_duration_sec := coalesce(
    nullif(p_payload->>'duration_sec', '')::integer, 0);
  v_pain_level := coalesce(nullif(p_payload->>'pain_level', '')::integer, 0);
  v_fatigue_level := nullif(p_payload->>'fatigue_level', '')::integer;
  v_sets_completed := coalesce(
    nullif(p_payload->>'sets_completed', '')::integer, 0);
  v_stopped_early := coalesce(
    nullif(p_payload->>'stopped_early', '')::boolean, false);
  v_stop_reason := nullif(p_payload->>'stop_reason', '');
  v_best_angle := nullif(p_payload->>'best_angle_deg', '')::numeric;
  v_avg_angle := nullif(p_payload->>'avg_angle_deg', '')::numeric;
  v_target_angle := nullif(p_payload->>'target_angle_deg', '')::numeric;
  v_confidence := nullif(p_payload->>'confidence', '')::numeric;
  v_compensation := coalesce(
    nullif(p_payload->>'compensation_flag', '')::boolean, false);
  v_smoothness := nullif(p_payload->>'smoothness_score', '')::numeric;
  v_rom_per_rep := p_payload->'rom_per_rep';
  v_client_request_id := nullif(
    p_payload->>'client_request_id', '')::uuid;
  v_measured_at := coalesce(
    nullif(p_payload->>'measured_at', '')::timestamptz, now());

  if v_client_request_id is null then
    raise exception 'client_request_id is required.'
      using errcode = '22023';
  end if;
  if v_exercise_id is null then
    raise exception 'exercise_id is required.' using errcode = '22023';
  end if;
  if v_side is null or v_side not in ('left', 'right') then
    raise exception 'side must be left or right.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext(
    patient_uuid::text || ':' || v_client_request_id::text)::bigint);
  select measurement.session_id, measurement.id
    into saved_session_id, saved_measurement_id
  from public.rom_measurements as measurement
  where measurement.patient_id = patient_uuid
    and measurement.client_request_id = v_client_request_id;
  if found then
    return query select saved_session_id, saved_measurement_id;
    return;
  end if;

  insert into public.exercise_sessions (
    patient_id,
    exercise_id,
    reps,
    duration_sec,
    pain_level,
    completed_at,
    sets_completed,
    stopped_early,
    stop_reason,
    fatigue_level,
    tracked_by_camera,
    reps_counted,
    best_rom_deg,
    avg_rom_deg,
    target_rom_deg,
    compensation_flag,
    smoothness_score,
    rom_per_rep
  )
  values (
    patient_uuid,
    v_exercise_id,
    v_reps,
    v_duration_sec,
    v_pain_level,
    v_measured_at,
    v_sets_completed,
    v_stopped_early,
    v_stop_reason,
    v_fatigue_level,
    true,
    v_reps_counted,
    v_best_angle,
    v_avg_angle,
    v_target_angle,
    v_compensation,
    v_smoothness,
    v_rom_per_rep
  )
  returning id into saved_session_id;

  insert into public.rom_measurements (
    patient_id,
    session_id,
    client_request_id,
    exercise_id,
    source,
    joint,
    side,
    best_angle_deg,
    avg_angle_deg,
    target_angle_deg,
    reps_counted,
    confidence,
    compensation_flag,
    smoothness_score,
    measured_at
  )
  values (
    patient_uuid,
    saved_session_id,
    v_client_request_id,
    v_exercise_id,
    'camera_live',
    v_joint,
    v_side,
    v_best_angle,
    v_avg_angle,
    v_target_angle,
    v_reps_counted,
    v_confidence,
    v_compensation,
    v_smoothness,
    v_measured_at
  )
  returning id into saved_measurement_id;

  return query select saved_session_id, saved_measurement_id;
end;
$$;

create or replace function public.save_photo_measurement(p_payload jsonb)
returns table(measurement_id uuid)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  patient_uuid uuid := auth.uid();
  saved_measurement_id uuid;
  v_exercise_id text;
  v_joint text;
  v_side text;
  v_best_angle numeric;
  v_avg_angle numeric;
  v_target_angle numeric;
  v_confidence numeric;
  v_measured_at timestamptz;
  v_client_request_id uuid;
begin
  if patient_uuid is null then
    raise exception 'Sign in is required to save photo measurements.'
      using errcode = '28000';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Photo-measurement payload must be a JSON object.'
      using errcode = '22023';
  end if;
  if not coalesce(public.health_processing_enabled(patient_uuid), false) then
    raise exception 'Enable health-data processing consent before saving.'
      using errcode = '42501';
  end if;

  v_exercise_id := nullif(btrim(p_payload->>'exercise_id'), '');
  v_joint := nullif(btrim(p_payload->>'joint'), '');
  v_side := p_payload->>'side';
  v_best_angle := nullif(p_payload->>'best_angle_deg', '')::numeric;
  v_avg_angle := nullif(p_payload->>'avg_angle_deg', '')::numeric;
  v_target_angle := nullif(p_payload->>'target_angle_deg', '')::numeric;
  v_confidence := nullif(p_payload->>'confidence', '')::numeric;
  v_client_request_id := nullif(
    p_payload->>'client_request_id', '')::uuid;
  v_measured_at := coalesce(
    nullif(p_payload->>'measured_at', '')::timestamptz, now());

  if v_client_request_id is null then
    raise exception 'client_request_id is required.'
      using errcode = '22023';
  end if;
  if v_exercise_id is null or v_joint is null then
    raise exception 'exercise_id and joint are required.'
      using errcode = '22023';
  end if;
  if v_side is null or v_side not in ('left', 'right') then
    raise exception 'side must be left or right.' using errcode = '22023';
  end if;
  if v_best_angle is null then
    raise exception 'A valid photo angle is required.'
      using errcode = '22023';
  end if;
  if v_confidence is null then
    raise exception 'A valid pose confidence value is required.'
      using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext(
    patient_uuid::text || ':' || v_client_request_id::text)::bigint);
  select measurement.id
    into saved_measurement_id
  from public.rom_measurements as measurement
  where measurement.patient_id = patient_uuid
    and measurement.client_request_id = v_client_request_id;
  if found then
    return query select saved_measurement_id;
    return;
  end if;

  insert into public.rom_measurements (
    patient_id,
    session_id,
    client_request_id,
    exercise_id,
    source,
    joint,
    side,
    best_angle_deg,
    avg_angle_deg,
    target_angle_deg,
    reps_counted,
    confidence,
    compensation_flag,
    smoothness_score,
    measured_at
  )
  values (
    patient_uuid,
    null,
    v_client_request_id,
    v_exercise_id,
    'gallery_photo',
    v_joint,
    v_side,
    v_best_angle,
    v_avg_angle,
    v_target_angle,
    null,
    v_confidence,
    false,
    null,
    v_measured_at
  )
  returning id into saved_measurement_id;

  return query select saved_measurement_id;
end;
$$;

revoke all on function public.save_camera_session(jsonb)
  from public, anon, authenticated;
grant execute on function public.save_camera_session(jsonb)
  to authenticated;
revoke all on function public.save_photo_measurement(jsonb)
  from public, anon, authenticated;
grant execute on function public.save_photo_measurement(jsonb)
  to authenticated;

do $$
begin
  if exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) and not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'rom_measurements'
  ) then
    execute 'alter publication supabase_realtime add table public.rom_measurements';
  end if;
end;
$$;

commit;

-- VERIFICATION QUERIES
select to_regclass('public.rom_measurements') as rom_measurements_table;

select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'rom_measurements'
order by ordinal_position;

select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename = 'rom_measurements'
order by indexname;

select relname as table_name, relrowsecurity as rls_enabled
from pg_class
where oid = 'public.rom_measurements'::regclass;

select policyname, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename = 'rom_measurements'
order by policyname;

select schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
  and tablename = 'rom_measurements';

select p.proname, p.prosecdef, p.proconfig,
       has_function_privilege('authenticated', p.oid, 'EXECUTE')
         as authenticated_can_execute,
       has_function_privilege('anon', p.oid, 'EXECUTE')
         as anon_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('save_camera_session', 'save_photo_measurement')
order by p.proname;

select trigger_name, event_manipulation, action_timing
from information_schema.triggers
where trigger_schema = 'public'
  and event_object_table = 'exercise_sessions'
order by trigger_name, event_manipulation;

-- Optional RLS smoke test. Replace the UUID with an existing patient's auth.users.id.
-- Run this block separately in SQL Editor; it rolls back the test row.
/*
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', 'REPLACE_WITH_PATIENT_UUID', true);
with inserted as (
  insert into public.rom_measurements (
    patient_id, exercise_id, source, joint, side, best_angle_deg, confidence
  )
  values (
    auth.uid(), 'migration_rls_smoke_test', 'gallery_photo',
    'shoulder_flexion', 'left', 1, 1
  )
  returning id
)
select measurement.id, measurement.patient_id, measurement.source
from public.rom_measurements as measurement
join inserted using (id);
rollback;
*/
