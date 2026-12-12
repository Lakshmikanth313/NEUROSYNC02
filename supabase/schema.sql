-- NeuroSync Supabase schema
-- Paste this entire file into the Supabase SQL Editor once.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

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

create table if not exists public.patient_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stroke_date date,
  affected_side text
    check (affected_side is null or affected_side in ('left', 'right', 'bilateral', 'unsure')),
  stroke_type text
    check (stroke_type is null or stroke_type in ('ischemic', 'hemorrhagic', 'tia', 'unsure')),
  goals text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  sleep_hours numeric(4,1) not null
    check (sleep_hours >= 0 and sleep_hours <= 24),
  medication_taken boolean not null,
  mobility integer not null check (mobility between 1 and 10),
  pain integer not null check (pain between 1 and 10),
  fatigue integer not null check (fatigue between 1 and 10),
  spasticity integer not null check (spasticity between 1 and 10),
  mood_focus integer not null check (mood_focus between 1 and 10),
  assistance text not null
    check (assistance in ('independent', 'minimal', 'full')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (patient_id, log_date)
);

create table if not exists public.exercise_sessions (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  exercise_id text not null,
  reps integer not null check (reps >= 0),
  duration_sec integer not null check (duration_sec >= 0),
  pain_level integer not null check (pain_level between 0 and 10),
  completed_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clinical_assessments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  scale text not null check (scale in ('barthel', 'berg', 'fma_ue')),
  type text not null check (type in ('baseline', 'follow_up')),
  total_score integer not null check (total_score >= 0 and total_score <= 100),
  item_scores jsonb not null default '{}'::jsonb,
  performed_by text not null check (performed_by in ('self', 'therapist')),
  assessed_at timestamptz not null,
  server_validated boolean not null default false,
  validation_error text,
  server_validated_at timestamptz,
  mcid_reached boolean not null default false,
  mcid_reached_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (scale = 'barthel' and total_score <= 100)
    or (scale = 'berg' and total_score <= 56)
    or (scale = 'fma_ue' and total_score <= 66)
  )
);

