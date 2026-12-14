import React, { Suspense, lazy, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Bell,
  CalendarCheck,
  CheckCircle2,
  Flame,
  Minus,
  TrendingUp,
} from 'lucide-react';
import { DEFAULT_EXERCISES, exerciseDisplayName } from '../data/exerciseCatalog';
import { usePatientDashboardQueries } from '../hooks/usePatientData';
import { formatHumanError, requireSupabase } from '../lib/supabase';
import { buildRomTrendInsight } from '../utils/romTrendInsight';

const DashboardChartsLazy = {
  DomainScoresBarChart: lazy(() =>
    import('./DashboardCharts').then((m) => ({ default: m.DomainScoresBarChart })),
  ),
  RecoveryHistoryLineChart: lazy(() =>
    import('./DashboardCharts').then((m) => ({ default: m.RecoveryHistoryLineChart })),
  ),
  ConsistencyBarChart: lazy(() =>
    import('./DashboardCharts').then((m) => ({ default: m.ConsistencyBarChart })),
  ),
  RomProgressChart: lazy(() =>
    import('./DashboardCharts').then((m) => ({ default: m.RomProgressChart })),
  ),
};

interface PatientDashboardContentProps {
  patientId: string;
  patientName: string;
  readOnly?: boolean;
  canAcknowledgeAlerts?: boolean;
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

const ChartFallback: React.FC = () => (
  <div className="flex h-56 items-center justify-center rounded-xl border border-[#2A354D] bg-[#111827] text-xs text-[#B0BDCE]">
    Loading chart...
  </div>
);

export const PatientDashboardContent: React.FC<PatientDashboardContentProps> = ({
  patientId,
  patientName,
  readOnly = false,
  canAcknowledgeAlerts = true,
}) => {
  const queryClient = useQueryClient();
  const {
    recoveryQuery,
    historyQuery,
    logsQuery,
    sessionsQuery,
    assessmentsQuery,
    romQuery,
    alertsQuery,
    plansQuery,
    patientProfileQuery,
  } = usePatientDashboardQueries(patientId);

  const [selectedExercise, setSelectedExercise] = useState<string>(
    DEFAULT_EXERCISES.find((e) => e.supportsPoseTracking)?.id ?? 'ex_shoulder_reach',
  );
  const [ackError, setAckError] = useState<string | null>(null);

  const ackMutation = useMutation({
    mutationFn: async (alertId: string) => {
      const client = requireSupabase();
      const { error } = await client.rpc('acknowledge_alert', { alert_uuid: alertId });
      if (error) throw new Error(formatHumanError(error));
    },
    onSuccess: () => {
      setAckError(null);
      void queryClient.invalidateQueries({ queryKey: ['patient', patientId, 'alerts'] });
    },
    onError: (err) => {
      setAckError(err instanceof Error ? err.message : 'Unable to acknowledge alert.');
    },
  });

  const recovery = recoveryQuery.data ?? null;
  const history = useMemo(() => historyQuery.data ?? [], [historyQuery.data]);
  const logs = useMemo(() => logsQuery.data ?? [], [logsQuery.data]);
  const sessions = useMemo(() => sessionsQuery.data ?? [], [sessionsQuery.data]);
  const assessments = useMemo(() => assessmentsQuery.data ?? [], [assessmentsQuery.data]);
  const allRom = useMemo(() => romQuery.data ?? [], [romQuery.data]);
  const alerts = useMemo(() => alertsQuery.data ?? [], [alertsQuery.data]);
  const plans = useMemo(() => plansQuery.data ?? [], [plansQuery.data]);
  const patientProfile = patientProfileQuery.data ?? null;

  const romExerciseOptions = useMemo(() => {
    const ids = new Set<string>(
      DEFAULT_EXERCISES.filter((e) => e.supportsPoseTracking).map((e) => e.id),
    );
    allRom.forEach((r) => ids.add(r.exercise_id));
    return Array.from(ids);
  }, [allRom]);

  const filteredRom = useMemo(
    () => allRom.filter((r) => r.exercise_id === selectedExercise),
    [allRom, selectedExercise],
  );

  const romInsight = useMemo(() => buildRomTrendInsight(filteredRom), [filteredRom]);

  const romChartData = useMemo(
    () =>
      filteredRom.map((r) => ({
        label: formatShortDate(r.measured_at),
        cameraDeg: r.source === 'camera_live' ? Math.round(r.best_angle_deg) : null,
        photoDeg: r.source === 'gallery_photo' ? Math.round(r.best_angle_deg) : null,
      })),
    [filteredRom],
  );

  const targetAngle = useMemo(() => {
    const withTarget = filteredRom.find((r) => r.target_angle_deg != null);
    return withTarget?.target_angle_deg ?? undefined;
  }, [filteredRom]);

  const compensationCount = useMemo(
    () => filteredRom.filter((r) => r.compensation_flag).length,
    [filteredRom],
  );

  const historyChartData = useMemo(
    () =>
      history
        .filter((h) => h.overall_recovery_index != null)
        .map((h, idx) => ({
          label: idx === 0 ? 'Baseline' : formatShortDate(h.created_at),
          score: Math.round(Number(h.overall_recovery_index)),
        })),
    [history],
  );

  const domainBars = useMemo(() => {
    const ds = recovery?.domain_scores;
    if (!ds) return [];
    const items = [
      {
        name: 'Motor',
        score: ds.motor?.display_value != null ? Math.round(ds.motor.display_value) : null,
        fill: '#00BFA5',
      },
      {
        name: 'Balance',
        score:
          ds.balance_mobility?.display_value != null
            ? Math.round(ds.balance_mobility.display_value)
            : null,
        fill: '#0D9CFF',
      },
      {
        name: 'Daily Living',
        score:
          ds.daily_living?.display_value != null ? Math.round(ds.daily_living.display_value) : null,
        fill: '#7C4DFF',
      },
      {
        name: 'Cognitive',
        score:
          ds.cognitive_focus?.display_value != null
            ? Math.round(ds.cognitive_focus.display_value)
            : null,
        fill: '#FFAB00',
      },
    ].filter((d): d is { name: string; score: number; fill: string } => d.score !== null);
    return items;
  }, [recovery]);

  const consistencyBars = useMemo(() => {
    const rows = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = new Date(Date.now() - offset * 24 * 60 * 60 * 1000);
      const key = date.toISOString().slice(0, 10);
      const count = sessions.filter((s) => s.completed_at.slice(0, 10) === key).length;
      rows.push({
        day: date.toLocaleDateString(undefined, { weekday: 'short' }),
        sessions: count,
      });
    }
    return rows;
  }, [sessions]);

