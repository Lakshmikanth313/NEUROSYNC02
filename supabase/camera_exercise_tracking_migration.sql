-- NeuroSync camera exercise metrics and Recovery Engine blend.
-- Prerequisites: supabase/schema.sql and the installed fixed Recovery Engine.
-- Safe to run repeatedly. Existing exercise/recovery triggers and RLS are retained.

begin;

do $$
begin
  if to_regprocedure('public.daily_stability_score(uuid,timestamptz)') is null then
    raise exception 'Missing public.daily_stability_score(uuid,timestamptz). Install the fixed Recovery Engine first.';
  end if;
  if to_regprocedure('public.recompute_recovery_index(uuid)') is null then
    raise exception 'Missing public.recompute_recovery_index(uuid). Install the fixed Recovery Engine first.';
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
      check (rom_per_rep is null or jsonb_typeof(rom_per_rep) = 'array') not valid;
  end if;
end;
$$;

create index if not exists exercise_sessions_camera_quality_patient_exercise_idx
  on public.exercise_sessions (patient_id, exercise_id, completed_at desc)
  where tracked_by_camera = true;

-- A session's ROM score is compared with the first camera-tracked ROM for the
-- same exercise. Equal ROM is 50; a 100% increase reaches 100; a 100% decrease
-- reaches 0. Within movement quality, ROM progress weighs 60% and smoothness
-- weighs 40%; if only one exists, its weight is renormalized to 100%.
create or replace function public.camera_movement_quality_score(
  patient_uuid uuid,
  now_value timestamptz default now()
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with first_tracked as (
    select distinct on (es.exercise_id)
      es.exercise_id,
      es.best_rom_deg as baseline_rom
    from public.exercise_sessions as es
    where es.patient_id = patient_uuid
      and es.tracked_by_camera = true
      and es.best_rom_deg is not null
      and es.best_rom_deg > 0
    order by es.exercise_id, es.completed_at asc, es.id asc
  ),
  recent_tracked as (
    select
      es.exercise_id,
      avg(es.best_rom_deg)
        filter (where es.best_rom_deg is not null) as current_rom,
      avg(es.smoothness_score)
        filter (where es.smoothness_score is not null) as current_smoothness
    from public.exercise_sessions as es
    where es.patient_id = patient_uuid
      and es.tracked_by_camera = true
      and es.completed_at >= now_value - interval '7 days'
    group by es.exercise_id
  ),
  per_exercise as (
    select
      recent.exercise_id,
      case
        when baseline_row.baseline_rom > 0 and recent.current_rom is not null then
          greatest(
            0,
            least(
              100,
              50 + 50 * (
                (recent.current_rom - baseline_row.baseline_rom)
                  / baseline_row.baseline_rom
              )
            )
          )
        else null
      end as rom_progress_score,
      recent.current_smoothness as smoothness_score
    from recent_tracked as recent
    left join first_tracked as baseline_row
      on baseline_row.exercise_id = recent.exercise_id
  ),
  scored as (
    select
      rom_progress_score,
      smoothness_score,
      case
        when rom_progress_score is not null and smoothness_score is not null
          then 0.60 * rom_progress_score + 0.40 * smoothness_score
        when rom_progress_score is not null then rom_progress_score
        else smoothness_score
      end as movement_score
    from per_exercise
  )
  select jsonb_build_object(
    'available', count(movement_score) > 0,
    'score', avg(movement_score),
    'rom_progress_score', avg(rom_progress_score),
    'smoothness_score', avg(smoothness_score),
    'exercise_count', count(movement_score)
  )
  from scored;
$$;

-- Preserve the existing daily stability formula and output keys. The six
-- existing symptom/functional measures and camera movement quality each have
-- equal weight (1/7 when all are present); averaging only non-null components
-- re-normalizes weights automatically when any source is unavailable.
create or replace function public.daily_stability_score(
  patient_uuid uuid,
  now_value timestamptz default now()
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  mobility_average numeric;
  pain_average numeric;
  fatigue_average numeric;
  spasticity_average numeric;
  sleep_average numeric;
  medication_score numeric;
  mobility_score numeric;
  pain_score numeric;
  fatigue_score numeric;
  spasticity_score numeric;
  sleep_score numeric;
  movement_quality jsonb;
  movement_score numeric;
  movement_rom_progress_score numeric;
  movement_smoothness_score numeric;
  component_count integer := 0;
  total_score numeric := 0;
  final_score numeric;
  components jsonb;
  window_start date := ((now_value at time zone 'UTC')::date - 6);
begin
  select
    avg(mobility),
    avg(pain),
    avg(fatigue),
    avg(spasticity),
    avg(sleep_hours)
  into
    mobility_average,
    pain_average,
    fatigue_average,
    spasticity_average,
    sleep_average
  from public.daily_logs
  where patient_id = patient_uuid
    and log_date >= window_start;

  select
    case
      when count(*) = 0 then null
      else (count(*) filter (where medication_taken = true)::numeric
        / count(*)::numeric) * 100
    end
  into medication_score
  from public.daily_logs
  where patient_id = patient_uuid
    and log_date >= window_start;

  if mobility_average is not null then
    mobility_score := greatest(0, least(100, (mobility_average / 10) * 100));
    component_count := component_count + 1;
    total_score := total_score + mobility_score;
  end if;

  if pain_average is not null then
    pain_score := greatest(0, least(100, ((10 - pain_average) / 9) * 100));
    component_count := component_count + 1;
    total_score := total_score + pain_score;
  end if;

  if fatigue_average is not null then
    fatigue_score := greatest(0, least(100, ((10 - fatigue_average) / 9) * 100));
    component_count := component_count + 1;
    total_score := total_score + fatigue_score;
  end if;

  if spasticity_average is not null then
    spasticity_score := greatest(
      0, least(100, ((10 - spasticity_average) / 9) * 100));
    component_count := component_count + 1;
    total_score := total_score + spasticity_score;
  end if;

  if sleep_average is not null then
    if sleep_average >= 7 and sleep_average <= 9 then
      sleep_score := 100;
    else
      sleep_score := greatest(
        0, least(100, 100 - abs(sleep_average - 8) * 12.5));
    end if;
    component_count := component_count + 1;
    total_score := total_score + sleep_score;
  end if;

  if medication_score is not null then
    component_count := component_count + 1;
    total_score := total_score + medication_score;
  end if;

  movement_quality := public.camera_movement_quality_score(
    patient_uuid, now_value);
  movement_score := (movement_quality->>'score')::numeric;
  movement_rom_progress_score :=
    (movement_quality->>'rom_progress_score')::numeric;
  movement_smoothness_score :=
    (movement_quality->>'smoothness_score')::numeric;

  if movement_score is not null then
    component_count := component_count + 1;
    total_score := total_score + movement_score;
  end if;

  final_score := case
    when component_count = 0 then null
    else total_score / component_count
  end;

  components := jsonb_build_object(
    'mobility', mobility_score,
    'pain', pain_score,
    'fatigue', fatigue_score,
    'spasticity', spasticity_score,
    'sleep', sleep_score,
    'medication_adherence', medication_score,
    'movement_quality', movement_score,
    'rom_progress_score', movement_rom_progress_score,
    'camera_smoothness_score', movement_smoothness_score
  );

  return jsonb_build_object(
    'available', final_score is not null,
    'score', final_score,
    'components', components
  );
end;
$$;

revoke all on function public.camera_movement_quality_score(uuid, timestamptz)
  from public, anon, authenticated;
revoke execute on function public.daily_stability_score(uuid, timestamptz)
  from public, anon, authenticated;

-- Realtime is normally already enabled for exercise_sessions by schema.sql;
-- add it only if the publication membership is missing.
do $$
begin
  if exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) and not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'exercise_sessions'
  ) then
    execute 'alter publication supabase_realtime add table public.exercise_sessions';
  end if;