create table if not exists public.recovery_index (
  patient_id uuid primary key references auth.users(id) on delete cascade,
  overall_recovery_index numeric(5,2),
  domain_scores jsonb not null default '{}'::jsonb,
  component_scores jsonb not null default '{}'::jsonb,
  normalized_weights jsonb not null default '{}'::jsonb,
  raw_values jsonb not null default '{}'::jsonb,
  partial_data boolean not null default true,
  trend text not null default 'steady'
    check (trend in ('improving', 'steady', 'declining')),
  rule_summary text,
  suggestions jsonb not null default '[]'::jsonb,
  last_updated timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.recovery_index_history (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  overall_recovery_index numeric(5,2),
  domain_scores jsonb not null default '{}'::jsonb,
  component_scores jsonb not null default '{}'::jsonb,
  normalized_weights jsonb not null default '{}'::jsonb,
  raw_values jsonb not null default '{}'::jsonb,
  partial_data boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  severity text not null check (severity in ('low', 'medium', 'high')),
  message text not null,
  acknowledged boolean not null default false,
  acknowledged_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.care_team (
  patient_id uuid not null references auth.users(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('therapist', 'caregiver')),
  linked_at timestamptz not null default now(),
  primary key (patient_id, member_id)
);

create table if not exists public.invite_codes (
  code text primary key
    check (char_length(code) = 6 and code = upper(code)),
  patient_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  revoked boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.posture_sessions (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  segment text not null check (segment in ('arm', 'thigh', 'leg', 'back')),
  duration_sec integer not null check (duration_sec >= 0),
  avg_deviation numeric(6,2) check (avg_deviation >= 0),
  performance_label text,
  corrective_actions jsonb not null default '[]'::jsonb,
  joint_angle_stats jsonb not null default '{}'::jsonb,
  week integer check (week >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.doctor_reports (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null,
  file_type text not null
    check (file_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  doctor_name text,
  report_date date,
  extracted_values jsonb not null default '{}'::jsonb,
  verified boolean not null default false,
  extraction_status text not null default 'uploaded'
    check (extraction_status in ('uploaded', 'processing', 'review_required', 'verified', 'manual_required', 'failed')),
  extraction_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.export_audit_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  export_type text not null check (export_type in ('json', 'pdf')),
  status text not null check (status in ('started', 'completed', 'failed')),
  file_path text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  error_message text,
  exported_at timestamptz not null default now()
);

create table if not exists public.therapist_notes (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  note text not null check (char_length(note) > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.rehab_plans (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text not null,
  sets integer not null check (sets >= 0),
  reps integer not null check (reps >= 0),
  duration_sec integer not null check (duration_sec >= 0),
  notes text,
  prescribed_sessions_per_week integer check (
    prescribed_sessions_per_week is null or prescribed_sessions_per_week > 0
  ),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists daily_logs_patient_date_idx
  on public.daily_logs (patient_id, log_date desc);
create index if not exists exercise_sessions_patient_completed_idx
  on public.exercise_sessions (patient_id, completed_at desc);
create index if not exists clinical_assessments_patient_scale_date_idx
  on public.clinical_assessments (patient_id, scale, assessed_at desc);
create index if not exists recovery_index_history_patient_created_idx
  on public.recovery_index_history (patient_id, created_at desc);
create index if not exists alerts_patient_created_idx
  on public.alerts (patient_id, created_at desc);
create index if not exists care_team_member_idx
  on public.care_team (member_id, patient_id);
create index if not exists invite_codes_patient_idx
  on public.invite_codes (patient_id, expires_at);
create index if not exists posture_sessions_patient_created_idx
  on public.posture_sessions (patient_id, created_at desc);
create index if not exists doctor_reports_patient_created_idx
  on public.doctor_reports (patient_id, created_at desc);
create index if not exists export_audit_log_user_exported_idx
  on public.export_audit_log (user_id, exported_at desc);
create index if not exists therapist_notes_patient_created_idx
  on public.therapist_notes (patient_id, created_at desc);
create index if not exists rehab_plans_patient_updated_idx
  on public.rehab_plans (patient_id, updated_at desc);

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists set_consents_updated_at on public.consents;
create trigger set_consents_updated_at
before update on public.consents
for each row execute function public.set_updated_at();

drop trigger if exists set_patient_profiles_updated_at on public.patient_profiles;
create trigger set_patient_profiles_updated_at
before update on public.patient_profiles
for each row execute function public.set_updated_at();

drop trigger if exists set_daily_logs_updated_at on public.daily_logs;
create trigger set_daily_logs_updated_at
before update on public.daily_logs
for each row execute function public.set_updated_at();

drop trigger if exists set_exercise_sessions_updated_at on public.exercise_sessions;
create trigger set_exercise_sessions_updated_at
before update on public.exercise_sessions
for each row execute function public.set_updated_at();

drop trigger if exists set_clinical_assessments_updated_at on public.clinical_assessments;
create trigger set_clinical_assessments_updated_at
before update on public.clinical_assessments
for each row execute function public.set_updated_at();

drop trigger if exists set_recovery_index_updated_at on public.recovery_index;
create trigger set_recovery_index_updated_at
before update on public.recovery_index
for each row execute function public.set_updated_at();

drop trigger if exists set_posture_sessions_updated_at on public.posture_sessions;
create trigger set_posture_sessions_updated_at
before update on public.posture_sessions
for each row execute function public.set_updated_at();

drop trigger if exists set_doctor_reports_updated_at on public.doctor_reports;
create trigger set_doctor_reports_updated_at
before update on public.doctor_reports
for each row execute function public.set_updated_at();

drop trigger if exists set_rehab_plans_updated_at on public.rehab_plans;
create trigger set_rehab_plans_updated_at
before update on public.rehab_plans
for each row execute function public.set_updated_at();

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

create or replace function public.is_owner(user_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() = user_uuid;
$$;

create or replace function public.sharing_enabled(patient_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.consents
    where user_id = patient_uuid
      and sharing_with_care_team = true
  );
$$;

create or replace function public.is_linked_care_team(patient_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    sharing_enabled(patient_uuid)
    and exists (
      select 1
      from public.care_team
      where patient_id = patient_uuid
        and member_id = auth.uid()
    );
$$;

create or replace function public.is_linked_therapist(patient_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    sharing_enabled(patient_uuid)
    and exists (
      select 1
      from public.care_team
      where patient_id = patient_uuid
        and member_id = auth.uid()
        and role = 'therapist'
    );
$$;

create or replace function public.health_processing_enabled(patient_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.consents
    where user_id = patient_uuid
      and health_data = true
  );
$$;

create or replace function public.analysis_enabled(patient_uuid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.consents
    where user_id = patient_uuid
      and analysis = true
  );
$$;

create or replace function public.acknowledge_alert(alert_uuid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.alerts
  set acknowledged = true,
      acknowledged_at = now()
  where id = alert_uuid
    and patient_id = auth.uid();
end;
$$;

grant execute on function public.acknowledge_alert(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.consents enable row level security;
alter table public.patient_profiles enable row level security;
alter table public.daily_logs enable row level security;
alter table public.exercise_sessions enable row level security;
alter table public.clinical_assessments enable row level security;
alter table public.recovery_index enable row level security;
alter table public.recovery_index_history enable row level security;
alter table public.alerts enable row level security;
alter table public.care_team enable row level security;
alter table public.invite_codes enable row level security;
alter table public.posture_sessions enable row level security;
alter table public.doctor_reports enable row level security;
alter table public.export_audit_log enable row level security;
alter table public.therapist_notes enable row level security;
alter table public.rehab_plans enable row level security;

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

drop policy if exists "patient_profiles_all_owner" on public.patient_profiles;
create policy "patient_profiles_all_owner"
on public.patient_profiles for all to authenticated
using (is_owner(user_id))
with check (is_owner(user_id));

drop policy if exists "patient_profiles_select_care_team" on public.patient_profiles;
create policy "patient_profiles_select_care_team"
on public.patient_profiles for select to authenticated
using (is_linked_care_team(user_id));

drop policy if exists "daily_logs_all_owner" on public.daily_logs;
create policy "daily_logs_all_owner"
on public.daily_logs for all to authenticated
using (
  is_owner(patient_id)
  and health_processing_enabled(patient_id)
)
with check (
  is_owner(patient_id)
  and health_processing_enabled(patient_id)
);

drop policy if exists "daily_logs_select_care_team" on public.daily_logs;
create policy "daily_logs_select_care_team"
on public.daily_logs for select to authenticated
using (is_linked_care_team(patient_id));

drop policy if exists "exercise_sessions_all_owner" on public.exercise_sessions;
create policy "exercise_sessions_all_owner"
on public.exercise_sessions for all to authenticated
using (
  is_owner(patient_id)
  and health_processing_enabled(patient_id)
)
with check (
  is_owner(patient_id)
  and health_processing_enabled(patient_id)
);

drop policy if exists "exercise_sessions_select_care_team" on public.exercise_sessions;
create policy "exercise_sessions_select_care_team"
on public.exercise_sessions for select to authenticated
using (is_linked_care_team(patient_id));

drop policy if exists "clinical_assessments_all_owner" on public.clinical_assessments;
create policy "clinical_assessments_all_owner"
on public.clinical_assessments for all to authenticated
using (
  is_owner(patient_id)
  and health_processing_enabled(patient_id)
  and server_validated = false
)
with check (
  is_owner(patient_id)
  and health_processing_enabled(patient_id)
  and server_validated = false
  and mcid_reached = false
);

drop policy if exists "clinical_assessments_select_care_team" on public.clinical_assessments;
create policy "clinical_assessments_select_care_team"
on public.clinical_assessments for select to authenticated
using (is_linked_care_team(patient_id));

drop policy if exists "recovery_index_select_owner" on public.recovery_index;
create policy "recovery_index_select_owner"
on public.recovery_index for select to authenticated
using (is_owner(patient_id));

drop policy if exists "recovery_index_select_care_team" on public.recovery_index;
create policy "recovery_index_select_care_team"
on public.recovery_index for select to authenticated
using (is_linked_care_team(patient_id));

drop policy if exists "recovery_index_no_client_write" on public.recovery_index;
create policy "recovery_index_no_client_write"
on public.recovery_index for all to authenticated
using (false)
with check (false);

drop policy if exists "recovery_index_history_select_owner" on public.recovery_index_history;
create policy "recovery_index_history_select_owner"
on public.recovery_index_history for select to authenticated
using (is_owner(patient_id));

drop policy if exists "recovery_index_history_select_care_team" on public.recovery_index_history;
create policy "recovery_index_history_select_care_team"
on public.recovery_index_history for select to authenticated
using (is_linked_care_team(patient_id));

drop policy if exists "recovery_index_history_no_client_write" on public.recovery_index_history;
create policy "recovery_index_history_no_client_write"
on public.recovery_index_history for all to authenticated
using (false)
with check (false);

drop policy if exists "alerts_select_owner" on public.alerts;
create policy "alerts_select_owner"
on public.alerts for select to authenticated
using (is_owner(patient_id));

drop policy if exists "alerts_select_care_team" on public.alerts;
create policy "alerts_select_care_team"
on public.alerts for select to authenticated
using (is_linked_care_team(patient_id));

drop policy if exists "alerts_no_client_write" on public.alerts;
create policy "alerts_no_client_write"
on public.alerts for all to authenticated
using (false)
with check (false);

drop policy if exists "care_team_select_owner" on public.care_team;
create policy "care_team_select_owner"
on public.care_team for select to authenticated
using (is_owner(patient_id));

drop policy if exists "care_team_select_member" on public.care_team;
create policy "care_team_select_member"
on public.care_team for select to authenticated
using (member_id = auth.uid());

drop policy if exists "care_team_no_client_write" on public.care_team;
create policy "care_team_no_client_write"
on public.care_team for all to authenticated
using (false)
with check (false);

drop policy if exists "invite_codes_select_owner" on public.invite_codes;
create policy "invite_codes_select_owner"
on public.invite_codes for select to authenticated
using (is_owner(patient_id));

drop policy if exists "invite_codes_no_client_write" on public.invite_codes;
create policy "invite_codes_no_client_write"
on public.invite_codes for all to authenticated
using (false)
with check (false);

drop policy if exists "posture_sessions_all_owner" on public.posture_sessions;
create policy "posture_sessions_all_owner"
on public.posture_sessions for all to authenticated
using (
  is_owner(patient_id)
  and health_processing_enabled(patient_id)
)
with check (
  is_owner(patient_id)
  and health_processing_enabled(patient_id)
);

drop policy if exists "posture_sessions_select_care_team" on public.posture_sessions;
create policy "posture_sessions_select_care_team"
on public.posture_sessions for select to authenticated
using (is_linked_care_team(patient_id));

drop policy if exists "doctor_reports_all_owner" on public.doctor_reports;
create policy "doctor_reports_all_owner"
on public.doctor_reports for all to authenticated
using (is_owner(patient_id) and health_processing_enabled(patient_id))
with check (is_owner(patient_id) and health_processing_enabled(patient_id));

drop policy if exists "doctor_reports_select_care_team" on public.doctor_reports;
create policy "doctor_reports_select_care_team"
on public.doctor_reports for select to authenticated
using (is_linked_care_team(patient_id));

drop policy if exists "export_audit_log_select_owner" on public.export_audit_log;
create policy "export_audit_log_select_owner"
on public.export_audit_log for select to authenticated
using (is_owner(user_id));

drop policy if exists "export_audit_log_insert_owner" on public.export_audit_log;
create policy "export_audit_log_insert_owner"
on public.export_audit_log for insert to authenticated
with check (is_owner(user_id));

drop policy if exists "therapist_notes_select_owner" on public.therapist_notes;
create policy "therapist_notes_select_owner"
on public.therapist_notes for select to authenticated
using (is_owner(patient_id));

drop policy if exists "therapist_notes_select_care_team" on public.therapist_notes;
create policy "therapist_notes_select_care_team"
on public.therapist_notes for select to authenticated
using (is_linked_care_team(patient_id));

drop policy if exists "therapist_notes_insert_therapist" on public.therapist_notes;
create policy "therapist_notes_insert_therapist"
on public.therapist_notes for insert to authenticated
with check (
  is_linked_therapist(patient_id)
  and author_id = auth.uid()
);

drop policy if exists "rehab_plans_all_owner" on public.rehab_plans;
create policy "rehab_plans_all_owner"
on public.rehab_plans for all to authenticated
using (is_owner(patient_id))
with check (is_owner(patient_id));

drop policy if exists "rehab_plans_select_care_team" on public.rehab_plans;
create policy "rehab_plans_select_care_team"
on public.rehab_plans for select to authenticated
using (is_linked_care_team(patient_id));

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

insert into storage.buckets (id, name, public)
values ('reports', 'reports', false)
on conflict (id) do update set public = false;

insert into storage.buckets (id, name, public)
values ('exports', 'exports', false)
on conflict (id) do update set public = false;

drop policy if exists "reports_select_owner_or_care_team" on storage.objects;
create policy "reports_select_owner_or_care_team"
on storage.objects for select to authenticated
using (
  bucket_id = 'reports'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or is_linked_care_team(
      ((storage.foldername(name))[1])::uuid
    )
  )
);

drop policy if exists "reports_insert_owner" on storage.objects;
create policy "reports_insert_owner"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'reports'
  and (storage.foldername(name))[1] = auth.uid()::text
  and health_processing_enabled(auth.uid())
  and coalesce((metadata->>'size')::bigint, 0) <= 10 * 1024 * 1024
  and metadata->>'mimetype' in (
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp'
  )
);

drop policy if exists "reports_update_owner" on storage.objects;
create policy "reports_update_owner"
on storage.objects for update to authenticated
using (
  bucket_id = 'reports'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'reports'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "reports_delete_owner" on storage.objects;
create policy "reports_delete_owner"
on storage.objects for delete to authenticated
using (
  bucket_id = 'reports'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "exports_select_owner" on storage.objects;
create policy "exports_select_owner"
on storage.objects for select to authenticated
using (
  bucket_id = 'exports'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "exports_insert_owner" on storage.objects;
create policy "exports_insert_owner"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'exports'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "exports_delete_owner" on storage.objects;
create policy "exports_delete_owner"
on storage.objects for delete to authenticated
using (
  bucket_id = 'exports'
  and (storage.foldername(name))[1] = auth.uid()::text
);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'daily_logs',
    'exercise_sessions',
    'clinical_assessments',
    'recovery_index',
    'alerts',
    'posture_sessions'
  ]
  loop
    if not exists (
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
