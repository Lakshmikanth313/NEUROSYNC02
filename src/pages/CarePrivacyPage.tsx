import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  LogOut,
  Share2,
  Shield,
  UserPlus,
  Users,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { usePatientDashboardQueries } from '../hooks/usePatientData';
import { usePatientRealtime } from '../hooks/usePatientRealtime';
import { assertRpcSuccess, formatHumanError, requireSupabase } from '../lib/supabase';
import type { CareTeamRow, InviteCodeRow, ProfileRow } from '../types/database';
import { validateConfirmPassword, validatePassword } from '../utils/validation';

export const CarePrivacyPage: React.FC = () => {
  const { user, consent, saveConsent, updatePassword, signOut } = useAuth();
  const queryClient = useQueryClient();
  const realtimeStatus = usePatientRealtime(user?.id);
  const {
    alertsQuery,
    logsQuery,
    sessionsQuery,
    assessmentsQuery,
    romQuery,
    recoveryQuery,
  } = usePatientDashboardQueries(user?.id);

  const [showAllAlerts, setShowAllAlerts] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [passNotice, setPassNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const inviteQuery = useQuery({
    queryKey: ['patient', user?.id, 'invite_codes'],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('invite_codes')
        .select('code, patient_id, expires_at, revoked, created_at, redeemed_by, redeemed_at')
        .eq('patient_id', user!.id)
        .eq('revoked', false)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(formatHumanError(error));
      return (data as InviteCodeRow | null) ?? null;
    },
  });

  const careTeamQuery = useQuery({
    queryKey: ['patient', user?.id, 'care_team'],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const client = requireSupabase();
      const { data: teamRows, error } = await client
        .from('care_team')
        .select('patient_id, member_id, role, linked_at')
        .eq('patient_id', user!.id);
      if (error) throw new Error(formatHumanError(error));

      const members = (teamRows ?? []) as CareTeamRow[];
      if (members.length === 0) return [];

      const ids = members.map((m) => m.member_id);
      const { data: profs } = await client
        .from('profiles')
        .select('id, full_name, role, created_at, updated_at')
        .in('id', ids);

      const profileMap = new Map<string, ProfileRow>(
        ((profs ?? []) as ProfileRow[]).map((p) => [p.id, p]),
      );

      return members.map((m) => ({
        ...m,
        fullName: profileMap.get(m.member_id)?.full_name ?? 'Care Team Member',
      }));
    },
  });

  const generateCodeMutation = useMutation({
    mutationFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client.rpc('generate_invite_code');
      const result = assertRpcSuccess(data, error);
      if (
        typeof result !== 'object' ||
        result === null ||
        !('code' in result) ||
        typeof result.code !== 'string' ||
        !/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(result.code)
      ) {
        throw new Error('The database did not return a valid invite code. Please try again.');
      }
    },
    onSuccess: () => {
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['patient', user?.id, 'invite_codes'] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Unable to generate code.'),
  });

  const revokeCodeMutation = useMutation({
    mutationFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client.rpc('revoke_invite_code');
      assertRpcSuccess(data, error);
    },
    onSuccess: () => {
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['patient', user?.id, 'invite_codes'] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Unable to revoke code.'),
  });

  const ackOneMutation = useMutation({
    mutationFn: async (alertId: string) => {
      const client = requireSupabase();
      const { data, error } = await client.rpc('acknowledge_alert', { alert_uuid: alertId });
      assertRpcSuccess(data, error);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['patient', user?.id, 'alerts'] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Unable to acknowledge alert.'),
  });

  const ackAllMutation = useMutation({
    mutationFn: async () => {
      if (!user) return;
      const client = requireSupabase();
      const { data, error } = await client.rpc('acknowledge_all_alerts', { patient_uuid: user.id });
      assertRpcSuccess(data, error);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['patient', user?.id, 'alerts'] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Unable to acknowledge alerts.'),
  });

  const activeInvite = inviteQuery.data ?? null;
  const countdownText = useMemo(() => {
    if (!activeInvite) return null;
    const msLeft = Math.max(0, Date.parse(activeInvite.expires_at) - nowMs);
    if (msLeft === 0) return 'Expired';
    const hrs = Math.floor(msLeft / (1000 * 60 * 60));
    const mins = Math.floor((msLeft % (1000 * 60 * 60)) / (1000 * 60));
    return `${hrs}h ${mins}m remaining`;
  }, [activeInvite, nowMs]);

  const allAlerts = alertsQuery.data ?? [];
  const visibleAlerts = showAllAlerts ? allAlerts : allAlerts.filter((a) => !a.acknowledged);

  const handleToggleConsent = async (
    key: 'health_data' | 'analysis' | 'sharing_with_care_team' | 'notifications',
    value: boolean,
  ) => {
    if (!consent) return;
    setErrorMsg(null);
    try {
      await saveConsent({
        health_data: key === 'health_data' ? value : consent.health_data,
        analysis: key === 'analysis' ? value : consent.analysis,
        sharing_with_care_team:
          key === 'sharing_with_care_team' ? value : consent.sharing_with_care_team,
        notifications: key === 'notifications' ? value : consent.notifications,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update consent.');
    }
  };

  const handleShareInvite = async () => {
    if (!activeInvite) return;
    const text = `Join my NeuroSync care team using invite code: ${activeInvite.code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'NeuroSync Invite Code', text });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard?.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleExportJson = async () => {
    if (!user) return;
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      recoveryIndex: recoveryQuery.data ?? null,
      dailyLogs: logsQuery.data ?? [],
      exerciseSessions: sessionsQuery.data ?? [],
      clinicalAssessments: assessmentsQuery.data ?? [],
      romMeasurements: romQuery.data ?? [],
      alerts: alertsQuery.data ?? [],
    };
    const jsonString = JSON.stringify(exportPayload, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `neurosync-export-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);

    try {
      const client = requireSupabase();
      await client.from('export_audit_log').insert({
        user_id: user.id,
        export_type: 'json',
        status: 'completed',
        size_bytes: jsonString.length,
        exported_at: new Date().toISOString(),
      });
    } catch (err) {
      console.error('[NeuroSync] export_audit_log insert failed:', err);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassNotice(null);
    setErrorMsg(null);
    const err = validatePassword(newPass) || validateConfirmPassword(newPass, confirmPass);
    if (err) {
      setErrorMsg(err);
      return;
    }
    try {
      await updatePassword(newPass);
      setNewPass('');
      setConfirmPass('');
      setPassNotice('Password updated successfully.');
    } catch (e2) {
      setErrorMsg(e2 instanceof Error ? e2.message : 'Unable to update password.');
    }
  };

  return (
    <Layout realtimeStatus={realtimeStatus}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#E8EDF5]">Care &amp; Privacy</h1>
          <p className="mt-1 text-sm text-[#B0BDCE]">
            Manage invite codes, care team access, live alerts, and privacy controls.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-[#FF5252]/40 bg-[#FF5252]/10 px-4 py-3 text-xs text-[#FF8A8A]"
          >
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Invite Code Card */}
          <div className="lg:col-span-6 ns-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[#00BFA5]" />
              <h2 className="text-base font-semibold text-[#E8EDF5]">Care Team Invite Code</h2>
            </div>

            {activeInvite ? (
              <div className="rounded-xl border border-[#00BFA5]/40 bg-[#111827] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-2xl font-bold tracking-[0.25em] text-[#00BFA5]">
                      {activeInvite.code}
                    </p>
                    <p className="mt-1 text-xs text-[#B0BDCE]">{countdownText}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(activeInvite.code);
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 2000);
                      }}
                      className="ns-btn-secondary px-3 py-1.5 text-xs min-h-[38px]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={handleShareInvite}
                      className="ns-btn-secondary px-3 py-1.5 text-xs min-h-[38px]"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </button>
                    <button
                      type="button"
                      disabled={revokeCodeMutation.isPending}
                      onClick={() => revokeCodeMutation.mutate()}
                      className="ns-btn-danger px-3 py-1.5 text-xs min-h-[38px]"
                    >
                      Revoke
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#B0BDCE]">
                No active invite code. Generate a temporary code to link a therapist or caregiver.
              </p>
            )}

            <button
              type="button"
              disabled={generateCodeMutation.isPending}
              onClick={() => generateCodeMutation.mutate()}
              className="ns-btn-primary ns-touch-target text-xs"
            >
              {generateCodeMutation.isPending
                ? 'Generating...'
                : activeInvite
                  ? 'Generate New Code'
                  : 'Generate Invite Code'}
            </button>

            <div className="border-t border-[#2A354D] pt-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase text-[#B0BDCE]">
                <Users className="h-4 w-4 text-[#00BFA5]" />
                Linked Care Team ({careTeamQuery.data?.length ?? 0})
              </div>
              {careTeamQuery.isLoading ? (
                <p className="text-xs text-[#B0BDCE]">Loading care team...</p>
              ) : (careTeamQuery.data ?? []).length === 0 ? (
                <p className="text-xs text-[#B0BDCE]">No care team members linked yet.</p>
              ) : (
                <div className="space-y-2">
                  {(careTeamQuery.data ?? []).map((member) => (
                    <div
                      key={`${member.patient_id}_${member.member_id}`}
                      className="flex items-center justify-between rounded-xl border border-[#2A354D] bg-[#111827] px-3.5 py-2.5 text-sm"
                    >
                      <span className="font-medium text-[#E8EDF5]">{member.fullName}</span>
                      <span className="capitalize text-xs text-[#00BFA5]">{member.role}</span>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-[11px] text-[#B0BDCE]">
                To stop sharing immediately, turn off &ldquo;Share with Care Team&rdquo; in Consent Controls.
              </p>
            </div>
          </div>

          {/* Consent Controls Card */}
          <div className="lg:col-span-6 ns-card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#00BFA5]" />
              <h2 className="text-base font-semibold text-[#E8EDF5]">Consent Controls</h2>
            </div>

            {[
              {
                key: 'health_data' as const,
                title: 'Health Data Storage',
                desc: 'Store daily logs, exercise sessions, and clinical scales.',
              },
              {
                key: 'analysis' as const,
                title: 'Recovery Index & Insights',
                desc: 'Compute overall Recovery Index and trend summaries.',
              },
              {
                key: 'sharing_with_care_team' as const,
                title: 'Share with Care Team',
                desc: 'Permit linked therapists and caregivers to view your records.',
              },
              {
                key: 'notifications' as const,
                title: 'Daily Rehab Reminders',
                desc: 'Allow reminder notifications for check-ins and exercises.',
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-start justify-between gap-4 rounded-xl border border-[#2A354D] bg-[#111827] p-3.5 cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-[#E8EDF5]">{item.title}</p>
                  <p className="text-xs text-[#B0BDCE]">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(consent?.[item.key])}
                  onChange={(e) => void handleToggleConsent(item.key, e.target.checked)}
                  className="mt-1 h-5 w-5 shrink-0 accent-[#00BFA5]"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Live Alerts Card */}
        <div className="ns-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#00BFA5]" />
              <h2 className="text-base font-semibold text-[#E8EDF5]">
                Live Care Alerts ({allAlerts.filter((a) => !a.acknowledged).length} active)
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAllAlerts((v) => !v)}
                className="ns-btn-secondary px-3 py-1.5 text-xs min-h-[36px]"
              >
                {showAllAlerts ? 'Active only' : 'View all'}
              </button>
              {allAlerts.some((a) => !a.acknowledged) && (
                <button
                  type="button"
                  disabled={ackAllMutation.isPending}
                  onClick={() => ackAllMutation.mutate()}
                  className="ns-btn-primary px-3 py-1.5 text-xs min-h-[36px]"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Acknowledge all
                </button>
              )}
            </div>
          </div>

          {visibleAlerts.length === 0 ? (
            <p className="text-sm text-[#B0BDCE]">No alerts to display.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {visibleAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#2A354D] bg-[#111827] px-4 py-3"
                >
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-semibold uppercase ${
                        alert.severity === 'high' ? 'text-[#FF5252]' : 'text-[#FFAB00]'
                      }`}
                    >
                      {alert.type.replace(/_/g, ' ')}
                    </p>
                    <p className="mt-0.5 text-xs text-[#E8EDF5]">{alert.message}</p>
                  </div>
                  {alert.acknowledged ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-[#00E676]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Done
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={ackOneMutation.isPending}
                      onClick={() => ackOneMutation.mutate(alert.id)}
                      className="ns-btn-secondary shrink-0 px-2.5 py-1 text-xs min-h-[36px]"
                    >
                      Acknowledge
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Account Security & Exports */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleChangePassword} className="lg:col-span-6 ns-card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#00BFA5]" />
              <h2 className="text-base font-semibold text-[#E8EDF5]">Change Password</h2>
            </div>
            <input
              type="password"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="New password (8+ chars, upper, number, symbol)"
              className="ns-input ns-touch-target"
            />
            <input
              type="password"
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
              placeholder="Confirm new password"
              className="ns-input ns-touch-target"
            />
            {passNotice && <p className="text-xs text-[#00E676]">{passNotice}</p>}
            <button type="submit" className="ns-btn-primary ns-touch-target text-xs">
              Update Password
            </button>
          </form>

          <div className="lg:col-span-6 ns-card p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <h2 className="text-base font-semibold text-[#E8EDF5]">Data Export &amp; Legal</h2>
              <p className="text-xs text-[#B0BDCE]">
                Download a complete JSON copy of your synced recovery logs, sessions, and assessments.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => void handleExportJson()}
                className="ns-btn-secondary ns-touch-target text-xs"
              >
                <Download className="h-4 w-4 text-[#00BFA5]" />
                Export JSON
              </button>
              <Link to="/privacy-policy" className="ns-btn-secondary ns-touch-target text-xs">
                Privacy Policy
              </Link>
              <Link to="/medical-disclaimer" className="ns-btn-secondary ns-touch-target text-xs">
                Medical Disclaimer
              </Link>
              <button
                type="button"
                onClick={() => void signOut()}
                className="ns-btn-danger ns-touch-target text-xs"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};
