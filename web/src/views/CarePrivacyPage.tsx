import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  Copy,
  Download,
  LogOut,
  RefreshCw,
  Share2,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../auth/useAuth';
import { friendlyAuthError } from '../auth/errors';
import { getSupabaseClient } from '../lib/supabase';

type CareMember = {
  member_id: string;
  role: 'therapist' | 'caregiver';
  linked_at: string;
  full_name: string;
};
type AlertRow = {
  id: string;
  type: string;
  severity: 'low' | 'medium' | 'high';
  message: string;
  acknowledged: boolean;
  created_at: string;
};
type InviteRow = {
  code: string;
  expires_at: string;
};
type RpcResult = {
  success?: boolean;
  error?: string;
  code?: string;
  expires_at?: string;
  revoked?: boolean;
};

const inputClass =
  'min-h-11 w-full rounded-xl border border-white/15 bg-slate-950/70 px-4 py-2.5 text-base text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300';

function roleLabel(role: string): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'N';
  return `${parts[0][0]}${parts.length > 1 ? parts.at(-1)?.[0] ?? '' : ''}`.toUpperCase();
}

function formatCode(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
}

function relativeTime(timestamp: string): string {
  const time = new Date(timestamp).getTime();
  if (!Number.isFinite(time)) return 'Recently';
  const minutes = Math.max(0, Math.floor((Date.now() - time) / 60_000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} d ago`;
}

function rpcResult(value: unknown): RpcResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as RpcResult;
}

export default function CarePrivacyPage() {
  const navigate = useNavigate();
  const {
    user,
    profile,
    consent,
    saveConsent,
    updatePassword,
    signOut,
  } = useAuth();
  const client = getSupabaseClient();
  const [choices, setChoices] = useState({
    health_data: consent?.health_data ?? true,
    analysis: consent?.analysis ?? false,
    sharing_with_care_team: consent?.sharing_with_care_team ?? false,
    notifications: consent?.notifications ?? true,
  });
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [members, setMembers] = useState<CareMember[]>([]);
  const [invite, setInvite] = useState<InviteRow | null>(null);
  const [showAllAlerts, setShowAllAlerts] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingConsent, setIsSavingConsent] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (consent) {
      setChoices({
        health_data: consent.health_data,
        analysis: consent.analysis,
        sharing_with_care_team: consent.sharing_with_care_team,
        notifications: consent.notifications,
      });
    }
  }, [consent]);

  const loadCareData = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    setError(null);
    try {
      const [alertResult, teamResult, inviteResult] = await Promise.all([
        client
          .from('alerts')
          .select('id,type,severity,message,acknowledged,created_at')
          .eq('patient_id', user.id)
          .order('created_at', { ascending: false }),
        client
          .from('care_team')
          .select('patient_id,member_id,role,linked_at')
          .eq('patient_id', user.id)
          .order('linked_at', { ascending: true }),
        client
          .from('invite_codes')
          .select('code,expires_at')
          .eq('patient_id', user.id)
          .eq('revoked', false)
          .is('redeemed_at', null)
          .gt('expires_at', new Date().toISOString())
          .order('expires_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      if (alertResult.error) throw alertResult.error;
      if (teamResult.error) throw teamResult.error;
      if (inviteResult.error) throw inviteResult.error;

      setAlerts((alertResult.data ?? []) as AlertRow[]);
      setInvite((inviteResult.data as InviteRow | null) ?? null);

      const rows = teamResult.data ?? [];
      if (rows.length === 0) {
        setMembers([]);
      } else {
        const ids = rows.map((row) => row.member_id);
        const profileResult = await client
          .from('profiles')
          .select('id,full_name')
          .in('id', ids);
        if (profileResult.error) throw profileResult.error;
        const names = new Map(
          (profileResult.data ?? []).map((row) => [row.id, row.full_name]),
        );
        setMembers(rows.map((row) => ({
          member_id: row.member_id,
          role: row.role,
          linked_at: row.linked_at,
          full_name: names.get(row.member_id) || 'Care-team member',
        })));
      }
    } catch (loadError) {
      console.error('Could not load Care & Privacy data:', loadError);
      setError('Could not load care-team or alert data. Check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  }, [client, user]);

  useEffect(() => {
    void loadCareData();
  }, [loadCareData]);

  useEffect(() => {
    if (!user) return;
    const channel = client
      .channel(`care-privacy:${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'alerts',
        filter: `patient_id=eq.${user.id}`,
      }, () => void loadCareData())
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'care_team',
        filter: `patient_id=eq.${user.id}`,
      }, () => void loadCareData())
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'invite_codes',
        filter: `patient_id=eq.${user.id}`,
      }, () => void loadCareData())
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [client, loadCareData, user]);

  useEffect(() => {
    if (!invite) return;
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [invite]);

  const activeAlerts = useMemo(
    () => alerts.filter((alert) => !alert.acknowledged),
    [alerts],
  );
  const displayedAlerts = showAllAlerts ? alerts : activeAlerts.slice(0, 3);
  const inviteRemaining = invite
    ? Math.max(0, new Date(invite.expires_at).getTime() - now)
    : 0;
  const inviteHours = Math.floor(inviteRemaining / 3_600_000);
  const inviteMinutes = Math.floor((inviteRemaining % 3_600_000) / 60_000);

  const savePrivacy = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSavingConsent(true);
    setError(null);
    setMessage(null);
    try {
      await saveConsent(choices);
      setMessage('Privacy choices saved.');
    } catch (saveError) {
      setError(friendlyAuthError(saveError, 'Could not save privacy choices. Try again.'));
    } finally {
      setIsSavingConsent(false);
    }
  };

  const generateInvite = async () => {
    setIsGenerating(true);
    setError(null);
    setMessage(null);
    try {
      const { data, error: rpcError } = await client.rpc('generate_invite_code', {});
      if (rpcError) throw rpcError;
      const result = rpcResult(data);
      if (!result.success) throw new Error(result.error || 'Could not generate an invite code.');
      setMessage('Invite code generated.');
      await loadCareData();
    } catch (generateError) {
      console.error('Could not generate invite code:', generateError);
      setError(friendlyAuthError(generateError, 'Could not generate an invite code. Try again.'));
    } finally {
      setIsGenerating(false);
    }
  };

  const revokeInvite = async () => {
    if (!window.confirm('Revoke this invite code? It will stop working immediately.')) return;
    setIsRevoking(true);
    setError(null);
    try {
      const { data, error: rpcError } = await client.rpc('revoke_invite_code', {});
      if (rpcError) throw rpcError;
      const result = rpcResult(data);
      if (!result.success) throw new Error(result.error || 'Could not revoke the invite code.');
      setInvite(null);
      setMessage('Invite code revoked.');
    } catch (revokeError) {
      console.error('Could not revoke invite code:', revokeError);
      setError(friendlyAuthError(revokeError, 'Could not revoke the invite code. Try again.'));
    } finally {
      setIsRevoking(false);
    }
  };

  const copyInvite = async () => {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(invite.code);
      setMessage('Invite code copied.');
    } catch {
      setError('Clipboard access is unavailable. Select the code and copy it manually.');
    }
  };

  const shareInvite = async () => {
    if (!invite) return;
    const text = `Join my NeuroSync care team with invite code ${formatCode(invite.code)}.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'NeuroSync invite code', text });
      } else {
        await navigator.clipboard.writeText(text);
        setMessage('Invite text copied.');
      }
    } catch {
      setError('Sharing was cancelled or is unavailable on this device.');
    }
  };

  const acknowledge = async (alertId: string) => {
    setError(null);
    try {
      const { error: rpcError } = await client.rpc('acknowledge_alert', {
        alert_uuid: alertId,
      });
      if (rpcError) throw rpcError;
      await loadCareData();
    } catch (acknowledgeError) {
      console.error('Could not acknowledge alert:', acknowledgeError);
      setError(friendlyAuthError(acknowledgeError, 'Could not acknowledge that alert. Try again.'));
    }
  };

  const acknowledgeAll = async () => {
    if (!user) return;
    setError(null);
    try {
      const { error: rpcError } = await client.rpc('acknowledge_all_alerts', {
        patient_uuid: user.id,
      });
      if (rpcError) throw rpcError;
      setMessage('All active alerts were acknowledged.');
      await loadCareData();
    } catch (acknowledgeError) {
      console.error('Could not acknowledge all alerts:', acknowledgeError);
      setError(friendlyAuthError(acknowledgeError, 'Could not acknowledge all alerts. Try again.'));
    }
  };

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user?.email) return;
    setError(null);
    setMessage(null);
    if (newPassword.length < 8) {
      setError('Use at least 8 characters for the new password.');
      return;
    }
    try {
      const { error: reauthError } = await client.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (reauthError) throw reauthError;
      await updatePassword(newPassword);
      setPasswordOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setMessage('Password changed.');
    } catch (passwordError) {
      setError(friendlyAuthError(passwordError, 'Could not change your password. Check your current password.'));
    }
  };

  const exportData = async () => {
    setIsExporting(true);
    setError(null);
    setMessage(null);
    try {
      const { data, error: functionError } = await client.functions.invoke('export-data');
      if (functionError) throw functionError;
      const result = data as { signed_url?: string; file_name?: string };
      if (!result.signed_url) throw new Error('No export URL was returned.');
      const anchor = document.createElement('a');
      anchor.href = result.signed_url;
      anchor.download = result.file_name || 'neurosync-export.json';
      anchor.click();
      setMessage('Your JSON export was downloaded.');
    } catch (exportError) {
      console.error('Could not export account data:', exportError);
      setError(friendlyAuthError(exportError, 'Could not export your data. Try again.'));
    } finally {
      setIsExporting(false);
    }
  };

  const deleteAccount = async () => {
    if (!window.confirm('Delete your account and all NeuroSync data? This cannot be undone.')) return;
    setIsDeleting(true);
    setError(null);
    try {
      const { error: functionError } = await client.functions.invoke('delete-account');
      if (functionError) throw functionError;
      await signOut();
      navigate('/login', { replace: true });
    } catch (deleteError) {
      console.error('Could not delete account:', deleteError);
      setError(friendlyAuthError(deleteError, 'Could not delete your account. Try again.'));
    } finally {
      setIsDeleting(false);
    }
  };

  const logout = async () => {
    setIsSigningOut(true);
    setError(null);
    try {
      await signOut();
      navigate('/login', { replace: true });
    } catch (logoutError) {
      setError(friendlyAuthError(logoutError, 'Could not sign out. Try again.'));
    } finally {
      setIsSigningOut(false);
    }
  };

  const name = profile?.full_name || 'NeuroSync member';
  const role = profile?.role || 'patient';

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      <header>
        <p className="text-sm font-bold uppercase tracking-[0.25em] text-teal-200">NeuroSync · Patient</p>
        <h1 className="mt-2 text-3xl font-bold text-white">Care &amp; Privacy</h1>
        <p className="text-base text-slate-300">Manage recovery sharing and account preferences.</p>
      </header>

      {message && <p role="status" className="rounded-xl border border-teal-300/30 bg-teal-950/30 p-4 text-teal-100">{message}</p>}
      {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/30 p-4 text-rose-100">{error}</p>}

      <section className="glass-card p-5">
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-teal-300 text-lg font-bold text-slate-950">{initials(name)}</span>
          <div>
            <h2 className="text-xl font-bold text-white">{name}</h2>
            <p className="mt-1 text-sm text-teal-100">{roleLabel(role)}</p>
          </div>
        </div>
        <p className="mt-4 border-t border-white/10 pt-4 text-sm text-slate-300">
          Sharing with care team: <span className="font-bold text-teal-100">{choices.sharing_with_care_team ? 'On' : 'Off'}</span>
        </p>
      </section>

      <section className="glass-card space-y-4 p-5">
        <h2 className="text-xl font-bold text-white">Care Team</h2>
        {invite ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-300">Give this code to your therapist or caregiver.</p>
            <p className="text-center text-3xl font-extrabold tracking-[0.28em] text-teal-100">{formatCode(invite.code)}</p>
            <p className="text-center text-sm text-slate-400">
              Expires in {inviteHours} h {inviteMinutes} m
            </p>
            <div className="flex flex-wrap gap-2">
              <button className="btn-secondary min-h-11 flex-1" onClick={() => void copyInvite()}><Copy className="mr-2 h-4 w-4" />Copy</button>
              <button className="btn-secondary min-h-11 flex-1" onClick={() => void shareInvite()}><Share2 className="mr-2 h-4 w-4" />Share</button>
              <button className="btn-secondary min-h-11 flex-1" onClick={() => void revokeInvite()} disabled={isRevoking}><RefreshCw className="mr-2 h-4 w-4" />{isRevoking ? 'Revoking…' : 'Revoke'}</button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-slate-300">Share your recovery with your therapist or caregiver.</p>
            <button className="btn-primary min-h-11 w-full" onClick={() => void generateInvite()} disabled={isGenerating || !choices.sharing_with_care_team}>
              {isGenerating ? 'Generating…' : 'Generate invite code'}
            </button>
            {!choices.sharing_with_care_team && <p className="text-sm text-amber-200">Turn on care-team sharing below before generating a code.</p>}
          </div>
        )}

        <h3 className="pt-2 text-base font-bold text-white">Linked Care Team</h3>
        {isLoading ? (
          <p className="text-sm text-slate-400">Loading care-team members…</p>
        ) : members.length === 0 ? (
          <p className="text-sm text-slate-400">No one linked yet.</p>
        ) : (
          <ul className="space-y-2">
            {members.map((member) => (
              <li key={member.member_id} className="flex items-center gap-3 rounded-xl bg-slate-950/40 p-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-teal-300/15 font-bold text-teal-100">{initials(member.full_name)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-white">{member.full_name}</p>
                  <p className="text-xs text-slate-400">{roleLabel(member.role)} • Linked {new Date(member.linked_at).toLocaleDateString()}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="glass-card space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-white">Live Alerts</h2>
          {activeAlerts.length > 0 && <button className="btn-secondary min-h-11" onClick={() => void acknowledgeAll()}>Acknowledge all</button>}
        </div>
        {displayedAlerts.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-teal-100"><Check className="h-5 w-5" />All clear. No alerts right now.</p>
        ) : (
          <ul className="space-y-2">
            {displayedAlerts.map((alert) => (
              <li key={alert.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-slate-950/40 p-3">
                <span className={`h-3 w-3 shrink-0 rounded-full ${alert.severity === 'high' ? 'bg-rose-400' : alert.severity === 'medium' ? 'bg-amber-300' : 'bg-sky-400'}`} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-white">{alert.type.replaceAll('_', ' ')}</p>
                  <p className="truncate text-sm text-slate-300">{alert.message}</p>
                  <p className="text-xs text-slate-500">{relativeTime(alert.created_at)}</p>
                </div>
                {!alert.acknowledged && <button className="min-h-11 px-3 text-sm font-bold text-teal-200" onClick={() => void acknowledge(alert.id)}>Done</button>}
              </li>
            ))}
          </ul>
        )}
        {alerts.length > 3 && <button className="btn-secondary min-h-11" onClick={() => setShowAllAlerts((current) => !current)}>{showAllAlerts ? 'Show recent' : 'View all'}</button>}
      </section>

      <form className="glass-card space-y-4 p-5" onSubmit={(event) => void savePrivacy(event)}>
        <h2 className="text-xl font-bold text-white">Privacy &amp; Consent</h2>
        {([
          ['health_data', 'Health data processing', 'Allow saving and processing your health entries.'],
          ['analysis', 'Recovery analysis', 'Use your entries to calculate recovery insights.'],
          ['sharing_with_care_team', 'Care-team sharing', 'Let linked therapists or caregivers view shared progress.'],
          ['notifications', 'Notifications', 'Allow rehabilitation reminders and app notifications.'],
        ] as const).map(([key, title, detail]) => (
          <label key={key} className="flex min-h-16 cursor-pointer items-start gap-3 rounded-xl bg-slate-950/30 p-3">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5 accent-teal-300"
              checked={choices[key]}
              onChange={(event) => setChoices((current) => ({ ...current, [key]: event.target.checked }))}
            />
            <span><span className="block font-semibold text-white">{title}</span><span className="mt-1 block text-sm text-slate-300">{detail}</span></span>
          </label>
        ))}
        <button className="btn-primary min-h-11 w-full" type="submit" disabled={isSavingConsent}>{isSavingConsent ? 'Saving…' : 'Save privacy choices'}</button>
      </form>

      <section className="glass-card space-y-3 p-5">
        <h2 className="text-xl font-bold text-white">Account</h2>
        <button className="btn-secondary min-h-11 w-full" onClick={() => setPasswordOpen((current) => !current)}>Change password</button>
        {passwordOpen && (
          <form className="space-y-3" onSubmit={(event) => void changePassword(event)}>
            <input className={inputClass} type="password" autoComplete="current-password" placeholder="Current password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
            <input className={inputClass} type="password" autoComplete="new-password" placeholder="New password (at least 8 characters)" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
            <button className="btn-primary min-h-11 w-full" type="submit">Update password</button>
          </form>
        )}
        <button className="btn-secondary min-h-11 w-full" onClick={() => void logout()} disabled={isSigningOut}><LogOut className="mr-2 h-4 w-4" />{isSigningOut ? 'Signing out…' : 'Log out'}</button>
      </section>

      <section className="glass-card space-y-3 p-5">
        <h2 className="text-xl font-bold text-white">Data</h2>
        <button className="btn-primary min-h-11 w-full" onClick={() => void exportData()} disabled={isExporting}><Download className="mr-2 h-4 w-4" />{isExporting ? 'Preparing export…' : 'Export data as JSON'}</button>
        <button className="min-h-11 w-full rounded-xl border border-rose-400/40 px-4 text-rose-200" onClick={() => void deleteAccount()} disabled={isDeleting}><Trash2 className="mr-2 inline h-4 w-4" />{isDeleting ? 'Deleting…' : 'Delete account and data'}</button>
      </section>

      <section className="glass-card space-y-3 p-5">
        <h2 className="text-xl font-bold text-white">About</h2>
        <p className="flex items-start gap-3 text-sm text-slate-300"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-200" />NeuroSync uses the same Supabase account and database as the Android app.</p>
        <p className="flex items-start gap-3 text-sm text-slate-300"><UserRound className="mt-0.5 h-5 w-5 shrink-0 text-teal-200" />This website is a browser version of the NeuroSync patient experience.</p>
      </section>

      <p className="text-center text-xs text-slate-500">Scores are estimates and not a substitute for medical advice.</p>
    </main>
  );
}
