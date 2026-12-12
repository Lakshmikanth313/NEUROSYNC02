-- Run this in the Supabase SQL Editor after schema.sql.
-- Health-data consent controls storing patient entries. Analysis consent is
-- checked separately by the Recovery Engine and must not block data entry.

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
