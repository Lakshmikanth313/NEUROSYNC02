-- NeuroSync feature schema migration.
-- Prerequisites: supabase/schema.sql and the fixed Recovery Engine are installed.
-- Safe to run more than once. This migration does not replace Recovery Engine functions.

begin;

-- Fail early with a useful message rather than silently omitting alert integration.
do $$
begin
  if to_regprocedure('public.create_alert(uuid,text,text,text,text)') is null then
    raise exception 'Missing public.create_alert(uuid,text,text,text,text). Install the fixed Recovery Engine first.';
  end if;
  if to_regprocedure('public.sharing_enabled(uuid)') is null then
    raise exception 'Missing public.sharing_enabled(uuid). Install supabase/schema.sql first.';
  end if;
  if to_regprocedure('public.set_updated_at()') is null then
    raise exception 'Missing public.set_updated_at(). Install supabase/schema.sql first.';
  end if;
end;
$$;

-- Exercise session additions. The existing Recovery Engine trigger continues to
-- receive the same exercise_sessions row events and still uses patient_id.
alter table public.exercise_sessions
  add column if not exists sets_completed integer not null default 0,
  add column if not exists stopped_early boolean not null default false,
  add column if not exists stop_reason text,
  add column if not exists fatigue_level integer;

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
end;
$$;

-- Preserve the existing rehab_plans columns used by the Recovery Engine.
alter table public.rehab_plans
  add column if not exists exercise_id text,
  add column if not exists duration_min integer,
  add column if not exists assigned_by uuid,
  add column if not exists prescribed_sessions_per_week_inactive integer,
  add column if not exists active boolean not null default true;

update public.rehab_plans
set duration_min = ceil(duration_sec::numeric / 60)::integer
where duration_min is null
  and duration_sec is not null;

update public.rehab_plans
set active = true
where active is null;

alter table public.rehab_plans
  alter column active set default true,
  alter column active set not null;

-- The installed Recovery Engine sums prescribed_sessions_per_week without
-- filtering active plans. Preserve the configured value separately while a
-- plan is inactive, leaving the engine's existing input column intact.
update public.rehab_plans
set prescribed_sessions_per_week_inactive = prescribed_sessions_per_week,
    prescribed_sessions_per_week = null
where active = false
  and prescribed_sessions_per_week is not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.rehab_plans'::regclass
      and conname = 'neurosync_rehab_plans_assigned_by_fkey'
  ) then
    alter table public.rehab_plans
      add constraint neurosync_rehab_plans_assigned_by_fkey
      foreign key (assigned_by) references auth.users(id)
      on delete cascade not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.rehab_plans'::regclass
      and conname = 'neurosync_rehab_plans_duration_min_check'
  ) then
    alter table public.rehab_plans
      add constraint neurosync_rehab_plans_duration_min_check
      check (duration_min is null or duration_min >= 0) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.rehab_plans'::regclass
      and conname = 'neurosync_rehab_plans_exercise_id_check'
  ) then
    alter table public.rehab_plans
      add constraint neurosync_rehab_plans_exercise_id_check
      check (exercise_id is null or char_length(btrim(exercise_id)) > 0) not valid;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.rehab_plans'::regclass
      and conname = 'neurosync_rehab_plans_inactive_prescription_check'
  ) then
    alter table public.rehab_plans
      add constraint neurosync_rehab_plans_inactive_prescription_check
      check (
        prescribed_sessions_per_week_inactive is null
        or prescribed_sessions_per_week_inactive > 0
      ) not valid;
  end if;
end;
$$;

create unique index if not exists neurosync_rehab_plans_id_patient_uidx
  on public.rehab_plans (id, patient_id);

