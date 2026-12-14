import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Award,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  Dumbbell,
  FilePlus2,
  KeyRound,
  Lock,
  MessageSquarePlus,
  Users,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { PatientDashboardContent } from '../components/PatientDashboardContent';
import { useAuth } from '../context/AuthContext';
import { DEFAULT_EXERCISES } from '../data/exerciseCatalog';
import { useClinicianRealtime } from '../hooks/useClinicianRealtime';
import { usePatientDashboardQueries } from '../hooks/usePatientData';
import { formatHumanError, requireSupabase } from '../lib/supabase';
import type {
  AlertRow,
  CareTeamRow,
  ProfileRow,
  RecoveryIndexRow,
  TherapistNoteRow,
} from '../types/database';

interface LinkedPatientSummary {
  patientId: string;
  fullName: string;
  role: string;
  linkedAt: string;
  recoveryScore: number | null;
  trend: string | null;
  lastUpdated: string | null;
  sharingEnabled: boolean;
}

type DetailTab = 'dashboard' | 'assessments' | 'notes' | 'rehab';

export const CarePortalPage: React.FC = () => {
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();

  const [inviteCode, setInviteCode] = useState('');
  const [redeemFeedback, setRedeemFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('dashboard');
  const [showAllAlerts, setShowAllAlerts] = useState(false);

  // Therapist note composer
  const [noteText, setNoteText] = useState('');

  // Therapist rehab plan composer
  const [planTitle, setPlanTitle] = useState('Guided Shoulder Reach');
  const [planExerciseId, setPlanExerciseId] = useState('ex_shoulder_reach');
  const [planCategory, setPlanCategory] = useState('motor');
  const [planSets, setPlanSets] = useState('3');
  const [planReps, setPlanReps] = useState('10');
  const [planDurationMin, setPlanDurationMin] = useState('5');
  const [planSessionsPerWeek, setPlanSessionsPerWeek] = useState('5');
  const [planNotes, setPlanNotes] = useState('');

  const isTherapist = profile?.role === 'therapist';

  const patientsQuery = useQuery({
    queryKey: ['care-portal', user?.id, 'patients'],
    enabled: Boolean(user?.id),
    queryFn: async (): Promise<LinkedPatientSummary[]> => {
      const client = requireSupabase();
      const { data: teamRows, error } = await client
        .from('care_team')
        .select('patient_id, member_id, role, linked_at')
        .eq('member_id', user!.id)
        .order('linked_at', { ascending: false });
      if (error) throw new Error(formatHumanError(error));

      const links = (teamRows ?? []) as CareTeamRow[];
      if (links.length === 0) return [];

      const patientIds = links.map((l) => l.patient_id);

      const [profilesRes, recoveryRes] = await Promise.allSettled([
        client
          .from('profiles')
          .select('id, full_name, role, created_at, updated_at')
          .in('id', patientIds),
        client
          .from('recovery_index')
          .select('patient_id, overall_recovery_index, trend, last_updated')
          .in('patient_id', patientIds),
      ]);

      const profileMap = new Map<string, ProfileRow>();
      if (profilesRes.status === 'fulfilled' && !profilesRes.value.error) {
        ((profilesRes.value.data ?? []) as ProfileRow[]).forEach((p) => profileMap.set(p.id, p));
      }

      const recoveryMap = new Map<string, Partial<RecoveryIndexRow>>();
      if (recoveryRes.status === 'fulfilled' && !recoveryRes.value.error) {
        ((recoveryRes.value.data ?? []) as Partial<RecoveryIndexRow>[]).forEach((r) => {
          if (r.patient_id) recoveryMap.set(r.patient_id, r);
        });
      }

      // Probe sharing access cleanly by checking if daily_logs / recovery_index returns cleanly per patient
      const summaries = await Promise.all(
        links.map(async (link) => {
          const rec = recoveryMap.get(link.patient_id);
          // Also check consents if visible, or detect sharing via probe
          const { error: probeError } = await client
            .from('daily_logs')
            .select('id')
            .eq('patient_id', link.patient_id)
            .limit(1);

          return {
            patientId: link.patient_id,
            fullName: profileMap.get(link.patient_id)?.full_name ?? 'Linked Patient',
            role: link.role,
            linkedAt: link.linked_at,
            recoveryScore:
              rec?.overall_recovery_index != null ? Math.round(Number(rec.overall_recovery_index)) : null,
            trend: rec?.trend ?? null,
            lastUpdated: rec?.last_updated ?? null,
            sharingEnabled: !probeError,
          };
        }),
      );

      return summaries;
    },
  });

  const linkedPatients = useMemo(() => patientsQuery.data ?? [], [patientsQuery.data]);
  const linkedPatientIds = useMemo(
    () => linkedPatients.map((p) => p.patientId),
    [linkedPatients],
  );

  useEffect(() => {
    if (linkedPatients.length === 0) {
      setSelectedPatientId(null);
      return;
    }
    if (!selectedPatientId || !linkedPatients.some((p) => p.patientId === selectedPatientId)) {
      setSelectedPatientId(linkedPatients[0].patientId);
    }
  }, [linkedPatients, selectedPatientId]);

  const realtimeStatus = useClinicianRealtime(user?.id, linkedPatientIds, selectedPatientId);

  const selectedPatient = useMemo(
    () => linkedPatients.find((p) => p.patientId === selectedPatientId) ?? null,
    [linkedPatients, selectedPatientId],
  );

  const unifiedAlertsQuery = useQuery({
    queryKey: ['care-portal', user?.id, 'alerts', linkedPatientIds.join(',')],
    enabled: linkedPatientIds.length > 0,
    queryFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('alerts')
        .select(
          'id, patient_id, type, severity, message, acknowledged, acknowledged_at, created_at, source_key, acknowledged_by',
        )
        .in('patient_id', linkedPatientIds)
        .order('created_at', { ascending: false })
        .limit(40);
      if (error) throw new Error(formatHumanError(error));
      return (data ?? []) as AlertRow[];
    },
  });

  const { assessmentsQuery, plansQuery } = usePatientDashboardQueries(
    selectedPatient?.sharingEnabled ? selectedPatientId : null,
  );

  const notesQuery = useQuery({
    queryKey: ['care-portal', user?.id, 'notes', selectedPatientId],
    enabled: Boolean(selectedPatientId && selectedPatient?.sharingEnabled),
    queryFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('therapist_notes')
        .select('id, patient_id, author_id, note, created_at')
        .eq('patient_id', selectedPatientId!)
        .order('created_at', { ascending: false });
      if (error) throw new Error(formatHumanError(error));
      const rows = (data ?? []) as TherapistNoteRow[];
      const authorIds = Array.from(new Set(rows.map((r) => r.author_id)));
      const authorMap = new Map<string, string>();
      if (authorIds.length > 0) {
        const { data: profs } = await client
          .from('profiles')
          .select('id, full_name')
          .in('id', authorIds);
        (profs ?? []).forEach((p: { id: string; full_name: string }) =>
          authorMap.set(p.id, p.full_name),
        );
      }
      return rows.map((r) => ({
        ...r,
        authorName: authorMap.get(r.author_id) ?? 'Therapist',
      }));
    },
  });

  const redeemMutation = useMutation({
    mutationFn: async () => {
      const code = inviteCode.trim().toUpperCase();
      if (!code) throw new Error('Enter the invite code shared by the patient.');
      const client = requireSupabase();
      const { error } = await client.rpc('redeem_invite_code', { code });
      if (error) throw new Error(formatHumanError(error));
    },
    onSuccess: () => {
      setInviteCode('');
      setErrorMsg(null);
      setRedeemFeedback('Patient linked to your care portal.');
      void queryClient.invalidateQueries({ queryKey: ['care-portal', user?.id] });
    },
    onError: (err) => {
      setRedeemFeedback(null);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to redeem invite code.');
    },
  });

  const ackAlertMutation = useMutation({
    mutationFn: async (alertId: string) => {
      const client = requireSupabase();
      const { error } = await client.rpc('acknowledge_alert', { alert_uuid: alertId });
      if (error) throw new Error(formatHumanError(error));
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['care-portal', user?.id, 'alerts'] });
      if (selectedPatientId) {
        void queryClient.invalidateQueries({ queryKey: ['patient', selectedPatientId, 'alerts'] });
      }
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to acknowledge alert.');
    },
  });

  const addNoteMutation = useMutation({
    mutationFn: async () => {
      if (!user || !selectedPatientId) throw new Error('Select a patient first.');
      const trimmed = noteText.trim();
      if (!trimmed) throw new Error('Enter a clinical note before saving.');
      const client = requireSupabase();
      const { error } = await client.from('therapist_notes').insert({
        patient_id: selectedPatientId,
        author_id: user.id,
        note: trimmed,
      });
      if (error) throw new Error(formatHumanError(error));
    },
    onSuccess: () => {
      setNoteText('');
      setErrorMsg(null);
      void queryClient.invalidateQueries({
        queryKey: ['care-portal', user?.id, 'notes', selectedPatientId],
      });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save therapist note.');
    },
  });

  const prescribePlanMutation = useMutation({
    mutationFn: async () => {
      if (!user || !selectedPatientId) throw new Error('Select a patient first.');
      const title = planTitle.trim();
      if (!title) throw new Error('Enter an exercise or plan title.');
      const sets = Math.max(1, Number(planSets) || 3);
      const reps = Math.max(1, Number(planReps) || 10);
      const durationMin = Math.max(1, Number(planDurationMin) || 5);
      const sessionsPerWeek = Math.max(1, Number(planSessionsPerWeek) || 3);

      const client = requireSupabase();
      const { error } = await client.from('rehab_plans').insert({
        patient_id: selectedPatientId,
        title,
        category: planCategory,
        sets,
        reps,
        duration_sec: durationMin * 60,
        duration_min: durationMin,
        prescribed_sessions_per_week: sessionsPerWeek,
        notes: planNotes.trim() || null,
        exercise_id: planExerciseId || null,
        assigned_by: user.id,
        updated_by: user.id,
        active: true,
      });
      if (error) throw new Error(formatHumanError(error));
    },
    onSuccess: () => {
      setPlanNotes('');
      setErrorMsg(null);
      void queryClient.invalidateQueries({
        queryKey: ['patient', selectedPatientId, 'rehab_plans'],
      });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to assign rehab plan.');
    },
  });

  const togglePlanActiveMutation = useMutation({
    mutationFn: async (params: { planId: string; nextActive: boolean }) => {
      if (!user) return;
      const client = requireSupabase();
      const { error } = await client
        .from('rehab_plans')
        .update({ active: params.nextActive, updated_by: user.id })
        .eq('id', params.planId);
      if (error) throw new Error(formatHumanError(error));
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['patient', selectedPatientId, 'rehab_plans'],
      });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update rehab plan.');
    },
  });

  const patientNameById = useMemo(() => {
    const map = new Map<string, string>();
    linkedPatients.forEach((p) => map.set(p.patientId, p.fullName));
    return map;
  }, [linkedPatients]);

  const allAlerts = unifiedAlertsQuery.data ?? [];
  const visibleAlerts = showAllAlerts ? allAlerts : allAlerts.filter((a) => !a.acknowledged);

  const handleExercisePreset = (exerciseId: string) => {
    setPlanExerciseId(exerciseId);
    const match = DEFAULT_EXERCISES.find((e) => e.id === exerciseId);
    if (match) {
      setPlanTitle(match.title);
      setPlanCategory(match.category);
      setPlanSets(String(match.defaultSets));
      setPlanReps(String(match.defaultReps));
      setPlanDurationMin(String(Math.max(1, Math.round(match.defaultDurationSec / 60))));
    }
  };

  return (
    <Layout realtimeStatus={realtimeStatus}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#E8EDF5]">
              {isTherapist ? 'Therapist Clinical Portal' : 'Caregiver Portal'}
            </h1>
            <p className="mt-1 text-sm text-[#B0BDCE]">
              Monitor linked patients in real time, review recovery scores, and coordinate care.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-lg border border-[#00BFA5]/40 bg-[#00BFA5]/10 px-3 py-1.5 text-xs font-semibold text-[#5DF2D6] capitalize">
            <Users className="h-4 w-4" />
            {profile?.role ?? 'Member'} · {linkedPatients.length} linked
          </span>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-[#FF5252]/40 bg-[#FF5252]/10 px-4 py-3 text-xs text-[#FF8A8A]"
          >
            {errorMsg}
          </div>
        )}

        {redeemFeedback && (
          <div className="flex items-center justify-between rounded-xl border border-[#00E676]/40 bg-[#00E676]/10 px-4 py-3 text-xs text-[#00E676]">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              {redeemFeedback}
            </span>
            <button type="button" onClick={() => setRedeemFeedback(null)} className="underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Top Grid: Redeem Code + Unified Alerts */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!redeemMutation.isPending) redeemMutation.mutate();
            }}
            className="lg:col-span-5 ns-card p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#00BFA5]" />
              <h2 className="text-base font-semibold text-[#E8EDF5]">Link a Patient via Invite Code</h2>
            </div>
            <p className="text-xs text-[#B0BDCE]">
              Enter the temporary code generated in the patient&apos;s Care &amp; Privacy screen.
            </p>
            <div className="flex flex-wrap gap-2">
              <label htmlFor="invite-code-input" className="sr-only">
                Patient invite code
              </label>
              <input
                id="invite-code-input"
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="e.g. A7K9P2"
                maxLength={16}
                className="ns-input ns-touch-target flex-1 font-mono uppercase tracking-widest"
              />
              <button
                type="submit"
                disabled={redeemMutation.isPending}
                className="ns-btn-primary ns-touch-target text-xs"
              >
                {redeemMutation.isPending ? 'Linking...' : 'Redeem Code'}
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 ns-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#00BFA5]" />
                <h2 className="text-base font-semibold text-[#E8EDF5]">
                  Unified Care Alerts ({allAlerts.filter((a) => !a.acknowledged).length} open)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAllAlerts((v) => !v)}
                className="ns-btn-secondary px-3 py-1.5 text-xs min-h-[36px]"
              >
                {showAllAlerts ? 'Open only' : 'Show all'}
              </button>
            </div>

            {unifiedAlertsQuery.isLoading ? (
              <p className="text-xs text-[#B0BDCE]">Loading alerts...</p>
            ) : visibleAlerts.length === 0 ? (
              <p className="text-xs text-[#B0BDCE]">No care alerts across linked patients.</p>
            ) : (
              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {visibleAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A354D] bg-[#111827] px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[11px] font-semibold uppercase ${
                          alert.severity === 'high' ? 'text-[#FF5252]' : 'text-[#FFAB00]'
                        }`}
                      >
                        {patientNameById.get(alert.patient_id) ?? 'Patient'} ·{' '}
                        {alert.type.replace(/_/g, ' ')}
                      </p>
                      <p className="text-xs text-[#E8EDF5]">{alert.message}</p>
                    </div>
                    {alert.acknowledged ? (
                      <span className="text-xs text-[#00E676]">Done</span>
                    ) : (
                      <button
                        type="button"
                        disabled={ackAlertMutation.isPending}
                        onClick={() => ackAlertMutation.mutate(alert.id)}
                        className="ns-btn-secondary px-2.5 py-1 text-xs min-h-[36px]"
                      >
                        Acknowledge
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Linked Patients Roster */}
        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[#B0BDCE]">
            Linked Patients
          </h2>

          {patientsQuery.isLoading ? (
            <div className="h-24 rounded-xl border border-[#2A354D] bg-[#1A2235] animate-pulse" />
          ) : linkedPatients.length === 0 ? (
            <div className="ns-card p-6 text-center space-y-2">
              <p className="text-sm font-medium text-[#E8EDF5]">No linked patients yet</p>
              <p className="text-xs text-[#B0BDCE]">
                Ask a patient to generate a care team invite code and redeem it above.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {linkedPatients.map((p) => {
                const selected = p.patientId === selectedPatientId;
                return (
                  <button
                    key={p.patientId}
                    type="button"
                    onClick={() => setSelectedPatientId(p.patientId)}
                    className={`ns-card ns-touch-target p-4 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#00BFA5] bg-[#00BFA5]/10'
                        : 'hover:border-[#00BFA5]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#E8EDF5]">{p.fullName}</p>
                        <p className="text-xs text-[#B0BDCE] capitalize">Linked as {p.role}</p>
                      </div>
                      <span className="font-mono text-lg font-bold text-[#00BFA5]">
                        {p.sharingEnabled
                          ? p.recoveryScore !== null
                            ? `${p.recoveryScore}/100`
                            : '—'
                          : 'Paused'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Patient Detail */}
        {selectedPatient && (
          <div className="space-y-4">
            {!selectedPatient.sharingEnabled ? (
              <div className="ns-card p-6 flex items-center gap-3 text-sm text-[#FFAB00]">
                <Lock className="h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Care team sharing is currently paused</p>
                  <p className="text-xs text-[#B0BDCE]">
                    {selectedPatient.fullName} disabled &ldquo;Share with Care Team&rdquo; in
                    their Consent Controls. Live records are hidden until re-enabled.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div
                  role="tablist"
                  aria-label="Patient record sections"
                  className="flex flex-wrap gap-2 rounded-xl border border-[#2A354D] bg-[#141A29] p-1.5"
                >
                  {[
                    {
                      id: 'dashboard' as DetailTab,
                      label: 'Live Dashboard',
                      icon: <Activity className="h-4 w-4" />,
                    },
                    {
                      id: 'assessments' as DetailTab,
                      label: 'Clinical Assessments',
                      icon: <ClipboardCheck className="h-4 w-4" />,
                    },
                    {
                      id: 'notes' as DetailTab,
                      label: 'Therapist Notes',
                      icon: <MessageSquarePlus className="h-4 w-4" />,
                    },
                    {
                      id: 'rehab' as DetailTab,
                      label: isTherapist ? 'Prescribe Rehab Plan' : 'Rehab Plan',
                      icon: <Dumbbell className="h-4 w-4" />,
                    },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`ns-touch-target inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer ${
                        activeTab === tab.id
                          ? 'bg-[#00BFA5] text-[#06211D]'
                          : 'text-[#B0BDCE] hover:text-[#E8EDF5]'
                      }`}
                    >
                      {tab.icon}
                      {tab.label}
                    </button>
                  ))}
                </div>

                {activeTab === 'dashboard' && (
                  <PatientDashboardContent
                    patientId={selectedPatient.patientId}
                    patientName={selectedPatient.fullName}
                    readOnly
                    canAcknowledgeAlerts
                  />
                )}

                {activeTab === 'assessments' && (
                  <div className="ns-card p-5 space-y-3">
                    <h3 className="text-base font-semibold text-[#E8EDF5]">
                      Clinical Assessments — {selectedPatient.fullName}
                    </h3>
                    {assessmentsQuery.isLoading ? (
                      <p className="text-xs text-[#B0BDCE]">Loading assessments...</p>
                    ) : (assessmentsQuery.data ?? []).length === 0 ? (
                      <p className="text-sm text-[#B0BDCE]">
                        No Barthel, Berg, or FMA-UE assessments recorded yet.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[#2A354D] text-[#B0BDCE]">
                            <tr>
                              <th className="py-2 pr-3">Scale</th>
                              <th className="py-2 pr-3">Type</th>
                              <th className="py-2 pr-3">Score</th>
                              <th className="py-2 pr-3">Validation</th>
                              <th className="py-2 pr-3">MCID</th>
                              <th className="py-2">Date</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#2A354D] text-[#E8EDF5]">
                            {(assessmentsQuery.data ?? []).map((row) => (
                              <tr key={row.id}>
                                <td className="py-2.5 pr-3 font-semibold uppercase">{row.scale}</td>
                                <td className="py-2.5 pr-3 capitalize">{row.type}</td>
                                <td className="py-2.5 pr-3 font-mono font-bold text-[#00BFA5]">
                                  {row.total_score}
                                </td>
                                <td className="py-2.5 pr-3">
                                  {row.server_validated ? (
                                    <span className="text-[#00E676]">Verified</span>
                                  ) : (
                                    <span className="text-[#FFAB00]">
                                      {row.validation_error ?? 'Pending'}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 pr-3">
                                  {row.mcid_reached ? (
                                    <span className="inline-flex items-center gap-1 text-[#00E676]">
                                      <Award className="h-3.5 w-3.5" /> Reached
                                    </span>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="py-2.5">
                                  {new Date(row.assessed_at).toLocaleDateString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'notes' && (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    {isTherapist && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!addNoteMutation.isPending) addNoteMutation.mutate();
                        }}
                        className="lg:col-span-5 ns-card p-5 space-y-3"
                      >
                        <h3 className="text-base font-semibold text-[#E8EDF5]">
                          Add Clinical Note
                        </h3>
                        <label htmlFor="therapist-note-input" className="sr-only">
                          Clinical note
                        </label>
                        <textarea
                          id="therapist-note-input"
                          rows={4}
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="Observations, progression adjustments, gait or ROM cues..."
                          className="ns-input"
                        />
                        <button
                          type="submit"
                          disabled={addNoteMutation.isPending}
                          className="ns-btn-primary ns-touch-target text-xs"
                        >
                          {addNoteMutation.isPending ? 'Saving...' : 'Save Therapist Note'}
                        </button>
                      </form>
                    )}

                    <div
                      className={`${
                        isTherapist ? 'lg:col-span-7' : 'lg:col-span-12'
                      } ns-card p-5 space-y-3`}
                    >
                      <h3 className="text-base font-semibold text-[#E8EDF5]">
                        Therapist Notes History
                      </h3>
                      {notesQuery.isLoading ? (
                        <p className="text-xs text-[#B0BDCE]">Loading notes...</p>
                      ) : (notesQuery.data ?? []).length === 0 ? (
                        <p className="text-sm text-[#B0BDCE]">No clinical notes added yet.</p>
                      ) : (
                        <div className="space-y-2.5">
                          {(notesQuery.data ?? []).map((n) => (
                            <div
                              key={n.id}
                              className="rounded-xl border border-[#2A354D] bg-[#111827] p-3.5 space-y-1"
                            >
                              <div className="flex items-center justify-between text-xs text-[#B0BDCE]">
                                <span className="font-semibold text-[#00BFA5]">{n.authorName}</span>
                                <span>{new Date(n.created_at).toLocaleString()}</span>
                              </div>
                              <p className="text-sm text-[#E8EDF5] whitespace-pre-wrap">{n.note}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'rehab' && (
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    {isTherapist && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!prescribePlanMutation.isPending) prescribePlanMutation.mutate();
                        }}
                        className="lg:col-span-5 ns-card p-5 space-y-3"
                      >
                        <div className="flex items-center gap-2">
                          <FilePlus2 className="h-4 w-4 text-[#00BFA5]" />
                          <h3 className="text-base font-semibold text-[#E8EDF5]">
                            Prescribe Rehab Exercise
                          </h3>
                        </div>

                        <div>
                          <label htmlFor="plan-ex" className="block text-xs text-[#B0BDCE]">
                            Exercise Preset
                          </label>
                          <select
                            id="plan-ex"
                            value={planExerciseId}
                            onChange={(e) => handleExercisePreset(e.target.value)}
                            className="ns-input ns-touch-target mt-1"
                          >
                            {DEFAULT_EXERCISES.map((ex) => (
                              <option key={ex.id} value={ex.id}>
                                {ex.title}
                              </option>
                            ))}
                            <option value="">Custom Exercise</option>
                          </select>
                        </div>

                        <div>
                          <label htmlFor="plan-title" className="block text-xs text-[#B0BDCE]">
                            Plan Title
                          </label>
                          <input
                            id="plan-title"
                            type="text"
                            value={planTitle}
                            onChange={(e) => setPlanTitle(e.target.value)}
                            className="ns-input ns-touch-target mt-1"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label htmlFor="plan-sets" className="block text-xs text-[#B0BDCE]">
                              Sets
                            </label>
                            <input
                              id="plan-sets"
                              type="number"
                              min={1}
                              max={20}
                              value={planSets}
                              onChange={(e) => setPlanSets(e.target.value)}
                              className="ns-input ns-touch-target mt-1 font-mono"
                            />
                          </div>
                          <div>
                            <label htmlFor="plan-reps" className="block text-xs text-[#B0BDCE]">
                              Reps
                            </label>
                            <input
                              id="plan-reps"
                              type="number"
                              min={1}
                              max={100}
                              value={planReps}
                              onChange={(e) => setPlanReps(e.target.value)}
                              className="ns-input ns-touch-target mt-1 font-mono"
                            />
                          </div>
                          <div>
                            <label htmlFor="plan-min" className="block text-xs text-[#B0BDCE]">
                              Minutes
                            </label>
                            <input
                              id="plan-min"
                              type="number"
                              min={1}
                              max={120}
                              value={planDurationMin}
                              onChange={(e) => setPlanDurationMin(e.target.value)}
                              className="ns-input ns-touch-target mt-1 font-mono"
                            />
                          </div>
                          <div>
                            <label htmlFor="plan-freq" className="block text-xs text-[#B0BDCE]">
                              Sessions / Week
                            </label>
                            <input
                              id="plan-freq"
                              type="number"
                              min={1}
                              max={14}
                              value={planSessionsPerWeek}
                              onChange={(e) => setPlanSessionsPerWeek(e.target.value)}
                              className="ns-input ns-touch-target mt-1 font-mono"
                            />
                          </div>
                        </div>

                        <div>
                          <label htmlFor="plan-notes" className="block text-xs text-[#B0BDCE]">
                            Instructions / Safety Cues
                          </label>
                          <textarea
                            id="plan-notes"
                            rows={2}
                            value={planNotes}
                            onChange={(e) => setPlanNotes(e.target.value)}
                            className="ns-input mt-1"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={prescribePlanMutation.isPending}
                          className="ns-btn-primary ns-touch-target text-xs"
                        >
                          {prescribePlanMutation.isPending ? 'Assigning...' : 'Assign to Patient'}
                        </button>
                      </form>
                    )}

                    <div
                      className={`${
                        isTherapist ? 'lg:col-span-7' : 'lg:col-span-12'
                      } ns-card p-5 space-y-3`}
                    >
                      <h3 className="text-base font-semibold text-[#E8EDF5]">
                        Assigned Rehab Plans
                      </h3>
                      {plansQuery.isLoading ? (
                        <p className="text-xs text-[#B0BDCE]">Loading rehab plans...</p>
                      ) : (plansQuery.data ?? []).length === 0 ? (
                        <p className="text-sm text-[#B0BDCE]">No rehab plans prescribed yet.</p>
                      ) : (
                        <div className="space-y-2.5">
                          {(plansQuery.data ?? []).map((plan) => (
                            <div
                              key={plan.id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A354D] bg-[#111827] p-3.5"
                            >
                              <div>
                                <p className="text-sm font-semibold text-[#E8EDF5]">{plan.title}</p>
                                <p className="font-mono text-xs text-[#00BFA5]">
                                  {plan.sets ?? 3}×{plan.reps ?? 10} ·{' '}
                                  {plan.prescribed_sessions_per_week ?? 3}x/wk
                                </p>
                                {plan.notes && (
                                  <p className="mt-1 text-xs text-[#B0BDCE]">{plan.notes}</p>
                                )}
                              </div>
                              {isTherapist && (
                                <button
                                  type="button"
                                  disabled={togglePlanActiveMutation.isPending}
                                  onClick={() =>
                                    togglePlanActiveMutation.mutate({
                                      planId: plan.id,
                                      nextActive: plan.active === false,
                                    })
                                  }
                                  className="ns-btn-secondary px-3 py-1.5 text-xs min-h-[36px]"
                                >
                                  {plan.active === false ? 'Activate' : 'Pause'}
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
};
