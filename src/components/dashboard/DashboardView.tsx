import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck,
  CheckCircle2,
  Flame,
  Minus,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { POSE_EXERCISES } from '../../data/exerciseCatalog';
import { useNeuroSyncState } from '../../hooks/useNeuroSyncState';
import { buildRomTrendInsight } from '../../utils/romTrendInsight';
import { BarSeriesChart, LineSeriesChart } from '../charts/SimpleCharts';

interface DashboardViewProps {
  patientId: string;
  showDailyCheckinButton?: boolean;
  onOpenDailyCheckin?: () => void;
  onOpenRehab?: () => void;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(5, 10);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function computeStreakDays(datesIso: string[]): number {
  if (datesIso.length === 0) return 0;
  const daySet = new Set(datesIso.map((iso) => iso.slice(0, 10)));
  let streak = 0;
  const cursor = new Date();
  const todayKey = cursor.toISOString().slice(0, 10);
  if (!daySet.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (true) {
    const key = cursor.toISOString().slice(0, 10);
    if (!daySet.has(key)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  patientId,
  showDailyCheckinButton = false,
  onOpenDailyCheckin,
  onOpenRehab,
}) => {
  const state = useNeuroSyncState();
  const [selectedRomExercise, setSelectedRomExercise] = useState<string>(
    POSE_EXERCISES[0]?.id ?? 'ex_shoulder_reach',
  );

  const patient = state.users.find((u) => u.id === patientId);
  const profile = state.patientProfiles.find((p) => p.userId === patientId);
  const consent = state.consents.find((c) => c.userId === patientId);
  const recovery = state.recoveryIndices.find((r) => r.patientId === patientId);

  const history = useMemo(
    () =>
      state.recoveryHistory
        .filter((h) => h.patientId === patientId)
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
    [state.recoveryHistory, patientId],
  );

  const sessions = useMemo(
    () => state.exerciseSessions.filter((s) => s.patientId === patientId),
    [state.exerciseSessions, patientId],
  );

  const romMeasurements = useMemo(
    () =>
      state.romMeasurements
        .filter((r) => r.patientId === patientId && r.exerciseId === selectedRomExercise)
        .sort((a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt)),
    [state.romMeasurements, patientId, selectedRomExercise],
  );

  const rehabPlans = useMemo(
    () => state.rehabPlans.filter((p) => p.patientId === patientId),
    [state.rehabPlans, patientId],
  );

  const todayStr = new Date().toISOString().slice(0, 10);
  const todaySessionsCount = sessions.filter((s) => s.completedAt.slice(0, 10) === todayStr).length;
  const weeklyTarget = rehabPlans.reduce((sum, p) => sum + p.prescribedSessionsPerWeek, 0);
  const dailyTarget = Math.max(1, Math.ceil((weeklyTarget || 7) / 7));
  const streak = useMemo(() => computeStreakDays(sessions.map((s) => s.completedAt)), [sessions]);

  const historyLabels = history.map((h) => formatShortDate(h.createdAt));
  const historySeries = [
    {
      id: 'recovery',
      label: 'Recovery Index',
      color: '#00BFA5',
      values: history.map((h) => h.overallRecoveryIndex),
    },
  ];

  const domainBars = useMemo(() => {
    if (!recovery) return [];
    const ds = recovery.domainScores;
    return [
      {
        label: 'Motor',
        value: ds.motor.displayValue ?? 0,
        color: '#00BFA5',
      },
      {
        label: 'Balance',
        value: ds.balance_mobility.displayValue ?? 0,
        color: '#0D9CFF',
      },
      {
        label: 'Daily Living',
        value: ds.daily_living.displayValue ?? 0,
        color: '#7C4DFF',
      },
      {
        label: 'Cognitive',
        value: ds.cognitive_focus.displayValue ?? 0,
        color: '#FFAB00',
      },
    ];
  }, [recovery]);

  const consistencyBars = useMemo(() => {
    const out = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = new Date(Date.now() - offset * 24 * 60 * 60 * 1000);
      const key = date.toISOString().slice(0, 10);
      const count = sessions.filter((s) => s.completedAt.slice(0, 10) === key).length;
      out.push({
        label: date.toLocaleDateString(undefined, { weekday: 'short' }),
        value: count,
        color: count > 0 ? '#00BFA5' : '#2A354D',
      });
    }
    return out;
  }, [sessions]);

  const romChartData = useMemo(() => {
    const labels = romMeasurements.map((m) => formatShortDate(m.measuredAt));
    const cameraValues = romMeasurements.map((m) => (m.source === 'camera_live' ? m.bestAngleDeg : null));
    const photoValues = romMeasurements.map((m) => (m.source === 'gallery_photo' ? m.bestAngleDeg : null));
    const target = romMeasurements.find((m) => m.targetAngleDeg != null)?.targetAngleDeg ?? (selectedRomExercise === 'ex_shoulder_reach' ? 80 : undefined);
    const compFlags = romMeasurements.filter((m) => m.compensationFlag).length;
    return { labels, cameraValues, photoValues, target, compFlags };
  }, [romMeasurements, selectedRomExercise]);

  const romInsight = useMemo(() => buildRomTrendInsight(romMeasurements), [romMeasurements]);

  const analysisDisabled = consent && !consent.analysis;
  const overallScore = recovery?.overallRecoveryIndex;

  const trendBadge = () => {
    if (!recovery || overallScore === null || overallScore === undefined) {
      return {
        label: 'Awaiting baseline',
        color: 'text-[#B0BDCE]',
        icon: <Minus className="h-4 w-4" />,
      };
    }
    if (recovery.trend === 'improving') {
      return {
        label: 'Improving trend',
        color: 'text-[#00E676]',
        icon: <ArrowUpRight className="h-4 w-4" />,
      };
    }
    if (recovery.trend === 'declining') {
      return {
        label: 'Declining trend',
        color: 'text-[#FF5252]',
        icon: <ArrowDownRight className="h-4 w-4" />,
      };
    }
    return {
      label: 'Steady trajectory',
      color: 'text-[#0D9CFF]',
      icon: <Minus className="h-4 w-4" />,
    };
  };

  const trendInfo = trendBadge();

  return (
    <div className="space-y-6">
      {/* Patient context strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#E8EDF5]">
            {patient ? `${patient.fullName} Recovery Overview` : 'Recovery Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-[#B0BDCE]">
            {profile
              ? `Stroke date ${profile.strokeDate} · ${profile.affectedSide} side · ${profile.strokeType}`
              : 'Track clinical recovery, daily wellness, and range of motion.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {showDailyCheckinButton && onOpenDailyCheckin && (
            <button
              type="button"
              onClick={onOpenDailyCheckin}
              className="inline-flex items-center gap-2 rounded-lg bg-[#00BFA5] px-4 py-2 text-sm font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] transition-colors cursor-pointer"
            >
              <CalendarCheck className="h-4 w-4" />
              Log Daily Check-In
            </button>
          )}
          {onOpenRehab && (
            <button
              type="button"
              onClick={onOpenRehab}
              className="inline-flex items-center gap-2 rounded-lg border border-[#2A354D] bg-[#1A2235] px-4 py-2 text-sm font-medium text-[#E8EDF5] hover:bg-[#222D45] transition-colors cursor-pointer"
            >
              <Activity className="h-4 w-4 text-[#00BFA5]" />
              Open Rehab Session
            </button>
          )}
        </div>
      </div>

      {analysisDisabled && (
        <div className="flex items-start gap-3 rounded-xl border border-[#FFAB00]/40 bg-[#1A2235] p-4">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#FFAB00]" />
          <div>
            <p className="text-sm font-semibold text-[#E8EDF5]">Recovery Analytics Paused</p>
            <p className="mt-0.5 text-sm text-[#B0BDCE]">
              Automated recovery scoring is disabled in Care &amp; Privacy settings. Enable Recovery Analytics &amp; Insights to compute updated index scores.
            </p>
          </div>
        </div>
      )}

      {/* Top KPI Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-xl border border-[#2A354D] bg-[#1A2235] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#B0BDCE]">
              Overall Recovery Index
            </span>
            <span className={`inline-flex items-center gap-1 text-xs font-semibold ${trendInfo.color}`}>
              {trendInfo.icon}
              {trendInfo.label}
            </span>
          </div>

          <div className="mt-4 flex items-baseline gap-3">
            <span className="font-mono text-5xl font-bold tabular-nums text-[#E8EDF5]">
              {overallScore !== null && overallScore !== undefined ? overallScore : '—'}
            </span>
            <span className="font-mono text-sm text-[#B0BDCE]">/ 100</span>
          </div>

          {recovery?.partialData && (
            <div className="mt-3 flex items-center gap-2 text-xs text-[#FFAB00]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Partial data: weights re-normalized across available domains.
              </span>
            </div>
          )}

          {recovery && (
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#2A354D] pt-4 text-xs">
              <div>
                <p className="text-[#B0BDCE]">Clinical</p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#E8EDF5]">
                  {recovery.componentScores.clinicalAssessments ?? '—'}%
                </p>
              </div>
              <div>
                <p className="text-[#B0BDCE]">Stability (7d)</p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#E8EDF5]">
                  {recovery.componentScores.dailyStability ?? '—'}%
                </p>
              </div>
              <div>
                <p className="text-[#B0BDCE]">Adherence</p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#E8EDF5]">
                  {recovery.componentScores.rehabAdherence ?? '—'}%
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#B0BDCE]">
                Active Rehab Streak
              </span>
              <Flame className="h-5 w-5 text-[#FFAB00]" />
            </div>
            <div className="mt-3">
              <p className="font-mono text-4xl font-bold tabular-nums text-[#E8EDF5]">
                {streak} {streak === 1 ? 'day' : 'days'}
              </p>
              <p className="mt-1 text-xs text-[#B0BDCE]">
                {sessions.length} total sessions logged · Goal {dailyTarget}/day
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#B0BDCE]">
                Today&apos;s Sessions
              </span>
              <CheckCircle2 className="h-5 w-5 text-[#00BFA5]" />
            </div>
            <div className="mt-3">
              <p className="font-mono text-4xl font-bold tabular-nums text-[#E8EDF5]">
                {todaySessionsCount} <span className="text-xl text-[#B0BDCE]">/ {dailyTarget}</span>
              </p>
              <p className="mt-1 text-xs text-[#B0BDCE]">
                {todaySessionsCount >= dailyTarget
                  ? 'Daily rehab target met'
                  : `${dailyTarget - todaySessionsCount} session(s) remaining today`}
              </p>
            </div>
          </div>

          <div className="sm:col-span-2 rounded-xl border border-[#2A354D] bg-[#1A2235] p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B0BDCE]">
              <TrendingUp className="h-4 w-4 text-[#00BFA5]" />
              Clinical Summary &amp; Next Focus
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#E8EDF5]">
              {recovery?.ruleSummary ??
                'Complete a baseline clinical test, daily check-in, and rehab session to generate your rule-based summary.'}
            </p>
            {recovery && recovery.suggestions.length > 0 && (
              <ul className="mt-3 space-y-1.5 border-t border-[#2A354D] pt-3">
                {recovery.suggestions.map((item, index) => (
                  <li key={index} className="flex items-start gap-2 text-xs text-[#B0BDCE]">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00BFA5]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-[11px] text-[#B0BDCE]/80">
              Recovery guidance is informational and does not replace evaluation by your neurologist or therapist.
            </p>
          </div>
        </div>
      </div>

      {/* Charts Row 1: Recovery History + Domain Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#E8EDF5]">Recovery Index History</h2>
            <p className="text-xs text-[#B0BDCE]">Composite score trend over recorded check-ins</p>
          </div>
          <LineSeriesChart
            labels={historyLabels}
            series={historySeries}
            yMin={0}
            yMax={100}
            emptyMessage="Waiting for recovery history entries..."
          />
        </div>

        <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#E8EDF5]">Proportional Domain Recovery</h2>
            <p className="text-xs text-[#B0BDCE]">
              Improvement relative to baseline ceiling across functional domains
            </p>
          </div>
          <BarSeriesChart
            data={domainBars}
            maxVal={100}
            valueSuffix="%"
            emptyMessage="Submit clinical tests and daily logs to populate domains."
          />
        </div>
      </div>

      {/* Charts Row 2: Range of Motion + 7-Day Consistency */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-xl border border-[#2A354D] bg-[#1A2235] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#E8EDF5]">Range of Motion Progress</h2>
              <p className="text-xs text-[#B0BDCE]">
                Live camera tracking vs gallery photo caliper angles
              </p>
            </div>
            <select
              value={selectedRomExercise}
              onChange={(e) => setSelectedRomExercise(e.target.value)}
              aria-label="Select exercise for ROM chart"
              className="rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-1.5 text-sm text-[#E8EDF5] focus:border-[#00BFA5] focus:outline-none"
            >
              {POSE_EXERCISES.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title}
                </option>
              ))}
            </select>
          </div>

          <LineSeriesChart
            labels={romChartData.labels}
            series={[
              {
                id: 'camera',
                label: 'Camera live',
                color: '#5DF2D6',
                values: romChartData.cameraValues,
              },
              {
                id: 'photo',
                label: 'Gallery photo',
                color: '#7C4DFF',
                values: romChartData.photoValues,
                pointsOnly: true,
              },
            ]}
            yMin={0}
            yMax={120}
            ySuffix="°"
            targetLine={
              romChartData.target !== undefined
                ? { value: romChartData.target, label: 'Target', color: '#FF6B6B' }
                : undefined
            }
            emptyMessage="No ROM measurements recorded for this exercise yet."
          />

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2A354D] bg-[#111827] px-3.5 py-2.5 text-xs">
            <span className="text-[#E8EDF5]">{romInsight}</span>
            <span
              className={
                romChartData.compFlags > 0 ? 'font-medium text-[#FFAB00]' : 'text-[#00E676]'
              }
            >
              {romChartData.compFlags > 0
                ? `${romChartData.compFlags} session(s) showed compensatory torso lean`
                : 'No torso-lean compensations flagged'}
            </span>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[#2A354D] bg-[#1A2235] p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#E8EDF5]">7-Day Rehab Consistency</h2>
            <p className="text-xs text-[#B0BDCE]">Sessions completed each day over the past week</p>
          </div>
          <BarSeriesChart data={consistencyBars} emptyMessage="No sessions in the past 7 days." />
        </div>
      </div>
    </div>
  );
};
