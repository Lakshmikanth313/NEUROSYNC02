import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import type { RealtimeConnectionStatus } from './usePatientRealtime';

export function useClinicianRealtime(
  memberId: string | null | undefined,
  linkedPatientIds: string[],
  selectedPatientId: string | null | undefined,
): RealtimeConnectionStatus {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<RealtimeConnectionStatus>(
    memberId && supabase ? 'reconnecting' : 'idle',
  );

  const patientIdsKey = linkedPatientIds.slice().sort().join(',');

  useEffect(() => {
    if (!memberId || !supabase) {
      setStatus('idle');
      return;
    }

    const client = supabase;
    setStatus('reconnecting');

    const channel = client.channel(`clinician-portal-${memberId}`);

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'care_team', filter: `member_id=eq.${memberId}` },
      () => {
        void queryClient.invalidateQueries({ queryKey: ['care-portal', memberId] });
      },
    );

    const ids = patientIdsKey ? patientIdsKey.split(',') : [];
    for (const pid of ids) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'alerts', filter: `patient_id=eq.${pid}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['care-portal', memberId, 'alerts'] });
          void queryClient.invalidateQueries({ queryKey: ['patient', pid, 'alerts'] });
        },
      );
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'recovery_index', filter: `patient_id=eq.${pid}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['care-portal', memberId, 'patients'] });
          void queryClient.invalidateQueries({ queryKey: ['patient', pid, 'recovery_index'] });
        },
      );
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'consents', filter: `user_id=eq.${pid}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['care-portal', memberId] });
          void queryClient.invalidateQueries({ queryKey: ['patient', pid] });
        },
      );
    }

    if (selectedPatientId) {
      const invalidateSelected = (table: string) => {
        void queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId, table] });
        if (
          table === 'daily_logs' ||
          table === 'exercise_sessions' ||
          table === 'clinical_assessments'
        ) {
          void queryClient.invalidateQueries({
            queryKey: ['patient', selectedPatientId, 'recovery_index'],
          });
          void queryClient.invalidateQueries({
            queryKey: ['patient', selectedPatientId, 'recovery_index_history'],
          });
        }
      };

      channel
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'daily_logs',
            filter: `patient_id=eq.${selectedPatientId}`,
          },
          () => invalidateSelected('daily_logs'),
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'exercise_sessions',
            filter: `patient_id=eq.${selectedPatientId}`,
          },
          () => invalidateSelected('exercise_sessions'),
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'clinical_assessments',
            filter: `patient_id=eq.${selectedPatientId}`,
          },
          () => invalidateSelected('clinical_assessments'),
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'rom_measurements',
            filter: `patient_id=eq.${selectedPatientId}`,
          },
          () => invalidateSelected('rom_measurements'),
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'rehab_plans',
            filter: `patient_id=eq.${selectedPatientId}`,
          },
          () => invalidateSelected('rehab_plans'),
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'therapist_notes',
            filter: `patient_id=eq.${selectedPatientId}`,
          },
          () => {
            void queryClient.invalidateQueries({
              queryKey: ['care-portal', memberId, 'notes', selectedPatientId],
            });
          },
        );
    }

    channel.subscribe((channelStatus) => {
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
  }, [memberId, patientIdsKey, selectedPatientId, queryClient]);

  return status;
}