-- Daily completion records power the patient plan checklist without altering
-- rehab_plans or the adherence function's prescribed_sessions_per_week input.
create table if not exists public.rehab_plan_completions (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  rehab_plan_id uuid not null,
  plan_date date not null,
  completed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint neurosync_plan_completion_patient_plan_fkey
    foreign key (rehab_plan_id, patient_id)
    references public.rehab_plans(id, patient_id) on delete cascade,
  constraint neurosync_plan_completion_unique
    unique (patient_id, rehab_plan_id, plan_date)
);

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('exercise', 'medication', 'checkin', 'appointment')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  time_of_day time without time zone not null,
  days_of_week smallint[] not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint neurosync_reminders_days_check
    check (
      cardinality(days_of_week) between 1 and 7
      and array_position(days_of_week, null::smallint) is null
      and 0::smallint <= all (days_of_week)
      and 6::smallint >= all (days_of_week)
    )
);

create table if not exists public.mood_screenings (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  scale text not null default 'phq9' check (scale = 'phq9'),
  item_scores jsonb not null,
  total_score integer not null default 0 check (total_score between 0 and 27),
  severity text not null default 'minimal'
    check (severity in ('minimal', 'mild', 'moderate', 'moderately_severe', 'severe')),
  created_at timestamptz not null default now()
);

create table if not exists public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references auth.users(id) on delete cascade,
  contact_name text not null check (char_length(btrim(contact_name)) between 1 and 100),
  phone_number text not null check (char_length(btrim(phone_number)) between 3 and 32),
  relationship text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists emergency_contacts_one_primary_per_patient_uidx
  on public.emergency_contacts (patient_id)
  where is_primary;

-- Indexes support per-patient views and chronological history.
create index if not exists exercise_sessions_patient_created_idx
  on public.exercise_sessions (patient_id, created_at desc);
create index if not exists rehab_plans_patient_created_idx
  on public.rehab_plans (patient_id, created_at desc);
create index if not exists rehab_plan_completions_patient_created_idx
  on public.rehab_plan_completions (patient_id, created_at desc);
create index if not exists rehab_plan_completions_plan_date_idx
  on public.rehab_plan_completions (rehab_plan_id, plan_date);
create index if not exists reminders_patient_created_idx
  on public.reminders (patient_id, created_at desc);
create index if not exists mood_screenings_patient_created_idx
  on public.mood_screenings (patient_id, created_at desc);
create index if not exists emergency_contacts_patient_created_idx
  on public.emergency_contacts (patient_id, created_at desc);

drop trigger if exists neurosync_reminders_updated_at on public.reminders;
create trigger neurosync_reminders_updated_at
before update on public.reminders
for each row execute function public.set_updated_at();

drop trigger if exists neurosync_emergency_contacts_updated_at on public.emergency_contacts;
create trigger neurosync_emergency_contacts_updated_at
before update on public.emergency_contacts
for each row execute function public.set_updated_at();

create or replace function public.neurosync_sync_rehab_plan_prescription()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.active then
    if new.prescribed_sessions_per_week is null then
      new.prescribed_sessions_per_week :=
        new.prescribed_sessions_per_week_inactive;
    end if;
    new.prescribed_sessions_per_week_inactive := null;
  else
    if new.prescribed_sessions_per_week is not null then
      new.prescribed_sessions_per_week_inactive :=
        new.prescribed_sessions_per_week;
    elsif tg_op = 'UPDATE' then
      new.prescribed_sessions_per_week_inactive := coalesce(
        new.prescribed_sessions_per_week_inactive,
        old.prescribed_sessions_per_week_inactive,
        old.prescribed_sessions_per_week
      );
    end if;
    new.prescribed_sessions_per_week := null;
  end if;
  return new;
end;
$$;

drop trigger if exists neurosync_rehab_plan_prescription on public.rehab_plans;
create trigger neurosync_rehab_plan_prescription
before insert or update on public.rehab_plans
for each row execute function public.neurosync_sync_rehab_plan_prescription();

revoke all on function public.neurosync_sync_rehab_plan_prescription()
  from public, anon, authenticated;

