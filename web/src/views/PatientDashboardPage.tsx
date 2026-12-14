import { lazy, Suspense, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import {
  usePatientDashboard,
  type ClinicalAssessment,
  type PatientDashboardData,
} from '../hooks/usePatientDashboard';
import type { Json } from '../lib/database.types';
import type { RomPoint, ScorePoint, SessionPoint } from '../components/PatientDashboardCharts';
import { friendlyAuthError } from '../auth/errors';

const PatientDashboardCharts = lazy(() =>
  import('../components/PatientDashboardCharts').then((module) => ({
    default: module.PatientDashboardCharts,
  })),
);

const DOMAIN_NAMES = [
  ['motor', 'Motor'],
  ['balance_mobility', 'Balance / Mobility'],
  ['daily_living', 'Daily Living'],
  ['cognitive_focus', 'Cognitive / Focus'],
] as const;

const SCALE_NAMES: Record<ClinicalAssessment['scale'], string> = {
  barthel: 'Barthel',
  berg: 'Berg',
  fma_ue: 'FMA-UE',
};

const MCID_THRESHOLDS: Record<ClinicalAssessment['scale'], number> = {
  barthel: 10,
  berg: 5,
  fma_ue: 5,
};

function jsonObject(value: Json | undefined): Record<string, Json | undefined> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value;
}

