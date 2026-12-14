import { useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { getSupabaseClient } from '../lib/supabase';

const SCALE_CONFIG = {
  barthel: {
    title: 'Barthel Index',
    maxScore: 100,
    items: ['Feeding', 'Bathing', 'Personal grooming', 'Dressing', 'Toilet use'],
  },
  berg: {
    title: 'Berg Balance Scale',
    maxScore: 56,
    items: ['Sitting to standing', 'Standing unsupported', 'Sit unsupported', 'Stand to sit', 'Transfers'],
  },
  fma_ue: {
    title: 'Fugl-Meyer Upper Extremity',
    maxScore: 66,
    items: ['Shoulder flexion', 'Elbow flexion', 'Forearm pronation', 'Wrist extension', 'Finger extension'],
  },
} as const;

type ScaleKey = keyof typeof SCALE_CONFIG;
const inputClass =
  'min-h-11 w-full rounded-xl border border-white/15 bg-slate-950/70 px-4 py-2.5 text-base text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300';

export default function AssessmentScalePage() {
  const { scaleKey } = useParams();
  const { user, consent } = useAuth();
  const scale = SCALE_CONFIG[(scaleKey ?? '') as ScaleKey];
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [performedBy, setPerformedBy] = useState<'self' | 'therapist'>('self');
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const total = useMemo(
    () => Object.values(answers).reduce((sum, value) => sum + value, 0),
    [answers],
  );

  if (!scale) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl items-center px-5">
        <section className="glass-card w-full space-y-4 p-6">
          <h1 className="text-2xl font-bold text-white">Assessment unavailable</h1>
          <Link className="btn-primary min-h-11" to="/patient/assessments">Back to assessments</Link>
        </section>
      </main>
    );
  }

  if (!consent?.health_data) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl items-center px-5">
        <section className="glass-card w-full space-y-4 p-6">
          <h1 className="text-2xl font-bold text-white">Health-data processing is off</h1>
          <p className="text-slate-300">Enable health-data processing in Care &amp; Privacy before saving an assessment.</p>
          <Link className="btn-primary min-h-11" to="/patient/profile">Open Care &amp; Privacy</Link>
        </section>
      </main>
    );
  }

  const saveAssessment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    if (Object.keys(answers).length !== scale.items.length) {
      setError('Answer every item before saving.');
      return;
    }
    setIsSaving(true);
    setError(null);
    setMessage(null);
    try {
      const { error: saveError } = await getSupabaseClient()
        .from('clinical_assessments')
        .insert({
          patient_id: user.id,
          scale: scaleKey as ScaleKey,
          type: 'baseline',
          total_score: total,
          item_scores: answers,
          performed_by: performedBy,
          assessed_at: new Date().toISOString(),
          server_validated: false,
          mcid_reached: false,
        });
      if (saveError) throw saveError;
      setMessage(`${scale.title} saved.`);
    } catch (saveFailure) {
      console.error('Could not save clinical assessment:', saveFailure);
      setError('Could not save the assessment. Check your connection and try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl space-y-5 px-4 py-6 sm:px-6">
      <header>
        <Link className="text-sm font-bold text-teal-200" to="/patient/assessments">← Back to assessments</Link>
        <h1 className="mt-3 text-3xl font-bold text-white">{scale.title}</h1>
        <p className="mt-2 text-sm text-slate-300">This browser assessment is for supervised testing. Use the official clinical worksheet for real patient care.</p>
      </header>

      {message && <p role="status" className="rounded-xl border border-teal-300/30 bg-teal-950/30 p-4 text-teal-100">{message}</p>}
      {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/30 p-4 text-rose-100">{error}</p>}

      <form className="glass-card space-y-5 p-5 sm:p-6" onSubmit={(event) => void saveAssessment(event)}>
        <label className="block space-y-2 text-sm font-semibold text-slate-200">
          Performed by
          <select className={inputClass} value={performedBy} onChange={(event) => setPerformedBy(event.target.value as 'self' | 'therapist')}>
            <option value="self">Self</option>
            <option value="therapist">Therapist</option>
          </select>
        </label>

        {scale.items.map((item, index) => (
          <fieldset key={item} className="space-y-3 rounded-xl border border-white/10 bg-slate-950/30 p-4">
            <legend className="px-1 text-base font-bold text-white">{index + 1}. {item}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { label: 'Unable / dependent', value: 0 },
                { label: 'Needs help', value: 1 },
                { label: 'Independent', value: 2 },
              ].map((option) => (
                <label key={option.label} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-white/10 px-3 text-sm text-slate-200">
                  <input
                    type="radio"
                    name={item}
                    checked={answers[item] === option.value}
                    onChange={() => setAnswers((current) => ({ ...current, [item]: option.value }))}
                    className="accent-teal-300"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>
        ))}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-teal-950/30 p-4">
          <p className="text-sm text-slate-300">Browser score preview</p>
          <p className="text-2xl font-bold text-teal-100">{total} / {scale.maxScore}</p>
        </div>
        <button className="btn-primary min-h-11 w-full" type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save assessment'}</button>
      </form>
    </main>
  );
}