-- Additive, deterministic alert source keys are also used by the existing engine.
alter table public.alerts
  add column if not exists source_key text;

create unique index if not exists alerts_source_key_unique
  on public.alerts (source_key)
  where source_key is not null;

-- The trigger recalculates server-owned PHQ-9 totals and severity on every write.
create or replace function public.neurosync_compute_phq9()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  item_number integer;
  item_key text;
  item_value numeric;
  calculated_total integer := 0;
begin
  if new.scale <> 'phq9' then
    raise exception 'Unsupported mood screening scale.';
  end if;

  if jsonb_typeof(new.item_scores) is distinct from 'object'
     or jsonb_object_length(new.item_scores) <> 9 then
    raise exception 'PHQ-9 item_scores must contain exactly item1 through item9.';
  end if;

  for item_number in 1..9 loop
    item_key := 'item' || item_number::text;
    if not (new.item_scores ? item_key) then
      raise exception 'PHQ-9 response % is missing.', item_key;
    end if;
    if jsonb_typeof(new.item_scores -> item_key) is distinct from 'number' then
      raise exception 'PHQ-9 response % must be an integer from 0 to 3.', item_key;
    end if;

    item_value := (new.item_scores ->> item_key)::numeric;
    if item_value < 0 or item_value > 3 or item_value <> trunc(item_value) then
      raise exception 'PHQ-9 response % must be an integer from 0 to 3.', item_key;
    end if;
    calculated_total := calculated_total + item_value::integer;
  end loop;

  new.total_score := calculated_total;
  new.severity := case
    when calculated_total <= 4 then 'minimal'
    when calculated_total <= 9 then 'mild'
    when calculated_total <= 14 then 'moderate'
    when calculated_total <= 19 then 'moderately_severe'
    else 'severe'
  end;
  return new;
end;
$$;

drop trigger if exists neurosync_compute_phq9 on public.mood_screenings;
create trigger neurosync_compute_phq9
before insert or update on public.mood_screenings
for each row execute function public.neurosync_compute_phq9();

-- Create alerts only when the patient has enabled sharing and has a linked
-- therapist. The existing Recovery Engine owns alert storage and deduplication.
create or replace function public.neurosync_exercise_pain_alert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (
       new.pain_level >= 8
       or (new.stopped_early and new.pain_level > 0)
     )
     and public.sharing_enabled(new.patient_id)
     and exists (
       select 1
       from public.care_team
       where patient_id = new.patient_id
         and role = 'therapist'
     ) then
    perform public.create_alert(
      new.patient_id,
      'exercise_pain_red_flag',
      'high',
      format(
        case
          when new.stopped_early then
            'The patient stopped an exercise early because of pain (%s/10). Rest and contact the therapist before resuming.'
          else
            'Pain reached %s/10 during an exercise. Stop, rest, and contact the therapist before resuming.'
        end,
        new.pain_level
      ),
      'exercise_pain:' || new.id::text
    );
  end if;
  return new;
end;
$$;

drop trigger if exists a_neurosync_exercise_pain_alert on public.exercise_sessions;
create trigger a_neurosync_exercise_pain_alert
after insert or update of pain_level, stopped_early on public.exercise_sessions
for each row execute function public.neurosync_exercise_pain_alert();

create or replace function public.neurosync_phq9_alert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  self_harm_score integer;
begin
  if not public.sharing_enabled(new.patient_id)
     or not exists (
       select 1
       from public.care_team
       where patient_id = new.patient_id
         and role = 'therapist'
     ) then
    return new;
  end if;

  self_harm_score := (new.item_scores ->> 'item9')::integer;
  if self_harm_score > 0 then
    perform public.create_alert(
      new.patient_id,
      'phq9_self_harm_response',
      'high',
      'A PHQ-9 response needs prompt, supportive follow-up. Please contact the patient using the agreed care plan.',
      'phq9_self_harm:' || new.id::text
    );
  elsif new.total_score >= 10 then
    perform public.create_alert(
      new.patient_id,
      'phq9_follow_up',
      'medium',
      format(
        'A PHQ-9 screening score of %s/27 may benefit from care-team follow-up.',
        new.total_score
      ),
      'phq9_follow_up:' || new.id::text
    );
  end if;
  return new;
