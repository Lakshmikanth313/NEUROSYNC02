-- NeuroSync server-side Recovery Engine (FIXED)
-- Paste this file into the Supabase SQL Editor AFTER supabase/schema.sql.
-- Safe to re-run (uses create or replace / if not exists).

alter table public.alerts
  add column if not exists source_key text;

create unique index if not exists alerts_source_key_unique
  on public.alerts(source_key)
  where source_key is not null;

-- ---------------------------------------------------------------
-- Proportional recovery %
-- ((current - baseline) / (max - baseline)) * 100
-- ---------------------------------------------------------------
create or replace function public.proportional_recovery(
  baseline numeric,
  current_value numeric,
  max_value numeric
)
returns jsonb
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  raw_value numeric;
begin
  if baseline is null or current_value is null or max_value is null
     or max_value = baseline then
    return jsonb_build_object(
      'available', false,
      'raw_value', null,
      'display_value', null
    );
  end if;

  raw_value := ((current_value - baseline) / (max_value - baseline)) * 100;
  return jsonb_build_object(
    'available', true,
    'raw_value', raw_value,
    'display_value', greatest(0, least(100, raw_value))
  );
end;
$$;

-- ---------------------------------------------------------------
-- 7-day daily functional / symptom stability score
-- FIX: removed stray "end if" (now "end;" for case and function)
-- FIX: filters on log_date instead of created_at
-- ---------------------------------------------------------------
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
      else (count(*) filter (where medication_taken = true)::numeric / count(*)::numeric) * 100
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
    'medication_adherence', medication_score
  );

  return jsonb_build_object(
    'available', final_score is not null,
    'score', final_score,
    'components', components
  );
end;
$$;

