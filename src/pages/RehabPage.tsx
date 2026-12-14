import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  CheckCircle2,
  FileText,
  History,
  PlusCircle,
  X,
} from 'lucide-react';
import { Layout } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { DEFAULT_EXERCISES, type ExerciseDefinition, exerciseDisplayName } from '../data/exerciseCatalog';
import { usePatientDashboardQueries } from '../hooks/usePatientData';
import { usePatientRealtime } from '../hooks/usePatientRealtime';
import { formatHumanError, refreshRecoveryIndex, requireSupabase } from '../lib/supabase';
import type { RehabPlanCompletionRow } from '../types/database';

export const RehabPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const realtimeStatus = usePatientRealtime(user?.id);
  const { plansQuery, sessionsQuery } = usePatientDashboardQueries(user?.id);

  const todayStr = new Date().toISOString().slice(0, 10);

  const completionsQuery = useQuery({
    queryKey: ['patient', user?.id, 'rehab_plan_completions', todayStr],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const client = requireSupabase();
      const { data, error } = await client
        .from('rehab_plan_completions')
        .select('id, patient_id, rehab_plan_id, plan_date, completed_at, created_at')
        .eq('patient_id', user!.id)
        .eq('plan_date', todayStr);
      if (error) throw new Error(formatHumanError(error));
      return (data ?? []) as RehabPlanCompletionRow[];
    },
  });

  const [modalExercise, setModalExercise] = useState<ExerciseDefinition | null>(null);
  const [setsInput, setSetsInput] = useState('3');
  const [repsInput, setRepsInput] = useState('10');
  const [durationInput, setDurationInput] = useState('300');
  const [painInput, setPainInput] = useState(2);
  const [fatigueInput, setFatigueInput] = useState(3);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const toggleCompletionMutation = useMutation({
    mutationFn: async (params: { planId: string; completionId?: string }) => {
      if (!user) throw new Error('Sign in required.');
      const client = requireSupabase();
      if (params.completionId) {
        const { error } = await client
          .from('rehab_plan_completions')
          .delete()
          .eq('id', params.completionId);
        if (error) throw new Error(formatHumanError(error));
      } else {
        const { error } = await client.from('rehab_plan_completions').insert({
          patient_id: user.id,
          rehab_plan_id: params.planId,
          plan_date: todayStr,
          completed_at: new Date().toISOString(),
        });
        if (error) throw new Error(formatHumanError(error));
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['patient', user?.id, 'rehab_plan_completions', todayStr],
      });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update checklist.');
    },
  });

  const logSessionMutation = useMutation({
    mutationFn: async () => {
      if (!user || !modalExercise) throw new Error('Select an exercise first.');
      const sets = Math.max(1, Number(setsInput) || modalExercise.defaultSets);
      const reps = Math.max(1, Number(repsInput) || modalExercise.defaultReps);
      const durationSec = Math.max(10, Number(durationInput) || modalExercise.defaultDurationSec);

      const client = requireSupabase();
      const { error } = await client.from('exercise_sessions').insert({
        patient_id: user.id,
        exercise_id: modalExercise.id,
        sets_completed: sets,
        reps,
        duration_sec: durationSec,
        pain_level: painInput,
        fatigue_level: fatigueInput,
        stopped_early: painInput >= 8,
        stop_reason: painInput >= 8 ? 'Pain level 8+ reported during exercise' : null,
        tracked_by_camera: false,
        reps_counted: reps,
        compensation_flag: false,
        completed_at: new Date().toISOString(),
      });
      if (error) throw new Error(formatHumanError(error));
      return await refreshRecoveryIndex(client, user.id);
    },
    onSuccess: (recoveryWarning) => {
      setFeedback(
        `Logged ${modalExercise?.title ?? 'exercise'} session.${recoveryWarning ? ` ${recoveryWarning}` : ''}`,
      );
      setErrorMsg(null);
      setModalExercise(null);
      void queryClient.invalidateQueries({ queryKey: ['patient', user?.id, 'exercise_sessions'] });
      void queryClient.invalidateQueries({ queryKey: ['patient', user?.id, 'recovery_index'] });
      void queryClient.invalidateQueries({ queryKey: ['patient', user?.id, 'alerts'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to log session.');
    },
  });

  const activePlans = useMemo(
    () => (plansQuery.data ?? []).filter((p) => p.active !== false),
    [plansQuery.data],
  );
  const completionsByPlan = useMemo(() => {
    const map = new Map<string, RehabPlanCompletionRow>();
    (completionsQuery.data ?? []).forEach((c) => map.set(c.rehab_plan_id, c));
    return map;
  }, [completionsQuery.data]);

  const recentSessions = (sessionsQuery.data ?? []).slice(0, 8);

  const openModal = (ex: ExerciseDefinition) => {
    setModalExercise(ex);
    setSetsInput(String(ex.defaultSets));
    setRepsInput(String(ex.defaultReps));
    setDurationInput(String(ex.defaultDurationSec));
    setPainInput(2);
    setFatigueInput(3);
    setErrorMsg(null);
  };

  return (
    <Layout realtimeStatus={realtimeStatus}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#E8EDF5]">Rehab &amp; Exercises</h1>
            <p className="mt-1 text-sm text-[#B0BDCE]">
              Follow your prescribed care plan, log sessions, or launch camera range-of-motion tracking.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link to="/rehab/history" className="ns-btn-secondary ns-touch-target text-xs">
              <History className="h-4 w-4 text-[#7C4DFF]" />
              Health History
            </Link>
            <Link to="/rehab/reports" className="ns-btn-secondary ns-touch-target text-xs">
              <FileText className="h-4 w-4 text-[#FFAB00]" />
              Doctor Reports
            </Link>
            <Link to="/rehab/camera" className="ns-btn-primary ns-touch-target text-xs">
              <Camera className="h-4 w-4" />
              Camera ROM
            </Link>
          </div>
        </div>

        {feedback && (
          <div className="flex items-center justify-between rounded-xl border border-[#00E676]/40 bg-[#00E676]/10 px-4 py-3 text-xs text-[#00E676]">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              {feedback}
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-[#FF5252]/40 bg-[#FF5252]/10 px-4 py-3 text-xs text-[#FF8A8A]"
          >
            {errorMsg}
          </div>
        )}

        {/* Assigned Plan Checklist */}
        <div className="ns-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#E8EDF5]">
              Assigned Rehab Plan ({todayStr})
            </h2>
            <span className="text-xs text-[#B0BDCE]">{activePlans.length} assigned</span>
          </div>

          {plansQuery.isLoading ? (
            <p className="text-xs text-[#B0BDCE]">Loading assigned plan...</p>
          ) : activePlans.length === 0 ? (
            <p className="text-xs text-[#B0BDCE]">
              No therapist-assigned rehab plan yet. Choose any exercise from the library below.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {activePlans.map((plan) => {
                const completion = completionsByPlan.get(plan.id);
                return (
                  <label
                    key={plan.id}
                    className="flex items-start gap-3 rounded-xl border border-[#2A354D] bg-[#111827] p-4 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(completion)}
                      disabled={toggleCompletionMutation.isPending}
                      onChange={() =>
                        toggleCompletionMutation.mutate({
                          planId: plan.id,
                          completionId: completion?.id,
                        })
                      }
                      className="mt-1 h-5 w-5 shrink-0 accent-[#00BFA5]"
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#E8EDF5]">{plan.title}</span>
                        <span className="font-mono text-xs text-[#00BFA5]">
                          {plan.sets ?? 3}×{plan.reps ?? 10} ·{' '}
                          {plan.prescribed_sessions_per_week ?? 3}x/wk
                        </span>
                      </div>
                      {plan.notes && (
                        <p className="mt-1 text-xs text-[#B0BDCE]">{plan.notes}</p>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Exercise Library */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {DEFAULT_EXERCISES.map((ex) => (
            <div key={ex.id} className="ns-card p-5 flex flex-col justify-between space-y-4">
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
                <p className="mt-1 text-sm text-[#B0BDCE]">{ex.description}</p>
              </div>

              <div className="space-y-2">
                {ex.supportsPoseTracking && (
                  <Link
                    to={`/rehab/camera?exercise=${ex.id}`}
                    className="ns-btn-primary ns-touch-target w-full text-xs"
                  >
                    <Camera className="h-4 w-4" />
                    Track Camera / Photo ROM
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => openModal(ex)}
                  className="ns-btn-secondary ns-touch-target w-full text-xs"
                >
                  <PlusCircle className="h-4 w-4 text-[#00BFA5]" />
                  Log Exercise Session
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Recent Sessions */}
        <div className="ns-card p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#E8EDF5]">Recent Exercise Sessions</h2>
          {recentSessions.length === 0 ? (
            <p className="text-sm text-[#B0BDCE]">No exercise sessions logged yet.</p>
          ) : (
            <div className="divide-y divide-[#2A354D]">
              {recentSessions.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-[#E8EDF5]">{exerciseDisplayName(s.exercise_id)}</p>
                    <p className="text-xs text-[#B0BDCE]">
                      {new Date(s.completed_at).toLocaleString()} ·{' '}
                      {s.tracked_by_camera ? 'Camera ROM' : 'Manual log'}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 font-mono text-xs text-[#E8EDF5]">
                    <span>
                      {s.sets_completed ?? 1}×{s.reps}
                    </span>
                    <span>{Math.round(s.duration_sec / 60)}m</span>
                    {s.best_rom_deg != null && (
                      <span className="text-[#00BFA5]">{Math.round(s.best_rom_deg)}°</span>
                    )}
                    <span className={s.pain_level >= 8 ? 'text-[#FF5252]' : 'text-[#B0BDCE]'}>
                      Pain {s.pain_level}/10
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Log Session Modal */}
      {modalExercise && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!logSessionMutation.isPending) logSessionMutation.mutate();
            }}
            className="w-full max-w-md ns-card p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#E8EDF5]">Log {modalExercise.title}</h3>
              <button
                type="button"
                onClick={() => setModalExercise(null)}
                aria-label="Close session modal"
                className="ns-touch-target flex items-center justify-center text-[#B0BDCE] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="sess-sets" className="block text-xs text-[#B0BDCE]">
                  Sets
                </label>
                <input
                  id="sess-sets"
                  type="number"
                  min={1}
                  max={20}
                  value={setsInput}
                  onChange={(e) => setSetsInput(e.target.value)}
                  className="ns-input ns-touch-target mt-1 font-mono"
                />
              </div>
              <div>
                <label htmlFor="sess-reps" className="block text-xs text-[#B0BDCE]">
                  Reps
                </label>
                <input
                  id="sess-reps"
                  type="number"
                  min={1}
                  max={200}
                  value={repsInput}
                  onChange={(e) => setRepsInput(e.target.value)}
                  className="ns-input ns-touch-target mt-1 font-mono"
                />
              </div>
              <div>
                <label htmlFor="sess-dur" className="block text-xs text-[#B0BDCE]">
                  Seconds
                </label>
                <input
                  id="sess-dur"
                  type="number"
                  min={10}
                  max={7200}
                  value={durationInput}
                  onChange={(e) => setDurationInput(e.target.value)}
                  className="ns-input ns-touch-target mt-1 font-mono"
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
                className="mt-1 w-full min-h-[44px] accent-[#FF5252]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#B0BDCE]">
                <span>Fatigue Level (1–10)</span>
                <span className="font-mono text-[#E8EDF5]">{fatigueInput} / 10</span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={fatigueInput}
                onChange={(e) => setFatigueInput(Number(e.target.value))}
                className="mt-1 w-full min-h-[44px] accent-[#00BFA5]"
              />
            </div>

            {painInput >= 8 && (
              <p className="rounded-xl border border-[#FF5252]/40 bg-[#FF5252]/10 p-3 text-xs text-[#FF8A8A]">
                Pain 8+ stops the session early for safety and sends a care team alert.
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalExercise(null)}
                className="ns-btn-secondary ns-touch-target text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={logSessionMutation.isPending}
                className="ns-btn-primary ns-touch-target text-xs"
              >
                {logSessionMutation.isPending ? 'Saving...' : 'Save Session'}
              </button>
            </div>
          </form>
        </div>
      )}
    </Layout>
  );
};
