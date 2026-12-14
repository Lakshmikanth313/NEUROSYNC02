import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  LogOut,
  Shield,
  Trash2,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { useNeuroSyncState } from '../../hooks/useNeuroSyncState';
import { neurosyncStore } from '../../services/neurosyncStore';
import { validateConfirmPassword, validatePassword } from '../../utils/validation';

interface CarePrivacyViewProps {
  patientId: string;
}

export const CarePrivacyView: React.FC<CarePrivacyViewProps> = ({ patientId }) => {
  const state = useNeuroSyncState();
  const consent = neurosyncStore.getConsent(patientId);
  const activeInvite = neurosyncStore.getActiveInvite(patientId);
  const reminder = state.reminders[patientId] ?? { enabled: true, hour: 9, minute: 30 };

  const careTeam = state.careTeamLinks.filter((l) => l.patientId === patientId);
  const alerts = state.alerts.filter((a) => a.patientId === patientId);

  const [copiedCode, setCopiedCode] = useState(false);
  const [infoModal, setInfoModal] = useState<'privacy' | 'disclaimer' | null>(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confPass, setConfPass] = useState('');
  const [passMsg, setPassMsg] = useState('');
  const [passErr, setPassErr] = useState('');

  const [deletePass, setDeletePass] = useState('');
  const [deleteErr, setDeleteErr] = useState('');

  const handleCopyCode = () => {
    if (!activeInvite) return;
    navigator.clipboard?.writeText(activeInvite.code);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleExportJson = () => {
    const json = neurosyncStore.exportPatientDataJson(patientId);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `neurosync-health-export-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleReminderChange = (enabled: boolean, timeStr: string) => {
    const [hourStr, minStr] = timeStr.split(':');
    neurosyncStore.setReminder(patientId, {
      enabled,
      hour: Number(hourStr) || 9,
      minute: Number(minStr) || 0,
    });
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPassErr('');
    setPassMsg('');
    const pErr = validatePassword(newPass);
    if (pErr) {
      setPassErr(pErr);
      return;
    }
    const cErr = validateConfirmPassword(newPass, confPass);
    if (cErr) {
      setPassErr(cErr);
      return;
    }
    try {
      neurosyncStore.updatePassword(currPass, newPass);
      setPassMsg('Password updated successfully.');
      setCurrPass('');
      setNewPass('');
      setConfPass('');
    } catch (err) {
      setPassErr(err instanceof Error ? err.message : 'Unable to update password.');
    }
  };

  const handleDeleteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteErr('');
    try {
      neurosyncStore.deleteCurrentAccount(deletePass);
    } catch (err) {
      setDeleteErr(err instanceof Error ? err.message : 'Unable to delete account.');
    }
  };

  const reminderTimeStr = `${String(reminder.hour).padStart(2, '0')}:${String(
    reminder.minute,
  ).padStart(2, '0')}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#E8EDF5]">Care Team &amp; Privacy</h1>
        <p className="mt-1 text-sm text-[#B0BDCE]">
          Manage data consent controls, invite links for clinicians and caregivers, alerts, and exports.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Consent Switches */}
        <div className="lg:col-span-6 rounded-xl border border-[#2A354D] bg-[#1A2235] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#00BFA5]" />
            <h2 className="text-base font-semibold text-[#E8EDF5]">Granular Data Consent</h2>
          </div>

          {[
            {
              key: 'healthData' as const,
              title: 'Health & Recovery Logs',
              desc: 'Allow storage of daily check-ins, clinical scales, and exercise sessions.',
            },
            {
              key: 'analysis' as const,
              title: 'Recovery Analytics & Insights',
              desc: 'Compute overall Recovery Index, domain scores, and rule-based suggestions.',
            },
            {
              key: 'sharingWithCareTeam' as const,
              title: 'Share with Linked Care Team',
              desc: 'Permit linked therapists and caregivers to view progress and alerts.',
            },
            {
              key: 'notifications' as const,
              title: 'Daily Rehab Reminders',
              desc: 'Enable scheduled daily rehabilitation check-in reminders.',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-start justify-between gap-4 rounded-lg border border-[#2A354D] bg-[#111827] p-3.5 cursor-pointer"
            >
              <div>
                <p className="text-sm font-medium text-[#E8EDF5]">{item.title}</p>
                <p className="mt-0.5 text-xs text-[#B0BDCE]">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={consent[item.key]}
                onChange={(e) =>
                  neurosyncStore.updateConsent(patientId, item.key, e.target.checked)
                }
                className="mt-1 h-5 w-5 shrink-0 accent-[#00BFA5]"
              />
            </label>
          ))}

          <div className="flex items-center justify-between rounded-lg border border-[#2A354D] bg-[#111827] p-3.5">
            <div className="flex items-center gap-2.5">
              <Bell className="h-4 w-4 text-[#00BFA5]" />
              <div>
                <p className="text-sm font-medium text-[#E8EDF5]">Daily Reminder Schedule</p>
                <p className="text-xs text-[#B0BDCE]">Preferred check-in notification time</p>
              </div>
            </div>
            <input
              type="time"
              value={reminderTimeStr}
              onChange={(e) => handleReminderChange(consent.notifications, e.target.value)}
              className="rounded-lg border border-[#2A354D] bg-[#1A2235] px-2.5 py-1.5 font-mono text-xs text-[#E8EDF5]"
            />
          </div>
        </div>

        {/* Care Team Invite & Members */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[#00BFA5]" />
              <h2 className="text-base font-semibold text-[#E8EDF5]">Care Team Invite Code</h2>
            </div>

            {activeInvite ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#00BFA5]/40 bg-[#111827] p-4">
                <div>
                  <p className="text-xs text-[#B0BDCE]">Active 6-Character Invite Code</p>
                  <p className="mt-1 font-mono text-2xl font-bold tracking-[0.25em] text-[#00BFA5]">
                    {activeInvite.code}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A354D] bg-[#1A2235] px-3 py-1.5 text-xs font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedCode ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => neurosyncStore.revokeInviteCode(patientId)}
                    className="rounded-lg border border-[#FF5252]/40 px-3 py-1.5 text-xs font-medium text-[#FF5252] hover:bg-[#FF5252]/10 cursor-pointer"
                  >
                    Revoke
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#B0BDCE]">
                No active invite code. Generate a 6-character code to link a therapist or caregiver.
              </p>
            )}

            <button
              type="button"
              onClick={() => neurosyncStore.generateInviteCode(patientId)}
              className="rounded-lg bg-[#00BFA5] px-4 py-2 text-xs font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] cursor-pointer"
            >
              {activeInvite ? 'Generate New Code' : 'Generate 7-Day Invite Code'}
            </button>

            <div className="border-t border-[#2A354D] pt-3 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#B0BDCE]">
                Linked Members ({careTeam.length})
              </p>
              {careTeam.length === 0 ? (
                <p className="text-xs text-[#B0BDCE]">No care team members linked yet.</p>
              ) : (
                careTeam.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between rounded-lg border border-[#2A354D] bg-[#111827] px-3.5 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-[#E8EDF5]">{member.memberName}</p>
                      <p className="text-xs capitalize text-[#B0BDCE]">{member.memberRole}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        neurosyncStore.removeCareTeamMember(patientId, member.memberId)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#2A354D] px-2.5 py-1 text-xs text-[#FF5252] hover:bg-[#FF5252]/10 cursor-pointer"
                    >
                      <UserX className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Care Alerts */}
      <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#E8EDF5]">Clinical Safety &amp; Care Alerts</h2>
          <span className="text-xs text-[#B0BDCE]">
            {alerts.filter((a) => !a.acknowledged).length} active
          </span>
        </div>
        {alerts.length === 0 ? (
          <p className="text-sm text-[#B0BDCE]">No safety red flags or drop alerts triggered.</p>
        ) : (
          <div className="space-y-2">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#2A354D] bg-[#111827] p-3.5"
              >
                <div>
                  <p
                    className={`text-xs font-semibold uppercase ${
                      alert.severity === 'high' ? 'text-[#FF5252]' : 'text-[#FFAB00]'
                    }`}
                  >
                    {alert.type.replace(/_/g, ' ')} · {alert.severity}
                  </p>
                  <p className="mt-1 text-sm text-[#E8EDF5]">{alert.message}</p>
                </div>
                {alert.acknowledged ? (
                  <span className="inline-flex items-center gap-1 text-xs text-[#00E676]">
                    <CheckCircle2 className="h-4 w-4" />
                    Acknowledged
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => neurosyncStore.acknowledgeAlert(alert.id)}
                    className="rounded-lg bg-[#00BFA5] px-3 py-1.5 text-xs font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] cursor-pointer"
                  >
                    Acknowledge
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Export, Policies & Account Actions */}
      <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-2 rounded-lg border border-[#2A354D] bg-[#111827] px-4 py-2 text-xs font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
          >
            <Download className="h-4 w-4 text-[#00BFA5]" />
            Export Health Data (JSON)
          </button>
          <button
            type="button"
            onClick={() => setInfoModal('privacy')}
            className="rounded-lg border border-[#2A354D] bg-[#111827] px-3.5 py-2 text-xs text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => setInfoModal('disclaimer')}
            className="rounded-lg border border-[#2A354D] bg-[#111827] px-3.5 py-2 text-xs text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
          >
            Medical Disclaimer
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowPasswordModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A354D] bg-[#111827] px-3.5 py-2 text-xs text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5" />
            Change Password
          </button>
          <button
            type="button"
            onClick={() => setShowDeleteModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF5252]/40 bg-[#FF5252]/10 px-3.5 py-2 text-xs text-[#FF5252] hover:bg-[#FF5252]/20 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Account
          </button>
          <button
            type="button"
            onClick={() => neurosyncStore.signOut()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A354D] bg-[#111827] px-3.5 py-2 text-xs font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Info Modal */}
      {infoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#2A354D] bg-[#1A2235] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#E8EDF5]">
                {infoModal === 'privacy' ? 'NeuroSync Privacy Policy' : 'Medical Disclaimer'}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-[#B0BDCE]">
              {infoModal === 'privacy'
                ? 'Your recovery metrics, daily check-ins, and range-of-motion measurements remain under your explicit consent controls. Camera frames and gallery photos used for angle measurement are processed locally in your browser and never uploaded or stored as raw video.'
                : 'NeuroSync provides structured post-stroke rehabilitation tracking and proportional recovery calculations for educational and therapy coordination support. It is not a medical device and does not replace physician diagnosis, emergency care, or licensed physical therapy supervision.'}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="rounded-lg bg-[#00BFA5] px-4 py-2 text-xs font-semibold text-[#0A0E1A] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handlePasswordSubmit}
            className="w-full max-w-md rounded-2xl border border-[#2A354D] bg-[#1A2235] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#E8EDF5]">Change Password</h3>
              <button
                type="button"
                onClick={() => setShowPasswordModal(false)}
                className="text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="password"
              value={currPass}
              onChange={(e) => setCurrPass(e.target.value)}
              placeholder="Current password"
              className="w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5]"
            />
            <input
              type="password"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="New password (8+ chars, upper, number, symbol)"
              className="w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5]"
            />
            <input
              type="password"
              value={confPass}
              onChange={(e) => setConfPass(e.target.value)}
              placeholder="Confirm new password"
              className="w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5]"
            />
            {passErr && <p className="text-xs text-[#FF5252]">{passErr}</p>}
            {passMsg && <p className="text-xs text-[#00E676]">{passMsg}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasswordModal(false)}
                className="rounded-lg border border-[#2A354D] px-4 py-2 text-xs text-[#B0BDCE] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#00BFA5] px-4 py-2 text-xs font-semibold text-[#0A0E1A] cursor-pointer"
              >
                Save Password
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Account Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleDeleteSubmit}
            className="w-full max-w-md rounded-2xl border border-[#2A354D] bg-[#1A2235] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#FF5252]">Delete Account</h3>
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-[#B0BDCE]">
              Enter your current password to permanently delete your NeuroSync account and local records.
            </p>
            <input
              type="password"
              value={deletePass}
              onChange={(e) => setDeletePass(e.target.value)}
              placeholder="Current password"
              className="w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5]"
            />
            {deleteErr && <p className="text-xs text-[#FF5252]">{deleteErr}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="rounded-lg border border-[#2A354D] px-4 py-2 text-xs text-[#B0BDCE] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#FF5252] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Delete Account
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