  const streak = useMemo(
    () => computeStreakDays(sessions.map((s) => s.completed_at)),
    [sessions],
  );
  const todayStr = new Date().toISOString().slice(0, 10);
  const todaySessions = sessions.filter((s) => s.completed_at.slice(0, 10) === todayStr).length;
  const activePlans = plans.filter((p) => p.active !== false);
  const weeklyTarget = activePlans.reduce(
    (sum, p) => sum + (p.prescribed_sessions_per_week ?? 0),
    0,
  );
  const dailyTarget = weeklyTarget > 0 ? Math.max(1, Math.ceil(weeklyTarget / 7)) : null;

  const missingDataChecklist = useMemo(() => {
    const missing: string[] = [];
    if (!assessments.some((a) => a.server_validated)) {
      missing.push('Validated clinical assessment (Barthel, Berg, or FMA-UE)');
    }
    if (logs.length === 0) {
      missing.push('Daily wellness check-in');
    }
    if (sessions.length === 0) {
      missing.push('Completed rehab session');
    }
    return missing;
  }, [assessments, logs.length, sessions.length]);

  const mcidScales = useMemo(() => {
    const reached = assessments.filter((a) => a.mcid_reached).map((a) => a.scale.toUpperCase());
    return Array.from(new Set(reached));
  }, [assessments]);

  const openAlerts = alerts.filter((a) => !a.acknowledged);

  const isLoading =
    recoveryQuery.isLoading ||
    logsQuery.isLoading ||
    sessionsQuery.isLoading ||
    assessmentsQuery.isLoading;

  const queryError =
    recoveryQuery.error ||
    historyQuery.error ||
    logsQuery.error ||
    sessionsQuery.error ||
    assessmentsQuery.error ||
    romQuery.error ||
    alertsQuery.error;

  if (isLoading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading dashboard">
        <div className="h-28 rounded-xl border border-[#2A354D] bg-[#1A2235] animate-pulse" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-64 rounded-xl border border-[#2A354D] bg-[#1A2235] animate-pulse" />
          <div className="h-64 rounded-xl border border-[#2A354D] bg-[#1A2235] animate-pulse" />
        </div>
      </div>
    );
  }

  if (queryError) {
    return (
      <div
        role="alert"
        className="ns-card border-[#FF5252]/40 p-6 space-y-2 text-sm text-[#FF8A8A]"
      >
        <p className="font-semibold">Unable to load recovery dashboard</p>
        <p className="text-xs text-[#B0BDCE]">
          {queryError instanceof Error
            ? queryError.message
            : 'Verify sharing permissions and connection.'}
        </p>
      </div>
    );
  }

