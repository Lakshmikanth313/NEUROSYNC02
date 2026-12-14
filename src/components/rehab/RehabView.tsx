import React, { useMemo, useState } from 'react';
import {
  Activity,
  CalendarCheck,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  History,
  Image as ImageIcon,
  PlusCircle,
  X,
} from 'lucide-react';
import { DEFAULT_EXERCISES } from '../../data/exerciseCatalog';
import { useNeuroSyncState } from '../../hooks/useNeuroSyncState';
import { neurosyncStore } from '../../services/neurosyncStore';
import type { ExerciseDefinition } from '../../types/neurosync';
import { CameraPoseModal } from './CameraPoseModal';
import { PhotoRomModal } from './PhotoRomModal';

interface RehabViewProps {
  patientId: string;
  onOpenDailyCheckin: () => void;
  onOpenAssessments: () => void;
  onOpenHealthHistory: () => void;
  onOpenDoctorReports: () => void;
}

export const RehabView: React.FC<RehabViewProps> = ({
  patientId,
  onOpenDailyCheckin,
  onOpenAssessments,
  onOpenHealthHistory,
  onOpenDoctorReports,
}) => {
  const state = useNeuroSyncState();
  const profile = state.patientProfiles.find((p) => p.userId === patientId);
  const defaultSide: 'left' | 'right' = profile?.affectedSide === 'right' ? 'right' : 'left';

  const [manualModalExercise, setManualModalExercise] = useState<ExerciseDefinition | null>(null);
  const [cameraExercise, setCameraExercise] = useState<ExerciseDefinition | null>(null);
  const [photoExercise, setPhotoExercise] = useState<ExerciseDefinition | null>(null);

  const [repsInput, setRepsInput] = useState('10');
  const [durationInput, setDurationInput] = useState('300');
  const [painInput, setPainInput] = useState(2);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const prescribedPlans = useMemo(
    () => state.rehabPlans.filter((p) => p.patientId === patientId),
    [state.rehabPlans, patientId],
  );

  const recentSessions = useMemo(
    () =>
      state.exerciseSessions
        .filter((s) => s.patientId === patientId)
        .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
        .slice(0, 6),
    [state.exerciseSessions, patientId],
  );

  const openManualModal = (exercise: ExerciseDefinition) => {
    setManualModalExercise(exercise);
    setRepsInput(String(exercise.defaultReps));
    setDurationInput(String(exercise.defaultDurationSec));
    setPainInput(2);
  };

  const submitManualSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualModalExercise) return;
    const reps = Math.max(1, Number(repsInput) || manualModalExercise.defaultReps);
    const durationSec = Math.max(10, Number(durationInput) || manualModalExercise.defaultDurationSec);
    neurosyncStore.logExerciseSession({
      patientId,
      exerciseId: manualModalExercise.id,
      reps,
      durationSec,
      painLevel: painInput,
      fatigueLevel: 3,
      setsCompleted: manualModalExercise.defaultSets,
      stoppedEarly: painInput >= 8,
      stopReason: painInput >= 8 ? 'High pain reported during manual log' : null,
      trackedByCamera: false,
      repsCounted: reps,
      compensationFlag: false,
      completedAt: new Date().toISOString(),
    });
    setToastMsg(`Logged ${manualModalExercise.title} (${reps} reps).`);
    setManualModalExercise(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#E8EDF5]">Rehab &amp; Daily Tracking</h1>
        <p className="mt-1 text-sm text-[#B0BDCE]">
          Complete guided motion tracking, log exercises, and keep clinical reports up to date.
        </p>
      </div>

      {toastMsg && (
        <div className="flex items-center justify-between rounded-xl border border-[#00E676]/40 bg-[#00E676]/10 px-4 py-3 text-sm text-[#00E676]">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {toastMsg}
          </span>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Quick Actions */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={onOpenDailyCheckin}
          className="flex items-center gap-3 rounded-xl border border-[#2A354D] bg-[#1A2235] p-4 text-left hover:border-[#00BFA5] hover:bg-[#222D45] transition-colors cursor-pointer"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#00BFA5]/15 text-[#00BFA5]">
            <CalendarCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#E8EDF5]">Daily Check-In</p>
            <p className="text-xs text-[#B0BDCE]">Sleep, pain &amp; mood</p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenAssessments}
          className="flex items-center gap-3 rounded-xl border border-[#2A354D] bg-[#1A2235] p-4 text-left hover:border-[#00BFA5] hover:bg-[#222D45] transition-colors cursor-pointer"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0D9CFF]/15 text-[#0D9CFF]">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#E8EDF5]">Clinical Tests</p>
            <p className="text-xs text-[#B0BDCE]">Barthel, Berg, FMA-UE</p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenHealthHistory}
          className="flex items-center gap-3 rounded-xl border border-[#2A354D] bg-[#1A2235] p-4 text-left hover:border-[#00BFA5] hover:bg-[#222D45] transition-colors cursor-pointer"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#7C4DFF]/15 text-[#7C4DFF]">
            <History className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#E8EDF5]">Health History</p>
            <p className="text-xs text-[#B0BDCE]">30-day symptom trends</p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenDoctorReports}
          className="flex items-center gap-3 rounded-xl border border-[#2A354D] bg-[#1A2235] p-4 text-left hover:border-[#00BFA5] hover:bg-[#222D45] transition-colors cursor-pointer"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#FFAB00]/15 text-[#FFAB00]">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#E8EDF5]">Doctor Reports</p>
            <p className="text-xs text-[#B0BDCE]">Upload &amp; export PDF</p>
          </div>
        </button>
      </div>

      {/* Prescribed Rehab Plans */}
      {prescribedPlans.length > 0 && (
        <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#E8EDF5]">
              Prescribed Therapist Care Plan
            </h2>
            <span className="text-xs text-[#B0BDCE]">
              {prescribedPlans.length} active prescription(s)
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {prescribedPlans.map((plan) => (
              <div
                key={plan.id}
                className="rounded-lg border border-[#2A354D] bg-[#111827] p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#E8EDF5]">{plan.title}</h3>
                  <span className="font-mono text-xs text-[#00BFA5]">
                    {plan.sets} sets × {plan.reps} reps · {plan.prescribedSessionsPerWeek}x/wk
                  </span>
                </div>
                <p className="text-xs text-[#B0BDCE]">{plan.notes}</p>
                <p className="text-[11px] text-[#B0BDCE]/80">
                  Prescribed by {plan.updatedByName}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Exercise Library */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-[#E8EDF5]">Exercise Library</h2>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {DEFAULT_EXERCISES.map((ex) => (
            <div
              key={ex.id}
              className="flex flex-col justify-between rounded-xl border border-[#2A354D] bg-[#1A2235] p-5"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-[#B0BDCE]">
                  <span className="capitalize">
                    {ex.category} · {ex.difficulty}
                  </span>
                  <span className="font-mono">
                    {ex.defaultSets} × {ex.defaultReps}
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-semibold text-[#E8EDF5]">{ex.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#B0BDCE]">{ex.description}</p>
              </div>

              <div className="mt-5 space-y-2">
                {ex.supportsPoseTracking && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCameraExercise(ex)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#00BFA5] px-3 py-2 text-xs font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Track Camera
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhotoExercise(ex)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#7C4DFF]/60 bg-[#7C4DFF]/15 px-3 py-2 text-xs font-semibold text-[#E8EDF5] hover:bg-[#7C4DFF]/25 cursor-pointer"
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-[#7C4DFF]" />
                      Analyze Photo
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => openManualModal(ex)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-xs font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
                >
                  <PlusCircle className="h-3.5 w-3.5 text-[#00BFA5]" />
                  Log Manual Session
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Exercise Sessions */}
      <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-5">
        <div className="mb-3 flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#00BFA5]" />
          <h2 className="text-base font-semibold text-[#E8EDF5]">Recent Exercise Sessions</h2>
        </div>
        {recentSessions.length === 0 ? (
          <p className="text-sm text-[#B0BDCE]">No sessions logged yet.</p>
        ) : (
          <div className="divide-y divide-[#2A354D]">
            {recentSessions.map((sess) => {
              const exTitle =
                DEFAULT_EXERCISES.find((e) => e.id === sess.exerciseId)?.title ?? sess.exerciseId;
              return (
                <div
                  key={sess.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-[#E8EDF5]">{exTitle}</p>
                    <p className="text-xs text-[#B0BDCE]">
                      {new Date(sess.completedAt).toLocaleString()} ·{' '}
                      {sess.trackedByCamera ? 'Camera tracked' : 'Manual log'}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 font-mono text-xs tabular-nums text-[#E8EDF5]">
                    <span>{sess.reps} reps</span>
                    <span>{Math.round(sess.durationSec / 60)} min</span>
                    {sess.bestRomDeg != null && (
                      <span className="text-[#00BFA5]">ROM {Math.round(sess.bestRomDeg)}°</span>
                    )}
                    <span className={sess.painLevel >= 8 ? 'text-[#FF5252]' : 'text-[#B0BDCE]'}>
                      Pain {sess.painLevel}/10
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Manual Log Modal */}
      {manualModalExercise && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={submitManualSession}
            className="w-full max-w-md rounded-2xl border border-[#2A354D] bg-[#1A2235] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#E8EDF5]">
                Log {manualModalExercise.title}
              </h3>
              <button
                type="button"
                onClick={() => setManualModalExercise(null)}
                className="text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#B0BDCE]" htmlFor="manual-reps">
                  Reps Completed
                </label>
                <input
                  id="manual-reps"
                  type="number"
                  min={1}
                  max={200}
                  value={repsInput}
                  onChange={(e) => setRepsInput(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 font-mono text-sm text-[#E8EDF5] focus:border-[#00BFA5] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#B0BDCE]" htmlFor="manual-dur">
                  Duration (seconds)
                </label>
                <input
                  id="manual-dur"
                  type="number"
                  min={10}
                  max={7200}
                  value={durationInput}
                  onChange={(e) => setDurationInput(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 font-mono text-sm text-[#E8EDF5] focus:border-[#00BFA5] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#B0BDCE]">
                <span>Pain Level (0–10)</span>
                <span className="font-mono text-[#E8EDF5]">{painInput} / 10</span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                value={painInput}
                onChange={(e) => setPainInput(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#00BFA5]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setManualModalExercise(null)}
                className="rounded-lg border border-[#2A354D] px-4 py-2 text-xs font-medium text-[#B0BDCE] hover:text-[#E8EDF5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#00BFA5] px-4 py-2 text-xs font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] cursor-pointer"
              >
                Save Session
              </button>
            </div>
          </form>
        </div>
      )}

      {cameraExercise && (
        <CameraPoseModal
          patientId={patientId}
          exercise={cameraExercise}
          defaultSide={defaultSide}
          onClose={() => setCameraExercise(null)}
        />
      )}

      {photoExercise && (
        <PhotoRomModal
          patientId={patientId}
          exercise={photoExercise}
          defaultSide={defaultSide}
          onClose={() => setPhotoExercise(null)}
        />
      )}
    </div>
  );
};
