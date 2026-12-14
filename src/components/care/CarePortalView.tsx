import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardPlus,
  Dumbbell,
  FilePlus2,
  Link2,
  LogOut,
  Users,
  X,
} from 'lucide-react';
import { CLINICAL_SCALES } from '../../data/clinicalScales';
import { useNeuroSyncState } from '../../hooks/useNeuroSyncState';
import { neurosyncStore } from '../../services/neurosyncStore';
import type { ScaleKey, UserAccount } from '../../types/neurosync';
import { DashboardView } from '../dashboard/DashboardView';

interface CarePortalViewProps {
  user: UserAccount;
}

export const CarePortalView: React.FC<CarePortalViewProps> = ({ user }) => {
  const state = useNeuroSyncState();
  const isTherapist = user.role === 'therapist';

  const linkedPatients = useMemo(() => {
    const links = state.careTeamLinks.filter((l) => l.memberId === user.id);
    return links
      .map((l) => state.users.find((u) => u.id === l.patientId))
      .filter((u): u is UserAccount => Boolean(u));
  }, [state.careTeamLinks, state.users, user.id]);

  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(
    () => linkedPatients[0]?.id ?? null,
  );
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [linkStatus, setLinkStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [showNoteModal, setShowNoteModal] = useState(false);
  const [noteInput, setNoteInput] = useState('');

  const [showPlanModal, setShowPlanModal] = useState(false);
  const [planTitle, setPlanTitle] = useState('Guided Shoulder Reach');
  const [planReps, setPlanReps] = useState('12');
  const [planWeekly, setPlanWeekly] = useState('5');
  const [planNotes, setPlanNotes] = useState('');

  const activePatientId =
    selectedPatientId && linkedPatients.some((p) => p.id === selectedPatientId)
      ? selectedPatientId
      : linkedPatients[0]?.id ?? null;

  const activePatient = linkedPatients.find((p) => p.id === activePatientId) ?? null;

  const handleLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLinkStatus(null);
    try {
      const res = neurosyncStore.linkPatientByInvite(inviteCodeInput, user);
      setInviteCodeInput('');
      setLinkStatus({ type: 'ok', msg: `Linked patient ${res.patientName} successfully.` });
    } catch (err) {
      setLinkStatus({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Unable to link patient.',
      });
    }
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient || !noteInput.trim()) return;
    neurosyncStore.addTherapistNote(activePatient.id, user, noteInput);
    setNoteInput('');
    setShowNoteModal(false);
  };

  const handleAssignPlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePatient || !planTitle.trim()) return;
    neurosyncStore.assignRehabPlan({
      patientId: activePatient.id,
      title: planTitle,
      reps: Math.max(1, Number(planReps) || 10),
      prescribedSessionsPerWeek: Math.max(1, Number(planWeekly) || 5),
      notes: planNotes || 'Follow therapist form cues.',
      author: user,
    });
    setPlanNotes('');
    setShowPlanModal(false);
  };

  const activePatientAlerts = useMemo(
    () =>
      activePatient
        ? state.alerts.filter((a) => a.patientId === activePatient.id && !a.acknowledged)
        : [],
    [state.alerts, activePatient],
  );

  const activePatientNotes = useMemo(
    () =>
      activePatient
        ? state.therapistNotes.filter((n) => n.patientId === activePatient.id)
        : [],
    [state.therapistNotes, activePatient],
  );

  const activePatientPlans = useMemo(
    () =>
      activePatient
        ? state.rehabPlans.filter((p) => p.patientId === activePatient.id)
        : [],
    [state.rehabPlans, activePatient],
  );

  const activePatientAssessments = useMemo(
    () =>
      activePatient
        ? state.assessments
            .filter((a) => a.patientId === activePatient.id && a.serverValidated)
            .sort((a, b) => Date.parse(a.assessedAt) - Date.parse(b.assessedAt))
        : [],
    [state.assessments, activePatient],
  );

  return (
    <div className="min-h-screen bg-[#0A0E1A] text-[#E8EDF5]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#2A354D] bg-[#111827]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00BFA5]/15 border border-[#00BFA5]/40">
              <Activity className="h-5 w-5 text-[#00BFA5]" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#E8EDF5]">NeuroSync</p>
              <p className="text-xs text-[#B0BDCE]">
                {isTherapist ? 'Therapist Care Portal' : 'Caregiver Monitoring Portal'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-[#E8EDF5]">{user.fullName}</p>
              <p className="text-xs capitalize text-[#B0BDCE]">{user.role}</p>
            </div>
            <button
              type="button"
              onClick={() => neurosyncStore.signOut()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A354D] bg-[#1A2235] px-3 py-1.5 text-xs font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {/* Link Patient + Patient Roster */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={handleLinkSubmit}
            className="lg:col-span-5 rounded-xl border border-[#2A354D] bg-[#1A2235] p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-[#00BFA5]" />
              <h2 className="text-sm font-semibold text-[#E8EDF5]">Link Patient by Invite Code</h2>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={inviteCodeInput}
                onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                placeholder="6-char code (e.g. NS4829)"
                className="flex-1 rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 font-mono text-sm uppercase tracking-widest text-[#E8EDF5] focus:border-[#00BFA5] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#00BFA5] px-4 py-2 text-xs font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] cursor-pointer"
              >
                Link
              </button>
            </div>
            {linkStatus && (
              <p
                className={`text-xs ${
                  linkStatus.type === 'ok' ? 'text-[#00E676]' : 'text-[#FF5252]'
                }`}
              >
                {linkStatus.msg}
              </p>
            )}
          </form>

          <div className="lg:col-span-7 rounded-xl border border-[#2A354D] bg-[#1A2235] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#00BFA5]" />
                <h2 className="text-sm font-semibold text-[#E8EDF5]">
                  Linked Patients ({linkedPatients.length})
                </h2>
              </div>
            </div>
            {linkedPatients.length === 0 ? (
              <p className="text-xs text-[#B0BDCE]">
                Ask your patient for their 6-character Care Team invite code (default demo code:{' '}
                <span className="font-mono text-[#00BFA5]">NS4829</span>).
              </p>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                {linkedPatients.map((patient) => {
                  const idx = state.recoveryIndices.find((r) => r.patientId === patient.id);
                  const isActive = patient.id === activePatient?.id;
                  return (
                    <button
                      key={patient.id}
                      type="button"
                      onClick={() => setSelectedPatientId(patient.id)}
                      className={`rounded-xl border px-4 py-2.5 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#00BFA5] bg-[#00BFA5]/12 text-[#E8EDF5]'
                          : 'border-[#2A354D] bg-[#111827] text-[#B0BDCE] hover:text-[#E8EDF5]'
                      }`}
                    >
                      <p className="text-sm font-semibold">{patient.fullName}</p>
                      <p className="text-xs font-mono text-[#00BFA5]">
                        Index {idx?.overallRecoveryIndex ?? '—'}/100
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {activePatient && (
          <>
            {/* Therapist Action Toolbar & Active Alerts */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A354D] bg-[#1A2235] p-4">
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold text-[#E8EDF5]">
                  Viewing: {activePatient.fullName}
                </span>
                {activePatientAlerts.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF5252]">
                    <AlertTriangle className="h-4 w-4" />
                    {activePatientAlerts.length} unacknowledged alert(s)
                  </span>
                )}
              </div>

              {isTherapist && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNoteModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A354D] bg-[#111827] px-3.5 py-2 text-xs font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
                  >
                    <FilePlus2 className="h-3.5 w-3.5 text-[#00BFA5]" />
                    Add Clinical Note
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPlanModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#00BFA5] px-3.5 py-2 text-xs font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] cursor-pointer"
                  >
                    <ClipboardPlus className="h-3.5 w-3.5" />
                    Assign Rehab Exercise
                  </button>
                </div>
              )}
            </div>

            {activePatientAlerts.length > 0 && (
              <div className="space-y-2">
                {activePatientAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FF5252]/40 bg-[#FF5252]/10 p-4"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF5252]" />
                      <p className="text-sm text-[#E8EDF5]">{alert.message}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => neurosyncStore.acknowledgeAlert(alert.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#00BFA5] px-3 py-1.5 text-xs font-semibold text-[#0A0E1A] cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Acknowledge
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Embedded Recovery Dashboard */}
            <DashboardView patientId={activePatient.id} />

            {/* Clinical Scales, Notes, and Prescribed Rehab Plan */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-4 rounded-xl border border-[#2A354D] bg-[#1A2235] p-5 space-y-3">
                <h2 className="text-base font-semibold text-[#E8EDF5]">
                  Clinical Scale Comparison
                </h2>
                <div className="space-y-2.5">
                  {(Object.keys(CLINICAL_SCALES) as ScaleKey[]).map((key) => {
                    const def = CLINICAL_SCALES[key];
                    const items = activePatientAssessments.filter((a) => a.scale === key);
                    const base = items.find((a) => a.type === 'baseline') ?? items[0];
                    const latest = items[items.length - 1];
                    return (
                      <div
                        key={key}
                        className="rounded-lg border border-[#2A354D] bg-[#111827] p-3 text-xs"
                      >
                        <p className="font-semibold text-[#E8EDF5]">{def.title}</p>
                        <div className="mt-1.5 flex justify-between font-mono text-[#B0BDCE]">
                          <span>
                            Base: {base ? `${base.totalScore}/${def.maxScore}` : '—'}
                          </span>
                          <span className="text-[#00BFA5]">
                            Latest: {latest ? `${latest.totalScore}/${def.maxScore}` : '—'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-4 rounded-xl border border-[#2A354D] bg-[#1A2235] p-5 space-y-3">
                <h2 className="text-base font-semibold text-[#E8EDF5]">Therapist Notes</h2>
                {activePatientNotes.length === 0 ? (
                  <p className="text-xs text-[#B0BDCE]">No notes added yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {activePatientNotes.map((n) => (
                      <div
                        key={n.id}
                        className="rounded-lg border border-[#2A354D] bg-[#111827] p-3 space-y-1"
                      >
                        <div className="flex justify-between text-[11px] text-[#B0BDCE]">
                          <span>{n.authorName}</span>
                          <span className="font-mono">{n.createdAt.slice(0, 10)}</span>
                        </div>
                        <p className="text-xs leading-relaxed text-[#E8EDF5]">{n.note}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-4 rounded-xl border border-[#2A354D] bg-[#1A2235] p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Dumbbell className="h-4 w-4 text-[#00BFA5]" />
                  <h2 className="text-base font-semibold text-[#E8EDF5]">Prescribed Rehab Plan</h2>
                </div>
                {activePatientPlans.length === 0 ? (
                  <p className="text-xs text-[#B0BDCE]">No prescribed exercises yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {activePatientPlans.map((plan) => (
                      <div
                        key={plan.id}
                        className="rounded-lg border border-[#2A354D] bg-[#111827] p-3 space-y-1"
                      >
                        <div className="flex justify-between text-xs font-semibold text-[#E8EDF5]">
                          <span>{plan.title}</span>
                          <span className="font-mono text-[#00BFA5]">
                            {plan.sets}×{plan.reps} · {plan.prescribedSessionsPerWeek}x/wk
                          </span>
                        </div>
                        <p className="text-xs text-[#B0BDCE]">{plan.notes}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>

      {/* Therapist Note Modal */}
      {showNoteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleAddNote}
            className="w-full max-w-md rounded-2xl border border-[#2A354D] bg-[#1A2235] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#E8EDF5]">Add Clinical Note</h3>
              <button
                type="button"
                onClick={() => setShowNoteModal(false)}
                className="text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              rows={4}
              required
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Document posture observations, compensation cues, or progression notes..."
              className="w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5] focus:border-[#00BFA5] focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNoteModal(false)}
                className="rounded-lg border border-[#2A354D] px-4 py-2 text-xs text-[#B0BDCE] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#00BFA5] px-4 py-2 text-xs font-semibold text-[#0A0E1A] cursor-pointer"
              >
                Save Note
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Rehab Exercise Modal */}
      {showPlanModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleAssignPlan}
            className="w-full max-w-md rounded-2xl border border-[#2A354D] bg-[#1A2235] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#E8EDF5]">Assign Rehab Exercise</h3>
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-[#B0BDCE]">Exercise Title</label>
              <input
                type="text"
                required
                value={planTitle}
                onChange={(e) => setPlanTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#B0BDCE]">Reps per Set</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={planReps}
                  onChange={(e) => setPlanReps(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 font-mono text-sm text-[#E8EDF5]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B0BDCE]">Sessions / Week</label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={planWeekly}
                  onChange={(e) => setPlanWeekly(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 font-mono text-sm text-[#E8EDF5]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#B0BDCE]">Clinical Guidance Notes</label>
              <textarea
                rows={3}
                value={planNotes}
                onChange={(e) => setPlanNotes(e.target.value)}
                placeholder="Cue upright posture and controlled return..."
                className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="rounded-lg border border-[#2A354D] px-4 py-2 text-xs text-[#B0BDCE] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#00BFA5] px-4 py-2 text-xs font-semibold text-[#0A0E1A] cursor-pointer"
              >
                Prescribe Exercise
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