end;
$$;

commit;

-- VERIFICATION QUERIES
select
  column_name,
  data_type,
  is_nullable,
  column_default
from information_schema.columns
where table_schema = 'public'
  and table_name = 'exercise_sessions'
  and column_name in (
    'tracked_by_camera',
    'reps_counted',
    'best_rom_deg',
    'avg_rom_deg',
    'target_rom_deg',
    'compensation_flag',
    'smoothness_score',
    'rom_per_rep',
    'fatigue_level',
    'sets_completed',
    'stopped_early',
    'stop_reason'
  )
order by column_name;

select
  conname as constraint_name,
  pg_get_constraintdef(oid) as constraint_definition,
  convalidated as validated
from pg_constraint
where conrelid = 'public.exercise_sessions'::regclass
  and conname like 'neurosync_exercise_%'
order by conname;

select
  relname as table_name,
  relrowsecurity as rls_enabled
from pg_class
where oid = 'public.exercise_sessions'::regclass;

select
  policyname,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename = 'exercise_sessions'
order by policyname;

select
  trigger_name,
  event_manipulation,
  action_timing
from information_schema.triggers
where trigger_schema = 'public'
  and event_object_table = 'exercise_sessions'
order by trigger_name, event_manipulation;

select
  schemaname,
  tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
  and tablename = 'exercise_sessions';

select
  p.proname as function_name,
  p.prosecdef as security_definer,
  p.proconfig as function_settings,
  has_function_privilege('authenticated', p.oid, 'EXECUTE')
    as authenticated_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'camera_movement_quality_score',
    'daily_stability_score',
    'recompute_recovery_index'
  )
order by p.proname;

-- Verify Recovery Index remains readable under existing RLS and that the
-- installed policy still explicitly denies authenticated client writes.
select
  policyname,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename = 'recovery_index'
order by policyname;