-- ---------------------------------------------------------------
-- Rehab adherence (sessions completed vs prescribed, last 7 days)
-- ---------------------------------------------------------------
create or replace function public.rehab_adherence_score(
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
  completed_count integer;
  prescribed_count numeric;
  raw_value numeric;
  final_score numeric;
begin
  select count(*)
  into completed_count
  from public.exercise_sessions
  where patient_id = patient_uuid
    and completed_at >= now_value - interval '7 days';

  select coalesce(sum(prescribed_sessions_per_week), 0)
  into prescribed_count
  from public.rehab_plans
  where patient_id = patient_uuid
    and prescribed_sessions_per_week is not null
    and prescribed_sessions_per_week > 0;

  if prescribed_count <= 0 then
    return jsonb_build_object(
      'available', false,
      'score', null,
      'raw_value', null,
      'sessions_completed', completed_count,
      'prescribed_sessions', prescribed_count
    );
  end if;

  raw_value := (completed_count::numeric / prescribed_count) * 100;
  final_score := greatest(0, least(100, raw_value));

  return jsonb_build_object(
    'available', true,
    'score', final_score,
    'raw_value', raw_value,
    'sessions_completed', completed_count,
    'prescribed_sessions', prescribed_count
  );
end;
$$;

-- ---------------------------------------------------------------
-- Alert helper
-- FIX: ON CONFLICT must repeat the partial-index condition
-- ---------------------------------------------------------------
create or replace function public.create_alert(
  patient_uuid uuid,
  alert_type text,
  alert_severity text,
  alert_message text,
  alert_source_key text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.alerts (
    patient_id,
    type,
    severity,
    message,
    acknowledged,
    created_at,
    source_key
  )
  values (
    patient_uuid,
    alert_type,
    alert_severity,
    alert_message,
    false,
    now(),
    alert_source_key
  )
  on conflict (source_key) where source_key is not null do nothing;
end;
$$;

-- ---------------------------------------------------------------
-- Pain / spasticity red flags
-- ---------------------------------------------------------------
create or replace function public.evaluate_daily_log_alerts(
  patient_uuid uuid,
  log_date_value date,
  pain_value integer,
  spasticity_value integer
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if pain_value >= 8 then
    perform public.create_alert(
      patient_uuid,
      'pain_red_flag',
      'high',
      format(
        'Pain was %s/10 on %s. Contact the care team if pain is new or worsening.',
        pain_value,
        log_date_value
      ),
      format('pain:%s:%s', patient_uuid, log_date_value)
    );
  end if;

  if spasticity_value >= 8 then
    perform public.create_alert(
      patient_uuid,
      'spasticity_red_flag',
      'high',
      format(
        'Spasticity/stiffness was %s/10 on %s. Follow the therapist-approved plan and report worsening symptoms.',
        spasticity_value,
        log_date_value
      ),
      format('spasticity:%s:%s', patient_uuid, log_date_value)
    );
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- Missed-session streak (3 days)
-- ---------------------------------------------------------------
create or replace function public.evaluate_missed_session_alert(
  patient_uuid uuid,
  now_value timestamptz default now()
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  active_days integer;
begin
  select count(distinct (completed_at at time zone 'UTC')::date)
  into active_days
  from public.exercise_sessions
  where patient_id = patient_uuid
    and completed_at >= now_value - interval '3 days';

  if active_days = 0 then
    perform public.create_alert(
      patient_uuid,
      'missed_session_streak',
      'medium',
      'No exercise session has been logged for 3 consecutive days.',
      format('missed:%s:%s', patient_uuid, (now_value at time zone 'UTC')::date)
    );
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- Assessment score drop >= MCID
-- ---------------------------------------------------------------
create or replace function public.evaluate_assessment_drop_alerts(
  patient_uuid uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  scale_row record;
  previous_score numeric;
  latest_score numeric;
  mcid numeric;
  drop_value numeric;
begin
  for scale_row in
    select distinct scale
    from public.clinical_assessments
    where patient_id = patient_uuid
      and server_validated = true
  loop
    mcid := case scale_row.scale
      when 'barthel' then 10
      when 'berg' then 5
      when 'fma_ue' then 5
      else null
    end;

    if mcid is null then
      continue;
    end if;

    select total_score
    into previous_score
    from public.clinical_assessments
    where patient_id = patient_uuid
      and scale = scale_row.scale
      and server_validated = true
    order by assessed_at desc
    offset 1 limit 1;

    select total_score
    into latest_score
    from public.clinical_assessments
    where patient_id = patient_uuid
      and scale = scale_row.scale
      and server_validated = true
    order by assessed_at desc
    limit 1;

    if previous_score is not null and latest_score is not null then
      drop_value := previous_score - latest_score;
      if drop_value >= mcid then
        perform public.create_alert(
          patient_uuid,
          'assessment_score_drop',
          'high',
          format(
            '%s dropped %s points (%s to %s), meeting the %s-point MCID drop threshold.',
            case scale_row.scale
              when 'barthel' then 'Barthel'
              when 'berg' then 'Berg'
              else 'FMA-UE'
            end,
            drop_value,
            previous_score,
            latest_score,
            mcid
          ),
          format(
            'assessment_drop:%s:%s:%s',
            patient_uuid,
            scale_row.scale,
            latest_score
          )
        );
      end if;
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------
-- Recovery Index drop >= 5 points
-- ---------------------------------------------------------------
create or replace function public.evaluate_recovery_drop_alert(
  patient_uuid uuid,
  previous_score numeric,
  current_score numeric,
  now_value timestamptz default now()
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  drop_value numeric;
begin
  if previous_score is null or current_score is null then
    return;
  end if;

  drop_value := previous_score - current_score;
  if drop_value >= 5 then
    perform public.create_alert(
      patient_uuid,
      'recovery_index_drop',
      'high',
      format(
        'Recovery Index dropped %s points (%s to %s), meeting the 5-point threshold.',
        round(drop_value, 1),
        round(previous_score, 1),
        round(current_score, 1)
      ),
      format('recovery_drop:%s:%s', patient_uuid, now_value)
    );
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- MAIN: recompute Recovery Index
-- Overall = 60% clinical + 25% daily stability + 15% adherence
-- (weights re-normalized when a component has no data)
-- ---------------------------------------------------------------
create or replace function public.recompute_recovery_index(
  patient_uuid uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  now_value timestamptz := now();
  previous_overall numeric;
  current_overall numeric;
  trend_value text := 'steady';
  partial_data boolean;
  motor_baseline numeric;
  motor_current numeric;
  barthel_baseline numeric;
  barthel_current numeric;
  berg_baseline numeric;
  berg_current numeric;
  first_mobility numeric;
  latest_mobility numeric;
  first_mood numeric;
  latest_mood numeric;
  motor_recovery jsonb;
  barthel_recovery jsonb;
  berg_recovery jsonb;
  mobility_recovery jsonb;
  cognitive_recovery jsonb;
  balance_raw numeric;
  balance_display numeric;
  clinical_score numeric;
  stability jsonb;
  adherence jsonb;
  stability_score numeric;
  adherence_score numeric;
  clinical_available_count integer := 0;
  clinical_total numeric := 0;
  component_count integer := 0;
  weight_total numeric := 0;
  normalized_clinical numeric := 0;
  normalized_stability numeric := 0;
  normalized_adherence numeric := 0;
  domain_scores jsonb;
  component_scores jsonb;
  normalized_weights jsonb;
  raw_values jsonb;
  rule_summary text;
  suggestions jsonb := '[]'::jsonb;
  latest_log_date date;
  latest_pain integer;
  latest_fatigue integer;
  latest_spasticity integer;
  focus_domain text;
  focus_score numeric;
  candidate_score numeric;
begin
  -- Skip if the user no longer exists (e.g. during account deletion)
  if not exists (select 1 from auth.users where id = patient_uuid) then
    return;
  end if;

  if not public.health_processing_enabled(patient_uuid)
     or not public.analysis_enabled(patient_uuid) then
    return;
  end if;

  select overall_recovery_index
  into previous_overall
  from public.recovery_index
  where patient_id = patient_uuid;

  select
    (select total_score
     from public.clinical_assessments
     where patient_id = patient_uuid
       and scale = 'fma_ue'
       and type = 'baseline'
       and server_validated = true
     order by assessed_at asc limit 1),
    (select total_score
     from public.clinical_assessments
     where patient_id = patient_uuid
       and scale = 'fma_ue'
       and server_validated = true
     order by assessed_at desc limit 1)
  into motor_baseline, motor_current;

  select
    (select total_score
     from public.clinical_assessments
     where patient_id = patient_uuid
       and scale = 'barthel'
       and type = 'baseline'
       and server_validated = true
     order by assessed_at asc limit 1),
    (select total_score
     from public.clinical_assessments
     where patient_id = patient_uuid
       and scale = 'barthel'
       and server_validated = true
     order by assessed_at desc limit 1)
  into barthel_baseline, barthel_current;

  select
    (select total_score
     from public.clinical_assessments
     where patient_id = patient_uuid
       and scale = 'berg'
       and type = 'baseline'
       and server_validated = true
     order by assessed_at asc limit 1),
    (select total_score
     from public.clinical_assessments
     where patient_id = patient_uuid
       and scale = 'berg'
       and server_validated = true
     order by assessed_at desc limit 1)
  into berg_baseline, berg_current;

  select mobility, mood_focus
  into first_mobility, first_mood
  from public.daily_logs
  where patient_id = patient_uuid
  order by log_date asc
  limit 1;

  select mobility, mood_focus
  into latest_mobility, latest_mood
  from public.daily_logs
  where patient_id = patient_uuid
  order by log_date desc
  limit 1;

  motor_recovery := public.proportional_recovery(
    motor_baseline, motor_current, 66);
  barthel_recovery := public.proportional_recovery(
    barthel_baseline, barthel_current, 100);
  berg_recovery := public.proportional_recovery(
    berg_baseline, berg_current, 56);
  mobility_recovery := public.proportional_recovery(
    first_mobility, latest_mobility, 10);
  cognitive_recovery := public.proportional_recovery(
    first_mood, latest_mood, 10);

  if (motor_recovery->>'available')::boolean then
    clinical_available_count := clinical_available_count + 1;
    clinical_total := clinical_total +
      (motor_recovery->>'display_value')::numeric;
  end if;

  if (barthel_recovery->>'available')::boolean then
    clinical_available_count := clinical_available_count + 1;
    clinical_total := clinical_total +
      (barthel_recovery->>'display_value')::numeric;
  end if;

  if (berg_recovery->>'available')::boolean then
    balance_raw := (berg_recovery->>'raw_value')::numeric;
  end if;
  if (mobility_recovery->>'available')::boolean then
    if balance_raw is null then
      balance_raw := (mobility_recovery->>'raw_value')::numeric;
    else
      balance_raw := (balance_raw +
        (mobility_recovery->>'raw_value')::numeric) / 2;
    end if;
  end if;
  balance_display := case
    when balance_raw is null then null
    else greatest(0, least(100, balance_raw))
  end;

  if balance_display is not null then
    clinical_available_count := clinical_available_count + 1;
    clinical_total := clinical_total + balance_display;
  end if;

  if (cognitive_recovery->>'available')::boolean then
    clinical_available_count := clinical_available_count + 1;
    clinical_total := clinical_total +
      (cognitive_recovery->>'display_value')::numeric;
  end if;

  clinical_score := case
    when clinical_available_count = 0 then null
    else clinical_total / clinical_available_count
  end;

  stability := public.daily_stability_score(patient_uuid, now_value);
  adherence := public.rehab_adherence_score(patient_uuid, now_value);
  stability_score := (stability->>'score')::numeric;
  adherence_score := (adherence->>'score')::numeric;

  if clinical_score is not null then
    component_count := component_count + 1;
    weight_total := weight_total + 60;
  end if;
  if stability_score is not null then
    component_count := component_count + 1;
    weight_total := weight_total + 25;
  end if;
  if adherence_score is not null then
    component_count := component_count + 1;
    weight_total := weight_total + 15;
  end if;

  partial_data := component_count < 3;

  if clinical_score is not null then
    normalized_clinical := (60::numeric / weight_total) * 100;
  end if;
  if stability_score is not null then
    normalized_stability := (25::numeric / weight_total) * 100;
  end if;
  if adherence_score is not null then
    normalized_adherence := (15::numeric / weight_total) * 100;
  end if;

  if weight_total > 0 then
    current_overall := (
      coalesce(clinical_score, 0) * case
        when clinical_score is null then 0 else 60 end
      + coalesce(stability_score, 0) * case
        when stability_score is null then 0 else 25 end
      + coalesce(adherence_score, 0) * case
        when adherence_score is null then 0 else 15 end
    ) / weight_total;
  else
    current_overall := null;
  end if;

  if previous_overall is not null and current_overall is not null then
    if current_overall - previous_overall >= 2 then
      trend_value := 'improving';
    elsif current_overall - previous_overall <= -2 then
      trend_value := 'declining';
    else
      trend_value := 'steady';
    end if;
  end if;

  domain_scores := jsonb_build_object(
    'motor', jsonb_build_object(
      'available', (motor_recovery->>'available')::boolean,
      'raw_value', (motor_recovery->>'raw_value')::numeric,
      'display_value', (motor_recovery->>'display_value')::numeric,
      'baseline', motor_baseline,
      'current', motor_current,
      'max', 66
    ),
    'balance_mobility', jsonb_build_object(
      'available', balance_display is not null,
      'raw_value', balance_raw,
      'display_value', balance_display,
      'berg', berg_recovery,
      'daily_mobility', mobility_recovery
    ),
    'daily_living', jsonb_build_object(
      'available', (barthel_recovery->>'available')::boolean,
      'raw_value', (barthel_recovery->>'raw_value')::numeric,
      'display_value', (barthel_recovery->>'display_value')::numeric,
      'baseline', barthel_baseline,
      'current', barthel_current,
      'max', 100
    ),
    'cognitive_focus', jsonb_build_object(
      'available', (cognitive_recovery->>'available')::boolean,
      'raw_value', (cognitive_recovery->>'raw_value')::numeric,
      'display_value', (cognitive_recovery->>'display_value')::numeric,
      'baseline', first_mood,
      'current', latest_mood,
      'max', 10
    )
  );

  component_scores := jsonb_build_object(
    'clinical_assessments', clinical_score,
    'daily_stability', stability_score,
    'rehab_adherence', adherence_score
  );
  normalized_weights := jsonb_build_object(
    'clinical_assessments', normalized_clinical,
    'daily_stability', normalized_stability,
    'rehab_adherence', normalized_adherence
  );
  raw_values := jsonb_build_object(
    'motor', (motor_recovery->>'raw_value')::numeric,
    'balance_mobility', balance_raw,
    'daily_living', (barthel_recovery->>'raw_value')::numeric,
    'cognitive_focus', (cognitive_recovery->>'raw_value')::numeric
  );

  rule_summary := case
    when component_count = 0 then 'Not enough data yet'
    else concat_ws(
      ' ',
      case when partial_data then 'Based on partial data.' end,
      case when clinical_score is not null
        then format('Clinical assessment recovery: %s%%.', round(clinical_score))
      end,
      case when stability_score is not null
        then format('7-day functional/symptom stability: %s%%.', round(stability_score))
      end,
      case when adherence_score is not null
        then format('Rehab adherence: %s%%.', round(adherence_score))
      end
    )
  end;

  focus_domain := null;
  focus_score := null;

  if motor_current is not null then
    focus_domain := 'upper-limb motor';
    focus_score := motor_current::numeric / 66 * 100;
  end if;
  if barthel_current is not null then
    candidate_score := barthel_current::numeric;
    if focus_score is null or candidate_score < focus_score then
      focus_domain := 'daily living';
      focus_score := candidate_score;
    end if;
  end if;
  if berg_current is not null then
    candidate_score := berg_current::numeric / 56 * 100;
    if focus_score is null or candidate_score < focus_score then
      focus_domain := 'balance';
      focus_score := candidate_score;
    end if;
  end if;
  if latest_mobility is not null then
    candidate_score := latest_mobility * 10;
    if focus_score is null or candidate_score < focus_score then
      focus_domain := 'daily mobility';
      focus_score := candidate_score;
    end if;
  end if;
  if latest_mood is not null then
    candidate_score := latest_mood * 10;
    if focus_score is null or candidate_score < focus_score then
      focus_domain := 'mood and focus';
      focus_score := candidate_score;
    end if;
  end if;

  select pain, fatigue, spasticity
  into latest_pain, latest_fatigue, latest_spasticity
  from public.daily_logs
  where patient_id = patient_uuid
  order by log_date desc
  limit 1;

  if latest_pain >= 8 or latest_spasticity >= 8 then
    suggestions := jsonb_build_array(
      'Today: use shorter activity blocks and rest. Stop if pain or stiffness worsens, and contact your clinician if symptoms are severe or unusual.'
    );
  elsif latest_fatigue >= 8 then
    suggestions := jsonb_build_array(
      'Today: plan shorter therapy blocks with rest between them. Do not push through marked fatigue; record how you feel.'
    );
  elsif adherence_score is not null and adherence_score < 80 then
    suggestions := jsonb_build_array(
      'Today: choose one session already prescribed by your clinician, complete it at the planned pace, and record it.'
    );
  elsif focus_score is not null and focus_score < 75 then
    suggestions := jsonb_build_array(
      format('Focus area today: %s (%s/100 on the latest recorded score).',
        focus_domain, round(focus_score)),
      case focus_domain
        when 'upper-limb motor' then
          'Practice only the upper-limb movements in your prescribed plan, with comfortable supported repetitions.'
        when 'daily living' then
          'Practice one self-care task from your care plan using the recommended aids; ask for help with transfers if needed.'
        when 'balance' then
          'Practice only therapist-prescribed balance tasks with stable support and supervision; avoid unsupported standing.'
        when 'daily mobility' then
          'Follow your prescribed mobility plan with the recommended support, and record what felt difficult.'
        else
          'Try a short, familiar focus activity with breaks, and record any concentration or mood changes.'
      end
    );
  else
    suggestions := jsonb_build_array(
      'Today: continue the routine prescribed by your clinician, take breaks as needed, and log your daily symptoms and activity.'
    );
  end if;

  insert into public.recovery_index (
    patient_id,
    overall_recovery_index,
    domain_scores,
    component_scores,
    normalized_weights,
    raw_values,
    partial_data,
    trend,
    rule_summary,
    suggestions,
    last_updated,
    updated_at
  )
  values (
    patient_uuid,
    current_overall,
    domain_scores,
    component_scores,
    normalized_weights,
    raw_values,
    partial_data,
    trend_value,
    rule_summary,
    suggestions,
    now_value,
    now_value
  )
  on conflict (patient_id) do update
  set
    overall_recovery_index = excluded.overall_recovery_index,
    domain_scores = excluded.domain_scores,
    component_scores = excluded.component_scores,
    normalized_weights = excluded.normalized_weights,
    raw_values = excluded.raw_values,
    partial_data = excluded.partial_data,
    trend = excluded.trend,
    rule_summary = excluded.rule_summary,
    suggestions = excluded.suggestions,
    last_updated = excluded.last_updated,
    updated_at = excluded.updated_at;

  insert into public.recovery_index_history (
    patient_id,
    overall_recovery_index,
    domain_scores,
    component_scores,
    normalized_weights,
    raw_values,
    partial_data,
    created_at
  )
  values (
    patient_uuid,
    current_overall,
    domain_scores,
    component_scores,
    normalized_weights,
    raw_values,
    partial_data,
    now_value
  );

  perform public.evaluate_recovery_drop_alert(
    patient_uuid,
    previous_overall,
    current_overall,
    now_value
  );

  perform public.evaluate_assessment_drop_alerts(patient_uuid);
  perform public.evaluate_missed_session_alert(patient_uuid, now_value);

  select pain, spasticity, log_date
  into latest_pain, latest_spasticity, latest_log_date
  from public.daily_logs
  where patient_id = patient_uuid
  order by log_date desc
  limit 1;

  if latest_log_date is not null then
    perform public.evaluate_daily_log_alerts(
      patient_uuid,
      latest_log_date,
      latest_pain,
      latest_spasticity
    );
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- Server-side validation of clinical assessments
-- FIX: no ambiguous "key_name" alias
-- FIX: no "?" operator; null item values rejected
-- ---------------------------------------------------------------
create or replace function public.validate_clinical_assessment(
  assessment_uuid uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  assessment record;
  expected_keys text[];
  key_name text;
  item_value integer;
  total integer := 0;
  baseline_score numeric;
  mcid numeric;
  final_type text;
begin
  select *
  into assessment
  from public.clinical_assessments
  where id = assessment_uuid;

  if not found then
    return;
  end if;

  if jsonb_typeof(assessment.item_scores) <> 'object' then
    raise exception 'item_scores must be a JSON object';
  end if;

  if assessment.scale = 'barthel' then
    expected_keys := array[
      'feeding','bathing','grooming','dressing','bowels','bladder',
      'toilet_use','transfers','mobility','stairs'
    ];
  elsif assessment.scale = 'berg' then
    expected_keys := array[
      'sit_to_stand','stand_unsupported','sit_unsupported','stand_to_sit',
      'transfers','stand_eyes_closed','feet_together','reach_forward',
      'retrieve_object','look_behind','turn_360','alternate_stool',
      'tandem_stance','single_leg'
    ];
  elsif assessment.scale = 'fma_ue' then
    expected_keys := array[
      'reflexes','flex_shoulder_elevation','flex_shoulder_retraction',
      'flex_shoulder_abduction','flex_external_rotation',
      'flex_elbow_flexion','flex_forearm_supination',
      'ext_shoulder_adduction_rotation','ext_elbow_extension',
      'ext_forearm_pronation','comb_hand_to_lumbar',
      'comb_shoulder_flexion_0_90','comb_pronation_supination_90',
      'comb_shoulder_abduction_0_90','comb_shoulder_flexion_90_180',
      'comb_pronation_supination_0','out_shoulder_abduction_90',
      'out_shoulder_flexion_90_180','out_pronation_supination_0',
      'wrist_stability_90','wrist_flex_ext_90','wrist_stability_0',
      'wrist_flex_ext_0','wrist_circumduction','hand_mass_flexion',
      'hand_mass_extension','hand_hook_grasp','hand_lateral_prehension',
      'hand_spherical_grasp','hand_cylinder_grasp','coord_tremor',
      'coord_dysmetria','coord_speed'
    ];
  else
    raise exception 'Unknown clinical assessment scale';
  end if;

  if exists (
    select 1
    from jsonb_object_keys(assessment.item_scores) as k(k_name)
    where k.k_name <> all(expected_keys)
  ) then
    raise exception 'item_scores contains unknown keys';
  end if;

  foreach key_name in array expected_keys loop
    if (assessment.item_scores -> key_name) is null then
      raise exception 'item_scores is missing %', key_name;
    end if;

    item_value := (assessment.item_scores ->> key_name)::integer;

    if item_value is null then
      raise exception 'item_scores has a null value for %', key_name;
    end if;

    if assessment.scale = 'barthel' then
      if key_name = 'feeding' and item_value not in (0,5,10) then
        raise exception 'Invalid Barthel feeding score';
      elsif key_name = 'bathing' and item_value not in (0,5) then
        raise exception 'Invalid Barthel bathing score';
      elsif key_name = 'grooming' and item_value not in (0,5) then
        raise exception 'Invalid Barthel grooming score';
      elsif key_name = 'dressing' and item_value not in (0,5,10) then
        raise exception 'Invalid Barthel dressing score';
      elsif key_name = 'bowels' and item_value not in (0,5,10) then
        raise exception 'Invalid Barthel bowels score';
      elsif key_name = 'bladder' and item_value not in (0,5,10) then
        raise exception 'Invalid Barthel bladder score';
      elsif key_name = 'toilet_use' and item_value not in (0,5,10) then
        raise exception 'Invalid Barthel toilet-use score';
      elsif key_name = 'transfers' and item_value not in (0,5,10,15) then
        raise exception 'Invalid Barthel transfers score';
      elsif key_name = 'mobility' and item_value not in (0,5,10,15) then
        raise exception 'Invalid Barthel mobility score';
      elsif key_name = 'stairs' and item_value not in (0,5,10) then
        raise exception 'Invalid Barthel stairs score';
      end if;
    elsif assessment.scale = 'berg' then
      if item_value not between 0 and 4 then
        raise exception 'Invalid Berg score';
      end if;
    elsif assessment.scale = 'fma_ue' then
      if item_value not between 0 and 2 then
        raise exception 'Invalid FMA-UE score';
      end if;
    end if;

    total := total + item_value;
  end loop;

  select total_score
  into baseline_score
  from public.clinical_assessments
  where patient_id = assessment.patient_id
    and scale = assessment.scale
    and type = 'baseline'
    and server_validated = true
    and id <> assessment.id
  order by assessed_at asc
  limit 1;

  if baseline_score is null then
    final_type := 'baseline';
  else
    final_type := 'follow_up';
  end if;

  mcid := case assessment.scale
    when 'barthel' then 10
    when 'berg' then 5
    when 'fma_ue' then 5
  end;

  update public.clinical_assessments
  set
    total_score = total,
    type = final_type,
    server_validated = true,
    validation_error = null,
    server_validated_at = now(),
    mcid_reached = (final_type = 'follow_up'
      and total - baseline_score >= mcid),
    mcid_reached_at = case
      when final_type = 'follow_up'
        and total - baseline_score >= mcid
      then assessment.assessed_at
      else null
    end
  where id = assessment_uuid;
end;
$$;

-- ---------------------------------------------------------------
-- Trigger functions
-- ---------------------------------------------------------------
create or replace function public.handle_clinical_assessment_validation()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if NEW.server_validated = false then
    perform public.validate_clinical_assessment(NEW.id);
  end if;
  return NEW;
end;
$$;

-- FIX: nested IFs so NEW.server_validated is only read for
-- clinical_assessments (other tables have no such field)
create or replace function public.recovery_engine_trigger()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  patient_uuid uuid;
begin
  if TG_OP = 'DELETE' then
    patient_uuid := OLD.patient_id;
  else
    patient_uuid := NEW.patient_id;
  end if;

  if TG_TABLE_NAME = 'clinical_assessments' then
    if TG_OP <> 'DELETE' then
      if NEW.server_validated = false then
        return NEW;
      end if;
    end if;
  end if;

  perform public.recompute_recovery_index(patient_uuid);

  if TG_OP = 'DELETE' then
    return OLD;
  end if;
  return NEW;
end;
$$;

drop trigger if exists a_validate_clinical_assessment on public.clinical_assessments;
create trigger a_validate_clinical_assessment
after insert or update on public.clinical_assessments
for each row
execute function public.handle_clinical_assessment_validation();

drop trigger if exists z_recovery_engine_clinical_assessment on public.clinical_assessments;
create trigger z_recovery_engine_clinical_assessment
after insert or update or delete on public.clinical_assessments
for each row
execute function public.recovery_engine_trigger();

drop trigger if exists z_recovery_engine_daily_log on public.daily_logs;
create trigger z_recovery_engine_daily_log
after insert or update or delete on public.daily_logs
for each row
execute function public.recovery_engine_trigger();

drop trigger if exists z_recovery_engine_exercise_session on public.exercise_sessions;
create trigger z_recovery_engine_exercise_session
after insert or update or delete on public.exercise_sessions
for each row
execute function public.recovery_engine_trigger();

create or replace function public.recovery_engine_consent_trigger()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.analysis
     and new.health_data
     and (old.analysis is distinct from new.analysis
       or old.health_data is distinct from new.health_data) then
    perform public.recompute_recovery_index(new.user_id);
  end if;
  return new;
end;
$$;

drop trigger if exists z_recovery_engine_consents on public.consents;
create trigger z_recovery_engine_consents
after update of analysis, health_data on public.consents
for each row
execute function public.recovery_engine_consent_trigger();

-- Backfill opted-in patients who already have assessment or daily-log data
-- but do not yet have a current Recovery Index. This is safe to re-run.
do $$
declare
  patient_record record;
begin
  for patient_record in
    select users.id
    from auth.users as users
    join public.consents as consent on consent.user_id = users.id
    where consent.health_data = true
      and consent.analysis = true
      and not exists (
        select 1
        from public.recovery_index as current_index
        where current_index.patient_id = users.id
      )
  loop
    perform public.recompute_recovery_index(patient_record.id);
  end loop;
end;
$$;

-- ---------------------------------------------------------------
-- LOCK DOWN: these helpers must never be callable from the app
-- (otherwise any user could create fake alerts through the API)
-- ---------------------------------------------------------------
revoke execute on function public.recompute_recovery_index(uuid) from public, anon, authenticated;
revoke execute on function public.validate_clinical_assessment(uuid) from public, anon, authenticated;
revoke execute on function public.create_alert(uuid, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.evaluate_daily_log_alerts(uuid, date, integer, integer) from public, anon, authenticated;
revoke execute on function public.evaluate_missed_session_alert(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.evaluate_assessment_drop_alerts(uuid) from public, anon, authenticated;
revoke execute on function public.evaluate_recovery_drop_alert(uuid, numeric, numeric, timestamptz) from public, anon, authenticated;
revoke execute on function public.daily_stability_score(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.rehab_adherence_score(uuid, timestamptz) from public, anon, authenticated;

grant execute on function public.recompute_recovery_index(uuid) to service_role;
grant execute on function public.validate_clinical_assessment(uuid) to service_role;