  const overallScore =
    recovery?.overall_recovery_index != null
      ? Math.round(Number(recovery.overall_recovery_index))
      : null;

  const trendInfo = (() => {
    if (overallScore === null || !recovery?.trend) {
      return { label: 'Not enough data yet', color: 'text-[#B0BDCE]', icon: <Minus className="h-4 w-4" /> };
    }
    if (recovery.trend === 'improving') {
      return { label: 'Improving', color: 'text-[#00E676]', icon: <ArrowUpRight className="h-4 w-4" /> };
    }
    if (recovery.trend === 'declining') {
      return { label: 'Declining', color: 'text-[#FF5252]', icon: <ArrowDownRight className="h-4 w-4" /> };
    }
    return { label: 'Steady', color: 'text-[#0D9CFF]', icon: <Minus className="h-4 w-4" /> };
  })();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#E8EDF5]">
            {patientName} — Recovery Dashboard
          </h1>
          <p className="mt-1 text-sm text-[#B0BDCE]">
            {patientProfile?.stroke_date
              ? `Stroke date ${patientProfile.stroke_date} · ${patientProfile.affected_side ?? 'unspecified'} side · ${patientProfile.stroke_type ?? 'unspecified'}`
              : 'Live stroke rehabilitation progress synced with Supabase'}
          </p>
        </div>

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/check-in" className="ns-btn-primary ns-touch-target">
              <CalendarCheck className="h-4 w-4" />
              Daily Check-In
            </Link>
            <Link to="/rehab" className="ns-btn-secondary ns-touch-target">
              <Activity className="h-4 w-4 text-[#00BFA5]" />
              Log Rehab Session
            </Link>
          </div>
        )}
      </div>

      {/* Top Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5 ns-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#B0BDCE]">
              Recovery Index
            </span>
            <span className={`inline-flex items-center gap-1 text-xs font-semibold ${trendInfo.color}`}>
              {trendInfo.icon}
              {trendInfo.label}
            </span>
          </div>

          <div className="flex items-baseline gap-3">
            <span className="font-mono text-5xl font-bold tabular-nums text-[#E8EDF5]">
              {overallScore !== null ? overallScore : '—'}
            </span>
            <span className="font-mono text-sm text-[#B0BDCE]">/ 100</span>
          </div>

          {mcidScales.length > 0 && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E676]/40 bg-[#00E676]/10 px-3 py-1.5 text-xs font-semibold text-[#00E676]">
              <Award className="h-4 w-4" />
              MCID Reached: {mcidScales.join(', ')}
            </div>
          )}

          {(recovery?.partial_data || missingDataChecklist.length > 0) && (
            <div className="rounded-xl border border-[#FFAB00]/35 bg-[#111827] p-3.5 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-[#FFAB00]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Based on partial data
              </div>
              {missingDataChecklist.length > 0 ? (
                <ul className="space-y-1 text-[#B0BDCE]">
                  {missingDataChecklist.map((item) => (
                    <li key={item}>Missing: {item}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-[#B0BDCE]">
                  Some recovery components have limited recent entries; weights are re-normalized automatically.
                </p>
              )}
            </div>
          )}

          <p className="text-[11px] text-[#B0BDCE]">
            Scores are estimates and not a substitute for medical advice.
          </p>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="ns-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#B0BDCE]">
                Active Streak
              </span>
              <Flame className="h-5 w-5 text-[#FFAB00]" />
            </div>
            <div className="mt-3">
              <p className="font-mono text-4xl font-bold tabular-nums text-[#E8EDF5]">
                {streak} {streak === 1 ? 'day' : 'days'}
              </p>
              <p className="mt-1 text-xs text-[#B0BDCE]">
                {sessions.length} total session(s) recorded
              </p>
            </div>
          </div>

          <div className="ns-card p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#B0BDCE]">
                Today&apos;s Sessions
              </span>
              <CheckCircle2 className="h-5 w-5 text-[#00BFA5]" />
            </div>
            <div className="mt-3">
              <p className="font-mono text-4xl font-bold tabular-nums text-[#E8EDF5]">
                {todaySessions}
                {dailyTarget !== null && (
                  <span className="text-xl text-[#B0BDCE]"> / {dailyTarget}</span>
                )}
              </p>
              <p className="mt-1 text-xs text-[#B0BDCE]">
                {dailyTarget !== null
                  ? todaySessions >= dailyTarget
                    ? 'Daily target complete'
                    : `${dailyTarget - todaySessions} remaining today`
                  : 'No weekly rehab plan assigned yet'}
              </p>
            </div>
          </div>

          <div className="sm:col-span-2 ns-card p-5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B0BDCE]">
              <TrendingUp className="h-4 w-4 text-[#00BFA5]" />
              Rule-Based Insights
            </div>
            <p className="text-sm text-[#E8EDF5] leading-relaxed">
              {recovery?.rule_summary?.trim() ? recovery.rule_summary : 'Not enough data yet'}
            </p>
            {Array.isArray(recovery?.suggestions) && recovery.suggestions.length > 0 && (
              <ul className="space-y-1.5 border-t border-[#2A354D] pt-2.5 text-xs text-[#B0BDCE]">
                {recovery.suggestions.map((s, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00BFA5]" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Alerts Preview */}
      <div className="ns-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#00BFA5]" />
            <h2 className="text-base font-semibold text-[#E8EDF5]">
              Active Care Alerts ({openAlerts.length})
            </h2>
          </div>
          {!readOnly && (
            <Link to="/care" className="text-xs font-semibold text-[#00BFA5] hover:text-[#5DF2D6]">
              View all
            </Link>
          )}
        </div>

        {ackError && <p className="text-xs text-[#FF8A8A]">{ackError}</p>}

        {openAlerts.length === 0 ? (
          <p className="text-sm text-[#B0BDCE]">No unacknowledged alerts right now.</p>
        ) : (
          <div className="space-y-2">
            {openAlerts.slice(0, 3).map((alert) => (
              <div
                key={alert.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2A354D] bg-[#111827] px-4 py-3"
              >
                <div>
                  <p
                    className={`text-xs font-semibold uppercase ${
                      alert.severity === 'high' ? 'text-[#FF5252]' : 'text-[#FFAB00]'
                    }`}
                  >
                    {alert.type.replace(/_/g, ' ')} · {formatShortDate(alert.created_at)}
                  </p>
                  <p className="mt-0.5 text-sm text-[#E8EDF5]">{alert.message}</p>
                </div>
                {canAcknowledgeAlerts && (
                  <button
                    type="button"
                    disabled={ackMutation.isPending}
                    onClick={() => ackMutation.mutate(alert.id)}
                    className="ns-btn-secondary px-3 py-1.5 text-xs min-h-[36px]"
                  >
                    Acknowledge
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="ns-card p-5 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-[#E8EDF5]">Recovery Index History</h2>
            <p className="text-xs text-[#B0BDCE]">Server-calculated recovery trajectory</p>
          </div>
          <Suspense fallback={<ChartFallback />}>
            <DashboardChartsLazy.RecoveryHistoryLineChart data={historyChartData} />
          </Suspense>
        </div>

        <div className="ns-card p-5 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-[#E8EDF5]">Domain Recovery Breakdown</h2>
            <p className="text-xs text-[#B0BDCE]">
              Motor, Balance/Mobility, Daily Living, and Cognitive/Focus
            </p>
          </div>
          <Suspense fallback={<ChartFallback />}>
            <DashboardChartsLazy.DomainScoresBarChart data={domainBars} />
          </Suspense>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7 ns-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#E8EDF5]">Range of Motion</h2>
              <p className="text-xs text-[#B0BDCE]">
                Live camera measurements and photo analyses per exercise
              </p>
            </div>
            <select
              aria-label="Select exercise for ROM chart"
              value={selectedExercise}
              onChange={(e) => setSelectedExercise(e.target.value)}
              className="ns-touch-target rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-1.5 text-xs text-[#E8EDF5]"
            >
              {romExerciseOptions.map((id) => (
                <option key={id} value={id}>
                  {exerciseDisplayName(id)}
                </option>
              ))}
            </select>
          </div>

          <Suspense fallback={<ChartFallback />}>
            <DashboardChartsLazy.RomProgressChart data={romChartData} targetAngle={targetAngle} />
          </Suspense>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2A354D] bg-[#111827] px-3.5 py-2.5 text-xs">
            <span className="text-[#E8EDF5]">{romInsight}</span>
            {filteredRom.length > 0 && (
              <span className={compensationCount > 0 ? 'text-[#FFAB00]' : 'text-[#00E676]'}>
                {compensationCount > 0
                  ? `${compensationCount} session(s) with torso-lean compensation`
                  : 'No torso-lean compensations flagged'}
              </span>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 ns-card p-5 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-[#E8EDF5]">7-Day Session Consistency</h2>
            <p className="text-xs text-[#B0BDCE]">Completed sessions over the last 7 days</p>
          </div>
          <Suspense fallback={<ChartFallback />}>
            <DashboardChartsLazy.ConsistencyBarChart data={consistencyBars} />
          </Suspense>
        </div>
      </div>
    </div>
  );
};