function jsonNumber(value: Json | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function labelExercise(exerciseId: string): string {
  return exerciseId
    .replace(/^ex_/, '')
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getDomainScores(data: PatientDashboardData): ScorePoint[] {
  const domainScores = jsonObject(data.recoveryIndex?.domain_scores);
  if (!domainScores) return [];

  return DOMAIN_NAMES.flatMap(([key, label]) => {
    const domain = jsonObject(domainScores[key]);
    if (domain?.available !== true) return [];
    const value = jsonNumber(domain.display_value);
    return value === null ? [] : [{ label, score: Math.round(value) }];
  });
}

function getRecoveryHistory(data: PatientDashboardData): ScorePoint[] {
  const points = data.recoveryHistory.flatMap((entry, index) => {
    if (entry.overall_recovery_index === null) return [];
    const label = index === 0
      ? 'Baseline'
      : new Date(entry.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return [{ label, score: Math.round(entry.overall_recovery_index) }];
  });

  if (points.length > 0) return points;
  const current = data.recoveryIndex?.overall_recovery_index;
  return current === null || current === undefined
    ? []
    : [{ label: 'Latest', score: Math.round(current) }];
}

function getSessionConsistency(data: PatientDashboardData): SessionPoint[] {
  const counts = new Map<string, number>();
  for (const session of data.exerciseSessions) {
    const completedAt = new Date(session.completed_at);
    if (Number.isNaN(completedAt.getTime())) continue;
    const key = localDateKey(completedAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - index));
    const key = localDateKey(date);
    return {
      day: date.toLocaleDateString(undefined, { weekday: 'short' }),
      sessions: counts.get(key) ?? 0,
    };
  });
}

function getStreak(data: PatientDashboardData): number {
  const sessionDays = new Set(
    data.exerciseSessions.flatMap((session) => {
      const completedAt = new Date(session.completed_at);
      return Number.isNaN(completedAt.getTime()) ? [] : [localDateKey(completedAt)];
    }),
  );

  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  if (!sessionDays.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);

  let streak = 0;
  while (sessionDays.has(localDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function getRomPoints(data: PatientDashboardData): RomPoint[] {
  const measurements = new Map<string, { total: number; count: number }>();
  for (const measurement of data.romMeasurements) {
    const angle = measurement.best_angle_deg ?? measurement.avg_angle_deg;
    if (angle === null || !Number.isFinite(angle)) continue;
    const current = measurements.get(measurement.exercise_id) ?? { total: 0, count: 0 };
    current.total += angle;
    current.count += 1;
    measurements.set(measurement.exercise_id, current);
  }

  return Array.from(measurements, ([exerciseId, value]) => ({
    exercise: labelExercise(exerciseId),
    angle: Math.round(value.total / value.count),
    measurements: value.count,
  }));
}

function getLatestMcidAssessments(data: PatientDashboardData): Array<{
  label: string;
  change: number | null;
}> {
  const latestByScale = new Map<ClinicalAssessment['scale'], ClinicalAssessment>();
  const verified = data.assessments.filter((assessment) => assessment.server_validated);

  for (const assessment of verified) {
    const existing = latestByScale.get(assessment.scale);
    if (!existing || assessment.assessed_at >= existing.assessed_at) {
      latestByScale.set(assessment.scale, assessment);
    }
  }

  return Array.from(latestByScale.entries()).flatMap(([scale, latest]) => {
    if (!latest.mcid_reached) return [];
    const baseline = verified.find((assessment) => (
      assessment.scale === scale && assessment.type === 'baseline'
    ));
    const change = baseline ? latest.total_score - baseline.total_score : null;
    const changeLabel = change === null ? '' : ` ${change > 0 ? '+' : ''}${change}`;
    return [{
      label: `${SCALE_NAMES[scale]} MCID${changeLabel} (threshold +${MCID_THRESHOLDS[scale]})`,
      change,
    }];
  });
}

function getSuggestions(value: Json): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function LoadingPanel() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl items-center justify-center px-5">
      <p role="status" className="text-lg text-teal-100">Loading your saved recovery records…</p>
    </main>
  );
}

function EmptyState({ message }: { message: string }) {
  return <p className="rounded-xl bg-slate-950/40 p-4 text-base text-slate-300">{message}</p>;
}

export default function PatientDashboardPage() {
  const navigate = useNavigate();
  const { user, profile, consent, signOut } = useAuth();
  const { data, error, isLoading, liveStatus, reload } = usePatientDashboard(
    user?.id ?? '',
    consent?.health_data ?? false,
  );
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const chartData = useMemo(() => {
    if (!data) return null;
    return {
      domains: getDomainScores(data),
      recovery: getRecoveryHistory(data),
      sessions: getSessionConsistency(data),
      rom: getRomPoints(data),
      streak: getStreak(data),
      mcid: getLatestMcidAssessments(data),
    };
  }, [data]);

  if (!consent?.health_data) {
    return (
      <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-5 px-5 py-10">
        <section className="glass-card space-y-4 p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-white">Health-data processing is off</h1>
          <p className="text-base text-slate-300">The existing database policies do not allow health records to load while this setting is disabled.</p>
          <button className="btn-primary min-h-11" onClick={() => navigate('/consent')}>Review privacy choices</button>
        </section>
      </main>
    );
  }

  if (isLoading && !data) return <LoadingPanel />;
  if (!data && error) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-4 px-5 text-center">
        <h1 className="text-2xl font-bold text-white">Dashboard unavailable</h1>
        <p role="alert" className="text-base text-rose-200">{error}</p>
        <button className="btn-primary min-h-11" onClick={() => void reload()}>Try again</button>
      </main>
    );
  }
  if (!data || !chartData) return <LoadingPanel />;

  const recoveryScore = data.recoveryIndex?.overall_recovery_index;
  const noRecoveryInputs = recoveryScore === null
    && data.dailyLogs.length === 0
    && data.assessments.length === 0
    && data.exerciseSessions.length === 0;
  const recoverySummary = data.recoveryIndex?.rule_summary || 'Not enough data yet';
  const missingChecklist = [
    { label: 'Daily check-ins', complete: data.dailyLogs.length > 0 },
    { label: 'Barthel assessment', complete: data.assessments.some((assessment) => assessment.scale === 'barthel' && assessment.server_validated) },
    { label: 'Berg assessment', complete: data.assessments.some((assessment) => assessment.scale === 'berg' && assessment.server_validated) },
    { label: 'FMA-UE assessment', complete: data.assessments.some((assessment) => assessment.scale === 'fma_ue' && assessment.server_validated) },
    { label: 'Rehabilitation sessions', complete: data.exerciseSessions.length > 0 },
    { label: 'Recovery analysis consent', complete: consent.analysis },
  ];
  const isPartial = Boolean(
    data.recoveryIndex?.partial_data || missingChecklist.some((item) => !item.complete),
  );
  const suggestions = getSuggestions(data.recoveryIndex?.suggestions ?? []);
  const mcidBadges = chartData.mcid;
  const displayName = profile?.full_name || 'Patient';
  const liveLabel = liveStatus === 'live'
    ? 'Live'
    : liveStatus === 'paused' ? 'Paused' : liveStatus === 'connecting' ? 'Connecting…' : 'Reconnecting…';

  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.25em] text-teal-200">NeuroSync · Patient</p>
          <h1 className="mt-2 text-3xl font-bold text-white">Recovery dashboard</h1>
          <p className="mt-1 text-base text-slate-300">Welcome, {displayName}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primary min-h-11" onClick={() => navigate('/patient/check-in')}>Daily check-in</button>
          <span className="inline-flex min-h-11 items-center gap-2 rounded-full border border-teal-300/30 bg-teal-950/40 px-4 text-base font-semibold text-teal-100" role="status" aria-live="polite">
            <span className={liveStatus === 'live' ? 'pulse-dot' : 'h-2 w-2 rounded-full bg-amber-300'} aria-hidden="true" />
            {liveLabel}
          </span>
          <button className="btn-secondary min-h-11" onClick={() => navigate('/consent')}>Privacy choices</button>
          <button
            className="btn-secondary min-h-11"
            onClick={() => {
              setLogoutError(null);
              void signOut()
                .then(() => navigate('/login', { replace: true }))
                .catch((logoutFailure: unknown) => setLogoutError(friendlyAuthError(logoutFailure, 'Could not sign out. Please try again.')));
            }}
          >
            Sign out
          </button>
        </div>
      </header>

      {logoutError && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-950/30 p-3 text-base text-rose-100">{logoutError}</p>}
      {error && <p role="alert" className="rounded-xl border border-amber-300/30 bg-amber-950/30 p-3 text-base text-amber-100">{error}</p>}

      <section className="grid gap-4 md:grid-cols-[minmax(0,1.3fr)_minmax(18rem,1fr)]">
        <article className="glass-card space-y-4 p-6 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-100">Recovery Index</h2>
              <p className="mt-1 text-sm text-slate-400">Database-calculated summary of available records</p>
            </div>
            {isPartial && <span className="badge-teal">Based on partial data</span>}
          </div>
          <p className="text-5xl font-extrabold tabular-nums text-white">
            {recoveryScore === null || recoveryScore === undefined ? '—' : Math.round(recoveryScore)}
            <span className="ml-2 text-lg font-semibold text-slate-400">/ 100</span>
          </p>
          <p className="text-base text-teal-100">Trend: <span className="font-semibold capitalize">{data.recoveryIndex?.trend ?? 'not available'}</span></p>
          <p className="text-base text-slate-300">{recoverySummary}</p>
        </article>

        <article className="glass-card space-y-4 p-6 sm:p-7">
          <h2 className="text-lg font-bold text-slate-100">Data completeness</h2>
          <p className="text-sm text-slate-400">Items with saved, server-visible records</p>
          <ul className="grid gap-2 sm:grid-cols-2 md:grid-cols-1" aria-label="Recovery data checklist">
            {missingChecklist.map((item) => (
              <li key={item.label} className="flex min-h-11 items-center gap-3 text-base">
                <span aria-hidden="true" className={item.complete ? 'text-teal-200' : 'text-amber-200'}>{item.complete ? '✓' : '○'}</span>
                <span className={item.complete ? 'text-slate-100' : 'text-slate-300'}>{item.label}</span>
                <span className="sr-only">{item.complete ? 'available' : 'missing'}</span>
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <article className="glass-card flex min-h-28 flex-col justify-center p-5">
          <h2 className="text-base font-semibold text-slate-300">Current exercise streak</h2>
          <p className="mt-1 text-3xl font-extrabold text-white">{chartData.streak} <span className="text-base font-semibold text-slate-400">days</span></p>
        </article>
        <article className="glass-card flex min-h-28 flex-col justify-center p-5">
          <h2 className="text-base font-semibold text-slate-300">Latest saved check-in</h2>
          <p className="mt-1 text-xl font-bold text-white">{data.dailyLogs.at(-1)?.log_date ?? 'No check-ins yet'}</p>
        </article>
      </section>

      {mcidBadges.length > 0 && (
        <section className="glass-card space-y-3 p-5" aria-labelledby="mcid-heading">
          <h2 id="mcid-heading" className="text-lg font-bold text-white">Clinically meaningful improvement</h2>
          <div className="flex flex-wrap gap-2">
            {mcidBadges.map((badge) => <span className="badge-emerald" key={badge.label}>{badge.label}</span>)}
          </div>
        </section>
      )}

      <Suspense fallback={<p role="status" className="py-6 text-center text-base text-teal-100">Loading dashboard charts…</p>}>
        <PatientDashboardCharts
          domains={chartData.domains}
          recovery={chartData.recovery}
          sessions={chartData.sessions}
          rom={chartData.rom}
          romError={data.romError}
        />
      </Suspense>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="glass-card space-y-4 p-5 sm:p-6">
          <h2 className="text-lg font-bold text-white">Recovery insights</h2>
          {noRecoveryInputs ? (
            <EmptyState message="Not enough data yet. Saved check-ins, supervised assessments, and exercise sessions help build this view." />
          ) : suggestions.length > 0 ? (
            <ul className="space-y-3">
              {suggestions.map((suggestion, index) => <li key={`${index}-${suggestion}`} className="rounded-xl bg-slate-950/40 p-4 text-base text-slate-200">{suggestion}</li>)}
            </ul>
          ) : (
            <EmptyState message={recoverySummary} />
          )}
        </article>

        <article className="glass-card space-y-4 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-white">Recent alerts</h2>
            <span className="text-sm text-slate-400">{data.alerts.length} shown</span>
          </div>
          {data.alerts.length === 0 ? (
            <EmptyState message="No alerts are available for this account." />
          ) : (
            <ul className="space-y-3">
              {data.alerts.map((alert) => (
                <li key={alert.id} className="rounded-xl border border-white/10 bg-slate-950/40 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold uppercase tracking-wide text-teal-100">{alert.type.replaceAll('_', ' ')}</span>
                    <span className={alert.severity === 'high' ? 'badge-critical' : alert.severity === 'medium' ? 'badge-warning' : 'badge-blue'}>{alert.severity}</span>
                  </div>
                  <p className="mt-2 text-base text-slate-200">{alert.message}</p>
                  <p className="mt-2 text-sm text-slate-400">
                    {new Date(alert.created_at).toLocaleString()} · {alert.acknowledged ? 'Acknowledged' : 'Not acknowledged'}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>

      <footer className="rounded-xl border border-white/10 bg-slate-950/50 p-4 text-base text-slate-300">
        Scores are estimates and not a substitute for medical advice.
      </footer>
    </main>
  );
}
