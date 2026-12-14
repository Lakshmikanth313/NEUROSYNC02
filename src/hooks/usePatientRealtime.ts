import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

export type RealtimeConnectionStatus = 'live' | 'reconnecting' | 'idle';

export function usePatientRealtime(patientId: string | null | undefined): RealtimeConnectionStatus {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<RealtimeConnectionStatus>(
    patientId && supabase ? 'reconnecting' : 'idle',
  );

  useEffect(() => {
    if (!patientId || !supabase) {
      setStatus('idle');
      return;
    }

    const client = supabase;
    setStatus('reconnecting');

    const invalidatePatientQueries = (table: string) => {
      void queryClient.invalidateQueries({ queryKey: ['patient', patientId, table] });
      if (
        table === 'daily_logs' ||
        table === 'exercise_sessions' ||
        table === 'clinical_assessments' ||
        table === 'recovery_index_history' ||
        table === 'consents'
      ) {
        void queryClient.invalidateQueries({ queryKey: ['patient', patientId, 'recovery_index'] });
        void queryClient.invalidateQueries({
          queryKey: ['patient', patientId, 'recovery_index_history'],
        });
      }
    };

    const channel = client
      .channel(`patient-live-${patientId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'daily_logs', filter: `patient_id=eq.${patientId}` },
        () => invalidatePatientQueries('daily_logs'),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'exercise_sessions',
          filter: `patient_id=eq.${patientId}`,
        },
        () => invalidatePatientQueries('exercise_sessions'),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'clinical_assessments',
          filter: `patient_id=eq.${patientId}`,
        },
        () => invalidatePatientQueries('clinical_assessments'),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'recovery_index_history',
          filter: `patient_id=eq.${patientId}`,
        },
        () => invalidatePatientQueries('recovery_index_history'),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'recovery_index',
          filter: `patient_id=eq.${patientId}`,
        },
        () => invalidatePatientQueries('recovery_index'),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'alerts', filter: `patient_id=eq.${patientId}` },
        () => invalidatePatientQueries('alerts'),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'care_team', filter: `patient_id=eq.${patientId}` },
        () => invalidatePatientQueries('care_team'),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'rom_measurements',
          filter: `patient_id=eq.${patientId}`,
        },
        () => invalidatePatientQueries('rom_measurements'),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'consents', filter: `user_id=eq.${patientId}` },
        () => invalidatePatientQueries('consents'),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rehab_plans', filter: `patient_id=eq.${patientId}` },
        () => invalidatePatientQueries('rehab_plans'),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'rehab_plan_completions',
          filter: `patient_id=eq.${patientId}`,
        },
        () => invalidatePatientQueries('rehab_plan_completions'),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'doctor_reports',
          filter: `patient_id=eq.${patientId}`,
        },
        () => invalidatePatientQueries('doctor_reports'),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'invite_codes',
          filter: `patient_id=eq.${patientId}`,
        },
        () => invalidatePatientQueries('invite_codes'),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'patient_profiles',
          filter: `user_id=eq.${patientId}`,
        },
        () => invalidatePatientQueries('patient_profiles'),
      )
      .subscribe((channelStatus) => {
        if (channelStatus === 'SUBSCRIBED') {
          setStatus('live');
        } else if (
          channelStatus === 'CHANNEL_ERROR' ||
          channelStatus === 'TIMED_OUT' ||
          channelStatus === 'CLOSED'
        ) {
          setStatus('reconnecting');
        }
      });

    return () => {
      void client.removeChannel(channel);
    };
  }, [patientId, queryClient]);

  return status;
}
