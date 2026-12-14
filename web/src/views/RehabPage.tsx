import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Dumbbell, FileText, History, NotebookPen } from 'lucide-react';
import { useAuth } from '../auth/useAuth';
import { getSupabaseClient } from '../lib/supabase';

const EXERCISES = [
  {
    id: 'ex_shoulder_reach',
    title: 'Guided Shoulder Reach',
    category: 'Motor',
    description: 'Slowly raise your affected arm forward to shoulder height and lower with control.',
    sets: 3,
    reps: 10,
    durationSec: 300,
  },
  {
    id: 'ex_grip_squeeze',
    title: 'Hand Grip & Release',
    category: 'Motor',
    description: 'Squeeze a soft ball or towel for 3 seconds, then open fingers wide.',
    sets: 3,
    reps: 12,
    durationSec: 240,
  },
  {
    id: 'ex_seated_march',
    title: 'Seated Knee Lift',
    category: 'Motor',
    description: 'While seated upright, alternate lifting each knee 10 cm off the floor.',
    sets: 3,
    reps: 15,
    durationSec: 360,
  },
] as const;
const inputClass =
  'min-h-11 w-full rounded-xl border border-white/15 bg-slate-950/70 px-4 py-2.5 text-base text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300';

export default function RehabPage() {
  const { user, consent } = useAuth();
  const [selectedExercise, setSelectedExercise] = useState<(typeof EXERCISES)[number] | null>(null);
  const [sets, setSets] = useState('3');
  const [reps, setReps] = useState('10');
  const [pain, setPain] = useState('1');
  const [fatigue, setFatigue] = useState('1');
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const openExercise = (exercise: (typeof EXERCISES)[number]) => {
    setSelectedExercise(exercise);
    setSets(String(exercise.sets));
    setReps(String(exercise.reps));
    setPain('1');
    setFatigue('1');
    setMessage(null);
    setError(null);
  };

  const saveSession = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedExercise || !user) return;
    const setsValue = Number(sets);
    const repsValue = Number(reps);
    const painValue = Number(pain);
    const fatigueValue = Number(fatigue);
    if (
      !Number.isInteger(setsValue) || setsValue < 1 ||
      !Number.isInteger(repsValue) || repsValue < 1 ||
      !Number.isInteger(painValue) || painValue < 1 || painValue > 10 ||
      !Number.isInteger(fatigueValue) || fatigueValue < 1 || fatigueValue > 10
    ) {
      setError('Enter valid sets, reps, pain, and fatigue values.');
      return;
    }

    setIsSaving(true);
    setError(null);
    setMessage(null);
    try {
      const { error: saveError } = await getSupabaseClient()
        .from('exercise_sessions')
        .insert({
          patient_id: user.id,
          exercise_id: selectedExercise.id,
          reps: repsValue,
          duration_sec: selectedExercise.durationSec,
          pain_level: painValue,
          completed_at: new Date().toISOString(),
          sets_completed: setsValue,
          stopped_early: false,
          fatigue_level: fatigueValue,
          tracked_by_camera: false,
          reps_counted: repsValue,
          compensation_flag: false,
        });
      if (saveError) throw saveError;
      setMessage(`${selectedExercise.title} session saved.`);
      setSelectedExercise(null);
    } catch (saveFailure) {
      console.error('Could not save exercise session:', saveFailure);
      setError('Could not save the exercise session. Check your connection and try again.');
    } finally {
      setIsSaving(false);
    }
  };

  if (!consent?.health_data) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-4 px-5">
        <section className="glass-card space-y-4 p-6">
          <h1 className="text-2xl font-bold text-white">Health-data processing is off</h1>
          <p className="text-slate-300">Enable health-data processing in Care &amp; Privacy to log rehabilitation sessions.</p>
          <Link className="btn-primary min-h-11" to="/patient/profile">Open Care &amp; Privacy</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl space-y-5 px-4 py-6 sm:px-6">
      <header>
        <p className="text-sm font-bold uppercase tracking-[0.25em] text-teal-200">NeuroSync · Patient</p>
        <h1 className="mt-2 text-3xl font-bold text-white">Rehab &amp; Exercises</h1>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link className="btn-primary min-h-16" to="/patient/check-in">
          <NotebookPen aria-hidden="true" className="mr-2 h-5 w-5" />Daily Check-In
        </Link>
        <Link className="btn-secondary min-h-16" to="/patient/assessments">
          <Dumbbell aria-hidden="true" className="mr-2 h-5 w-5" />Clinical Tests
        </Link>
        <Link className="btn-secondary min-h-16" to="/patient/health-history">
          <History aria-hidden="true" className="mr-2 h-5 w-5" />Health History
        </Link>
        <Link className="btn-secondary min-h-16" to="/patient/doctor-reports">
          <FileText aria-hidden="true" className="mr-2 h-5 w-5" />Doctor Reports
        </Link>
      </section>

      {message && <p role="status" className="rounded-xl border border-teal-300/30 bg-teal-950/30 p-4 text-teal-100">{message}</p>}
      {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/30 p-4 text-rose-100">{error}</p>}

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-white">Daily Exercise Library</h2>
        <p className="text-sm text-slate-300">Tap an exercise to log sets, reps, pain, and fatigue.</p>
        {EXERCISES.map((exercise) => (
          <article key={exercise.id} className="glass-card space-y-3 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="badge-teal">{exercise.category}</span>
                <h3 className="mt-3 text-lg font-bold text-white">{exercise.title}</h3>
                <p className="mt-1 text-sm text-slate-300">{exercise.description}</p>
              </div>
              <p className="text-sm text-slate-400">{exercise.sets} sets • {exercise.reps} reps • {Math.ceil(exercise.durationSec / 60)} min</p>
            </div>
            <button className="btn-primary min-h-11" onClick={() => openExercise(exercise)}>Log exercise</button>
          </article>
        ))}
      </section>

      {selectedExercise && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="exercise-dialog-title">
          <form className="glass-card w-full max-w-md space-y-4 p-6" onSubmit={(event) => void saveSession(event)}>
            <h2 id="exercise-dialog-title" className="text-xl font-bold text-white">Log: {selectedExercise.title}</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-sm text-slate-300">Sets<input className={inputClass} type="number" min="1" value={sets} onChange={(event) => setSets(event.target.value)} /></label>
              <label className="space-y-1 text-sm text-slate-300">Reps<input className={inputClass} type="number" min="1" value={reps} onChange={(event) => setReps(event.target.value)} /></label>
              <label className="space-y-1 text-sm text-slate-300">Pain (1–10)<input className={inputClass} type="number" min="1" max="10" value={pain} onChange={(event) => setPain(event.target.value)} /></label>
              <label className="space-y-1 text-sm text-slate-300">Fatigue (1–10)<input className={inputClass} type="number" min="1" max="10" value={fatigue} onChange={(event) => setFatigue(event.target.value)} /></label>
            </div>
            <div className="flex gap-3">
              <button className="btn-primary min-h-11 flex-1" type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save session'}</button>
              <button className="btn-secondary min-h-11 flex-1" type="button" onClick={() => setSelectedExercise(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
