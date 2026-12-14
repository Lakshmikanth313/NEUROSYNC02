-- Read-only NeuroSync access diagnostics. Run in Supabase SQL Editor as a project
-- administrator. This reports grants, RLS policy definitions, and RPC execution
-- privileges; it does not read or modify patient records.

with app_tables(table_name) as (
  values
    ('profiles'),
    ('patient_profiles'),
    ('consents'),
    ('daily_logs'),
    ('exercise_sessions'),
    ('clinical_assessments'),
    ('recovery_index'),
    ('recovery_index_history'),
    ('rom_measurements'),
    ('alerts'),
    ('care_team'),
    ('invite_codes'),
    ('rehab_plans'),
    ('rehab_plan_completions'),
    ('doctor_reports'),
    ('therapist_notes'),
    ('export_audit_log')
),
table_state as (
  select
    app_tables.table_name,
    pg_class.oid as table_oid,
    pg_class.relrowsecurity as rls_enabled,
    pg_class.relforcerowsecurity as rls_forced
  from app_tables
  left join pg_class
    on pg_class.oid = to_regclass(format('public.%I', app_tables.table_name))
)
select
  table_name,
  table_oid is not null as table_exists,
  coalesce(rls_enabled, false) as rls_enabled,
  coalesce(rls_forced, false) as rls_forced,
  case when table_oid is not null then has_table_privilege('anon', table_oid, 'SELECT') else false end as anon_can_select,
  case when table_oid is not null then has_table_privilege('authenticated', table_oid, 'SELECT') else false end as authenticated_can_select,
  case when table_oid is not null then has_table_privilege('authenticated', table_oid, 'INSERT') else false end as authenticated_can_insert,
  case when table_oid is not null then has_table_privilege('authenticated', table_oid, 'UPDATE') else false end as authenticated_can_update,
  case when table_oid is not null then has_table_privilege('authenticated', table_oid, 'DELETE') else false end as authenticated_can_delete
from table_state
order by table_name;

select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename in (
    'profiles', 'patient_profiles', 'consents', 'daily_logs',
    'exercise_sessions', 'clinical_assessments', 'recovery_index',
    'recovery_index_history', 'rom_measurements', 'alerts', 'care_team',
    'invite_codes', 'rehab_plans', 'rehab_plan_completions',
    'doctor_reports', 'therapist_notes', 'export_audit_log'
  )
order by tablename, policyname;

select
  p.proname as function_name,
  pg_get_function_identity_arguments(p.oid) as identity_arguments,
  p.prosecdef as security_definer,
  p.proconfig as function_settings,
  has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute
from pg_proc as p
join pg_namespace on pg_namespace.oid = p.pronamespace
where pg_namespace.nspname = 'public'
  and p.proname in (
    'can_view_patient',
    'acknowledge_alert',
    'acknowledge_all_alerts',
    'generate_invite_code',
    'revoke_invite_code',
    'redeem_invite_code',
    'validate_clinical_assessment',
    'recompute_recovery_index',
    'save_camera_session',
    'save_photo_measurement'
  )
order by function_name, identity_arguments;
