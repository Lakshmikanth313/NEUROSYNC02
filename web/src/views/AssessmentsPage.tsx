import { ClipboardCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

const SCALES = [
  {
    key: 'barthel',
    title: 'Barthel Index',
    detail: 'Daily living independence',
    score: '0 to 100',
    mcid: 'MCID +10',
    style: 'btn-primary',
  },
  {
    key: 'berg',
    title: 'Berg Balance Scale',
    detail: 'Balance • 14 items',
    score: '0 to 56',
    mcid: 'MCID +5',
    style: 'btn-secondary',
  },
  {
    key: 'fma_ue',
    title: 'Fugl-Meyer Upper Extremity',
    detail: 'Motor recovery • 33 items',
    score: '0 to 66',
    mcid: 'MCID +5',
    style: 'btn-secondary',
  },
] as const;

export default function AssessmentsPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl space-y-5 px-4 py-6 sm:px-6">
      <header className="space-y-2">
        <p className="text-sm font-bold uppercase tracking-[0.25em] text-teal-200">NeuroSync · Patient</p>
        <h1 className="text-3xl font-bold text-white">Clinical Assessments</h1>
        <p className="text-base text-slate-300">
          Choose a published assessment. These tests should be administered or supervised by a qualified clinician.
        </p>
      </header>

      <section className="grid gap-4">
        {SCALES.map((scale) => (
          <article key={scale.key} className="glass-card space-y-4 p-5 sm:p-6">
            <div className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-teal-300/10 text-teal-200">
                <ClipboardCheck aria-hidden="true" className="h-6 w-6" />
              </span>
              <div>
                <h2 className="text-xl font-bold text-white">{scale.title}</h2>
                <p className="mt-1 text-sm text-slate-300">{scale.detail}</p>
                <p className="mt-2 text-sm text-slate-400">{scale.score} • {scale.mcid}</p>
              </div>
            </div>
            <Link className={`${scale.style} min-h-12 w-full`} to={`/patient/assessments/${scale.key}`}>
              Open {scale.title}
            </Link>
          </article>
        ))}
      </section>

      <p className="text-sm text-amber-200">
        Scores are estimates and not a substitute for medical advice.
      </p>
    </main>
  );
}