end;
$$;

drop trigger if exists neurosync_phq9_alert on public.mood_screenings;
create trigger neurosync_phq9_alert
after insert on public.mood_screenings
for each row execute function public.neurosync_phq9_alert();

-- Trigger functions are server-only. They are invoked by database triggers,
-- not through PostgREST RPC calls.
revoke all on function public.neurosync_compute_phq9() from public, anon, authenticated;
revoke all on function public.neurosync_exercise_pain_alert() from public, anon, authenticated;
revoke all on function public.neurosync_phq9_alert() from public, anon, authenticated;

-- RLS and explicit operation policies for the existing exercise table.
alter table public.exercise_sessions enable row level security;
drop policy if exists exercise_sessions_all_owner on public.exercise_sessions;
drop policy if exists exercise_sessions_select_owner on public.exercise_sessions;
drop policy if exists exercise_sessions_insert_owner on public.exercise_sessions;
drop policy if exists exercise_sessions_update_owner on public.exercise_sessions;
drop policy if exists exercise_sessions_delete_owner on public.exercise_sessions;

create policy exercise_sessions_select_owner
on public.exercise_sessions for select to authenticated
using (public.is_owner(patient_id) and public.health_processing_enabled(patient_id));

create policy exercise_sessions_insert_owner
on public.exercise_sessions for insert to authenticated
with check (public.is_owner(patient_id) and public.health_processing_enabled(patient_id));

create policy exercise_sessions_update_owner
on public.exercise_sessions for update to authenticated
using (public.is_owner(patient_id) and public.health_processing_enabled(patient_id))
with check (public.is_owner(patient_id) and public.health_processing_enabled(patient_id));

create policy exercise_sessions_delete_owner
on public.exercise_sessions for delete to authenticated
using (public.is_owner(patient_id) and public.health_processing_enabled(patient_id));

-- A patient and linked caregivers/therapists can read plans. Only a linked
-- therapist with current sharing consent can create, edit, or deactivate them.
alter table public.rehab_plans enable row level security;
drop policy if exists rehab_plans_all_owner on public.rehab_plans;
drop policy if exists rehab_plans_select_care_team on public.rehab_plans;
drop policy if exists neurosync_rehab_plans_select on public.rehab_plans;
drop policy if exists neurosync_rehab_plans_insert_therapist on public.rehab_plans;
drop policy if exists neurosync_rehab_plans_update_therapist on public.rehab_plans;
drop policy if exists neurosync_rehab_plans_delete_therapist on public.rehab_plans;

create policy neurosync_rehab_plans_select
on public.rehab_plans for select to authenticated
using (
  public.is_owner(patient_id)
  or public.is_linked_care_team(patient_id)
);

create policy neurosync_rehab_plans_insert_therapist
on public.rehab_plans for insert to authenticated
with check (
  public.is_linked_therapist(patient_id)
  and assigned_by = auth.uid()
);

create policy neurosync_rehab_plans_update_therapist
on public.rehab_plans for update to authenticated
using (public.is_linked_therapist(patient_id))
with check (public.is_linked_therapist(patient_id));

create policy neurosync_rehab_plans_delete_therapist
on public.rehab_plans for delete to authenticated
using (public.is_linked_therapist(patient_id));

-- Daily checklist completion records: patient write, linked care-team read.
alter table public.rehab_plan_completions enable row level security;
drop policy if exists neurosync_plan_completions_select on public.rehab_plan_completions;
drop policy if exists neurosync_plan_completions_insert on public.rehab_plan_completions;
drop policy if exists neurosync_plan_completions_update on public.rehab_plan_completions;
drop policy if exists neurosync_plan_completions_delete on public.rehab_plan_completions;

