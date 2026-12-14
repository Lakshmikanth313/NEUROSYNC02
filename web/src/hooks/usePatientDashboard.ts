import { useCallback, useEffect, useRef, useState } from 'react';
import type { Database } from '../lib/database.types';
import { getSupabaseClient } from '../lib/supabase';

type Tables = Database['public']['Tables'];
export type DailyLog = Tables['daily_logs']['Row'];
export type ExerciseSession = Pick<
  Tables['exercise_sessions']['Row'],
  'id' | 'patient_id' | 'exercise_id' | 'reps' | 'duration_sec' | 'pain_level' | 'completed_at' | 'created_at' | 'updated_at'
>;
export type ClinicalAssessment = Tables['clinical_assessments']['Row'];
export type RecoveryIndex = Tables['recovery_index']['Row'];
export type RecoveryHistory = Tables['recovery_index_history']['Row'];
export type AlertRow = Pick<
  Tables['alerts']['Row'],
  'id' | 'patient_id' | 'type' | 'severity' | 'message' | 'acknowledged' | 'acknowledged_at' | 'created_at'
>;
export type CareTeamRow = Tables['care_team']['Row'];
export type RomMeasurement = Tables['rom_measurements']['Row'];

export interface PatientDashboardData {
  dailyLogs: DailyLog[];
  exerciseSessions: ExerciseSession[];
  assessments: ClinicalAssessment[];
  recoveryIndex: RecoveryIndex | null;
  recoveryHistory: RecoveryHistory[];
  alerts: AlertRow[];
  careTeam: CareTeamRow[];
  romMeasurements: RomMeasurement[];
  romError: string | null;
}

export type LiveStatus = 'connecting' | 'live' | 'reconnecting' | 'paused';

function queryErrorMessage(table: string, error: { code: string; message: string }): string {
  console.error(`Could not load ${table} from Supabase:`, error);
  if (error.code === '42501') {
    return `Supabase denied access to ${table}. Check that your account has access under the existing RLS policies.`;
  }
  if (error.code === '42P01' || error.code === 'PGRST205') {
    return `The ${table} table is unavailable in this Supabase project. Verify that its existing migration is installed.`;
  }
  return `Could not load ${table}. Check your connection and try again.`;
}

function unexpectedErrorMessage(error: unknown): string {
  console.error('Unexpected patient dashboard load error:', error);
  return 'The patient dashboard could not be loaded. Please try again.';
}

