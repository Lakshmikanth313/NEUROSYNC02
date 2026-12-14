import { useQuery } from '@tanstack/react-query';
import { formatHumanError, requireSupabase } from '../lib/supabase';
import type {
  AlertRow,
  ClinicalAssessmentRow,
  DailyLogRow,
  ExerciseSessionRow,
  PatientProfileRow,
  RecoveryIndexHistoryRow,
  RecoveryIndexRow,
  RehabPlanRow,
  RomMeasurementRow,
} from '../types/database';

export function usePatientDashboardQueries(patientId: string | null | undefined) {
  const enabled = Boolean(patientId);

  const recoveryQuery = useQuery({
    queryKey: ['patient', patientId, 'recovery_index'],
    enabled,
    queryFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('recovery_index')
        .select(
          'patient_id, overall_recovery_index, domain_scores, component_scores, normalized_weights, raw_values, partial_data, trend, rule_summary, suggestions, last_updated, updated_at',
        )
        .eq('patient_id', patientId!)
        .maybeSingle();
      if (error) throw new Error(formatHumanError(error));
      return (data as RecoveryIndexRow | null) ?? null;
    },
  });

  const historyQuery = useQuery({
    queryKey: ['patient', patientId, 'recovery_index_history'],
    enabled,
    queryFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('recovery_index_history')
        .select(
          'id, patient_id, overall_recovery_index, domain_scores, component_scores, normalized_weights, raw_values, partial_data, created_at',
        )
        .eq('patient_id', patientId!)
        .order('created_at', { ascending: true })
        .limit(60);
      if (error) throw new Error(formatHumanError(error));
      return (data ?? []) as RecoveryIndexHistoryRow[];
    },
  });

  const logsQuery = useQuery({
    queryKey: ['patient', patientId, 'daily_logs'],
    enabled,
    queryFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('daily_logs')
        .select(
          'id, patient_id, log_date, sleep_hours, medication_taken, mobility, pain, fatigue, spasticity, mood_focus, assistance, created_at, updated_at',
        )
        .eq('patient_id', patientId!)
        .order('log_date', { ascending: false })
        .limit(30);
      if (error) throw new Error(formatHumanError(error));
      return (data ?? []) as DailyLogRow[];
    },
  });

  const sessionsQuery = useQuery({
    queryKey: ['patient', patientId, 'exercise_sessions'],
    enabled,
    queryFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('exercise_sessions')
        .select(
          'id, patient_id, exercise_id, reps, duration_sec, pain_level, completed_at, created_at, updated_at, sets_completed, stopped_early, stop_reason, fatigue_level, tracked_by_camera, reps_counted, best_rom_deg, avg_rom_deg, target_rom_deg, compensation_flag, smoothness_score, rom_per_rep',
        )
        .eq('patient_id', patientId!)
        .order('completed_at', { ascending: false })
        .limit(90);
      if (error) throw new Error(formatHumanError(error));
      return (data ?? []) as ExerciseSessionRow[];
    },
  });

  const assessmentsQuery = useQuery({
    queryKey: ['patient', patientId, 'clinical_assessments'],
    enabled,
    queryFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('clinical_assessments')
        .select(
          'id, patient_id, scale, type, total_score, item_scores, performed_by, assessed_at, server_validated, validation_error, server_validated_at, mcid_reached, mcid_reached_at, created_at, updated_at',
        )
        .eq('patient_id', patientId!)
        .order('assessed_at', { ascending: true });
      if (error) throw new Error(formatHumanError(error));
      return (data ?? []) as ClinicalAssessmentRow[];
    },
  });

  const romQuery = useQuery({
    queryKey: ['patient', patientId, 'rom_measurements'],
    enabled,
    queryFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('rom_measurements')
        .select(
          'id, patient_id, session_id, client_request_id, exercise_id, source, joint, side, best_angle_deg, avg_angle_deg, target_angle_deg, reps_counted, confidence, compensation_flag, smoothness_score, measured_at, created_at',
        )
        .eq('patient_id', patientId!)
        .order('measured_at', { ascending: true })
        .limit(120);
      if (error) throw new Error(formatHumanError(error));
      return (data ?? []) as RomMeasurementRow[];
    },
  });

  const alertsQuery = useQuery({
    queryKey: ['patient', patientId, 'alerts'],
    enabled,
    queryFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('alerts')
        .select(
          'id, patient_id, type, severity, message, acknowledged, acknowledged_at, created_at, source_key, acknowledged_by',
        )
        .eq('patient_id', patientId!)
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw new Error(formatHumanError(error));
      return (data ?? []) as AlertRow[];
    },
  });

  const plansQuery = useQuery({
    queryKey: ['patient', patientId, 'rehab_plans'],
    enabled,
    queryFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('rehab_plans')
        .select(
          'id, patient_id, title, category, sets, reps, duration_sec, notes, prescribed_sessions_per_week, updated_by, created_at, updated_at, exercise_id, duration_min, assigned_by, active',
        )
        .eq('patient_id', patientId!)
        .order('created_at', { ascending: true });
      if (error) throw new Error(formatHumanError(error));
      return (data ?? []) as RehabPlanRow[];
    },
  });

  const patientProfileQuery = useQuery({
    queryKey: ['patient', patientId, 'patient_profiles'],
    enabled,
    queryFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('patient_profiles')
        .select('user_id, stroke_date, affected_side, stroke_type, goals, created_at, updated_at')
        .eq('user_id', patientId!)
        .maybeSingle();
      if (error) throw new Error(formatHumanError(error));
      return (data as PatientProfileRow | null) ?? null;
    },
  });

  return {
    recoveryQuery,
    historyQuery,
    logsQuery,
    sessionsQuery,
    assessmentsQuery,
    romQuery,
    alertsQuery,
    plansQuery,
    patientProfileQuery,
  };
}