create policy neurosync_plan_completions_select
on public.rehab_plan_completions for select to authenticated
using (
  public.is_owner(patient_id)
  or public.is_linked_care_team(patient_id)
);

create policy neurosync_plan_completions_insert
on public.rehab_plan_completions for insert to authenticated
with check (
  public.is_owner(patient_id)
  and public.health_processing_enabled(patient_id)
);

create policy neurosync_plan_completions_update
on public.rehab_plan_completions for update to authenticated
using (
  public.is_owner(patient_id)
  and public.health_processing_enabled(patient_id)
)
with check (
  public.is_owner(patient_id)
  and public.health_processing_enabled(patient_id)
);

create policy neurosync_plan_completions_delete
on public.rehab_plan_completions for delete to authenticated
using (
  public.is_owner(patient_id)
  and public.health_processing_enabled(patient_id)
);

-- Reminders are owner-only. Notification consent controls device scheduling.
alter table public.reminders enable row level security;
drop policy if exists neurosync_reminders_select_owner on public.reminders;
drop policy if exists neurosync_reminders_insert_owner on public.reminders;
drop policy if exists neurosync_reminders_update_owner on public.reminders;
drop policy if exists neurosync_reminders_delete_owner on public.reminders;

create policy neurosync_reminders_select_owner
on public.reminders for select to authenticated
using (public.is_owner(patient_id));

create policy neurosync_reminders_insert_owner
on public.reminders for insert to authenticated
with check (public.is_owner(patient_id));

create policy neurosync_reminders_update_owner
on public.reminders for update to authenticated
using (public.is_owner(patient_id))
with check (public.is_owner(patient_id));

create policy neurosync_reminders_delete_owner
on public.reminders for delete to authenticated
using (public.is_owner(patient_id));

-- PHQ-9 is separate from clinical_assessments and Recovery Index data.
alter table public.mood_screenings enable row level security;
drop policy if exists neurosync_mood_screenings_select on public.mood_screenings;
drop policy if exists neurosync_mood_screenings_insert on public.mood_screenings;
drop policy if exists neurosync_mood_screenings_update_deny on public.mood_screenings;
drop policy if exists neurosync_mood_screenings_delete_owner on public.mood_screenings;

create policy neurosync_mood_screenings_select
on public.mood_screenings for select to authenticated
using (
  public.is_owner(patient_id)
  or public.is_linked_care_team(patient_id)
);

create policy neurosync_mood_screenings_insert
on public.mood_screenings for insert to authenticated
with check (
  public.is_owner(patient_id)
  and public.health_processing_enabled(patient_id)
);

create policy neurosync_mood_screenings_update_deny
on public.mood_screenings for update to authenticated
using (false)
with check (false);

create policy neurosync_mood_screenings_delete_owner
on public.mood_screenings for delete to authenticated
using (public.is_owner(patient_id));

-- Emergency contacts are private to the patient.
alter table public.emergency_contacts enable row level security;
drop policy if exists neurosync_emergency_contacts_select_owner on public.emergency_contacts;
drop policy if exists neurosync_emergency_contacts_insert_owner on public.emergency_contacts;
drop policy if exists neurosync_emergency_contacts_update_owner on public.emergency_contacts;
drop policy if exists neurosync_emergency_contacts_delete_owner on public.emergency_contacts;

create policy neurosync_emergency_contacts_select_owner
on public.emergency_contacts for select to authenticated
using (public.is_owner(patient_id));

create policy neurosync_emergency_contacts_insert_owner
on public.emergency_contacts for insert to authenticated
with check (public.is_owner(patient_id));

create policy neurosync_emergency_contacts_update_owner
on public.emergency_contacts for update to authenticated
using (public.is_owner(patient_id))
with check (public.is_owner(patient_id));