export function usePatientDashboard(patientId: string, healthDataEnabled: boolean) {
  const [data, setData] = useState<PatientDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [liveStatus, setLiveStatus] = useState<LiveStatus>('connecting');
  const loadedOnce = useRef(false);

  const refreshDashboard = useCallback(async () => {
    if (!patientId || !healthDataEnabled) {
      setData(null);
      setError(null);
      setIsLoading(false);
      setLiveStatus('paused');
      return;
    }

    if (!loadedOnce.current) setIsLoading(true);

    const client = getSupabaseClient();
    try {
      const [
        logsResult,
        sessionsResult,
        assessmentsResult,
        recoveryResult,
        historyResult,
        alertsResult,
        careTeamResult,
        romResult,
      ] = await Promise.all([
        client
          .from('daily_logs')
          .select('id, patient_id, log_date, sleep_hours, medication_taken, mobility, pain, fatigue, spasticity, mood_focus, assistance, created_at, updated_at')
          .eq('patient_id', patientId)
          .order('log_date', { ascending: true }),
        client
          .from('exercise_sessions')
          .select('id, patient_id, exercise_id, reps, duration_sec, pain_level, completed_at, created_at, updated_at')
          .eq('patient_id', patientId)
          .order('completed_at', { ascending: true }),
        client
          .from('clinical_assessments')
          .select('id, patient_id, scale, type, total_score, item_scores, performed_by, assessed_at, server_validated, validation_error, server_validated_at, mcid_reached, mcid_reached_at, created_at, updated_at')
          .eq('patient_id', patientId)
          .order('assessed_at', { ascending: true }),
        client
          .from('recovery_index')
          .select('patient_id, overall_recovery_index, domain_scores, component_scores, normalized_weights, raw_values, partial_data, trend, rule_summary, suggestions, last_updated, updated_at')
          .eq('patient_id', patientId)
          .maybeSingle(),
        client
          .from('recovery_index_history')
          .select('id, patient_id, overall_recovery_index, domain_scores, component_scores, normalized_weights, raw_values, partial_data, created_at')
          .eq('patient_id', patientId)
          .order('created_at', { ascending: true }),
        client
          .from('alerts')
          .select('id, patient_id, type, severity, message, acknowledged, acknowledged_at, created_at')
          .eq('patient_id', patientId)
          .order('created_at', { ascending: false })
          .limit(5),
        client
          .from('care_team')
          .select('patient_id, member_id, role, linked_at')
          .eq('patient_id', patientId)
          .order('linked_at', { ascending: true }),
        client
          .from('rom_measurements')
          .select('id, patient_id, session_id, client_request_id, exercise_id, source, joint, side, best_angle_deg, avg_angle_deg, target_angle_deg, reps_counted, confidence, compensation_flag, smoothness_score, measured_at, created_at')
          .eq('patient_id', patientId)
          .order('measured_at', { ascending: true }),
      ]);

      const requiredFailures = [
        ['daily logs', logsResult.error],
        ['exercise sessions', sessionsResult.error],
        ['clinical assessments', assessmentsResult.error],
        ['Recovery Index', recoveryResult.error],
        ['Recovery Index history', historyResult.error],
        ['alerts', alertsResult.error],
        ['care team', careTeamResult.error],
      ] as const;
      const failedQuery = requiredFailures.find(([, queryError]) => queryError);

      if (failedQuery?.[1]) {
        setError(queryErrorMessage(failedQuery[0], failedQuery[1]));
        setData(null);
        loadedOnce.current = false;
        return;
      }

      const romError = romResult.error
        ? queryErrorMessage('ROM measurements', romResult.error)
        : null;

      setData({
        dailyLogs: logsResult.data ?? [],
        exerciseSessions: sessionsResult.data ?? [],
        assessments: assessmentsResult.data ?? [],
        recoveryIndex: recoveryResult.data,
        recoveryHistory: historyResult.data ?? [],
        alerts: alertsResult.data ?? [],
        careTeam: careTeamResult.data ?? [],
        romMeasurements: romResult.data ?? [],
        romError,
      });
      setError(null);
      loadedOnce.current = true;
    } catch (loadError) {
      setError(unexpectedErrorMessage(loadError));
      setData(null);
      loadedOnce.current = false;
    } finally {
      setIsLoading(false);
    }
  }, [healthDataEnabled, patientId]);

  useEffect(() => {
    loadedOnce.current = false;
    setData(null);
    setError(null);
    void refreshDashboard();
  }, [refreshDashboard]);

  useEffect(() => {
    if (!patientId || !healthDataEnabled) {
      setLiveStatus('paused');
      return;
    }

    let active = true;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const client = getSupabaseClient();
    const channel = client.channel(`patient-dashboard:${patientId}`);
    const patientTables = [
      'daily_logs',
      'exercise_sessions',
      'clinical_assessments',
      'recovery_index',
      'alerts',
      'care_team',
      'rom_measurements',
    ] as const;

    for (const table of patientTables) {
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          filter: `patient_id=eq.${patientId}`,
        },
        () => {
          if (!active) return;
          setLiveStatus('live');
          if (refreshTimer) clearTimeout(refreshTimer);
          refreshTimer = setTimeout(() => {
            if (active) void refreshDashboard();
          }, 150);
        },
      );
    }

    setLiveStatus('connecting');
    channel.subscribe((status) => {
      if (!active) return;
      if (status === 'SUBSCRIBED') {
        setLiveStatus('live');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        setLiveStatus('reconnecting');
      }
    });

    return () => {
      active = false;
      if (refreshTimer) clearTimeout(refreshTimer);
      void client.removeChannel(channel);
    };
  }, [healthDataEnabled, patientId, refreshDashboard]);

  return { data, error, isLoading, liveStatus, reload: refreshDashboard };
}