create policy neurosync_emergency_contacts_delete_owner
on public.emergency_contacts for delete to authenticated
using (public.is_owner(patient_id));

-- Remove inherited PUBLIC/anon table access; authenticated access is still
-- constrained by the RLS policies above.
revoke all on table
  public.exercise_sessions,
  public.rehab_plans,
  public.rehab_plan_completions,
  public.reminders,
  public.mood_screenings,
  public.emergency_contacts
from public, anon;

grant select, insert, update, delete on table
  public.exercise_sessions,
  public.rehab_plans,
  public.rehab_plan_completions,
  public.reminders,
  public.mood_screenings,
  public.emergency_contacts
to authenticated;

-- Demo assets are public read-only media. Upload/manage files through the
-- Supabase Dashboard; no client write policy is created.
insert into storage.buckets (id, name, public)
values ('exercise-media', 'exercise-media', true)
on conflict (id) do nothing;

drop policy if exists neurosync_exercise_media_public_read on storage.objects;
create policy neurosync_exercise_media_public_read
on storage.objects for select to anon, authenticated
using (bucket_id = 'exercise-media');

-- Add publication members only when absent, avoiding duplicate-membership SQL errors.
do $$
declare
  table_name text;
begin
  if exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    foreach table_name in array array[
      'exercise_sessions',
      'rehab_plans',
      'rehab_plan_completions',
      'reminders',
      'mood_screenings',
      'alerts',
      'emergency_contacts'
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
  else
    raise notice 'Publication supabase_realtime is unavailable; Realtime membership was not changed.';
  end if;
end;
$$;

commit;

-- VERIFICATION QUERIES
-- Run after the migration. Expected: RLS=true for all six listed tables,
-- four operation policies for each patient-editable table, trigger rows present,
-- and publication rows for all seven subscribed tables.

select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = any (array[
    'exercise_sessions',
    'rehab_plans',
    'rehab_plan_completions',
    'reminders',
    'mood_screenings',
    'emergency_contacts'
  ])
order by c.relname;

select
  table_name,
  column_name,
  data_type,
  is_nullable,
  column_default
from information_schema.columns
where table_schema = 'public'
  and table_name = any (array[
    'exercise_sessions',
    'rehab_plans',
    'rehab_plan_completions',
    'reminders',
    'mood_screenings',
    'emergency_contacts'
  ])
order by table_name, ordinal_position;

select
  schemaname,
  tablename,
  policyname,
  cmd,
  roles,
  qual,
  with_check
from pg_policies
where schemaname = 'public'
  and tablename = any (array[
    'exercise_sessions',
    'rehab_plans',
    'rehab_plan_completions',
    'reminders',
    'mood_screenings',
    'emergency_contacts'
  ])
order by tablename, policyname;

select
  event_object_schema,
  event_object_table,
  trigger_name,
  action_timing,
  event_manipulation
from information_schema.triggers
where trigger_schema = 'public'
  and trigger_name in (
    'neurosync_compute_phq9',
    'a_neurosync_exercise_pain_alert',
    'neurosync_phq9_alert',
    'neurosync_reminders_updated_at',
    'neurosync_emergency_contacts_updated_at',
    'neurosync_rehab_plan_prescription'
  )
order by event_object_table, trigger_name;

select
  schemaname,
  tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and schemaname = 'public'
  and tablename = any (array[
    'exercise_sessions',
    'rehab_plans',
    'rehab_plan_completions',
    'reminders',
    'mood_screenings',
    'alerts',
    'emergency_contacts'
  ])
order by tablename;

select
  id,
  name,
  public
from storage.buckets
where id = 'exercise-media';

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
    'neurosync_compute_phq9',
    'neurosync_exercise_pain_alert',
    'neurosync_phq9_alert',
    'neurosync_sync_rehab_plan_prescription'
  )
order by p.proname;
