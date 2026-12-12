import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { VitalsTelemetry } from '../types';
import { apiService } from '../services/api';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Heart,
  Plus,
  RefreshCw,
  Shield,
  TrendingDown,
  TrendingUp,
  Wifi,
  WifiOff
} from 'lucide-react';

interface VitalsDashboardViewProps {
  patientId: string;
  vitals: VitalsTelemetry | null;
  onVitalsSaved: (vitals: VitalsTelemetry) => Promise<void>;
}

interface RecordedVitalsDashboardProps {
  patientId: string;
  vitals: VitalsTelemetry;
  onVitalsSaved: (vitals: VitalsTelemetry) => Promise<void>;
}

interface MetricConfig {
  label: string;
  unit: string;
  color: string;
  gradientFrom: string;
  gradientTo: string;
  icon: React.FC<{ className?: string; style?: React.CSSProperties }>;
  warnAbove?: number;
  warnBelow?: number;
  critAbove?: number;
  critBelow?: number;
  normalRange: string;
}

const VITALS_METRICS: MetricConfig[] = [
  {
    label: 'Heart Rate',
    unit: 'BPM',
    color: '#f87171',
    gradientFrom: 'rgba(248,113,113,0.3)',
    gradientTo: 'rgba(248,113,113,0)',
    icon: Heart,
    warnAbove: 95,
    warnBelow: 55,
    critAbove: 110,
    critBelow: 45,
    normalRange: '60–90 BPM',
  },
  {
    label: 'Blood Oxygen',
    unit: '%',
    color: '#22d3ee',
    gradientFrom: 'rgba(34,211,238,0.3)',
    gradientTo: 'rgba(34,211,238,0)',
    icon: Activity,
    warnBelow: 95,
    critBelow: 90,
    normalRange: '≥ 95%',
  },
  {
    label: 'Systolic BP',
    unit: 'mmHg',
    color: '#a78bfa',
    gradientFrom: 'rgba(167,139,250,0.3)',
    gradientTo: 'rgba(167,139,250,0)',
    icon: Shield,
    warnAbove: 140,
    critAbove: 160,
    normalRange: '90–139 mmHg',
  },
];

function getStatus(value: number, cfg: MetricConfig): 'normal' | 'warning' | 'critical' {
  if (cfg.critAbove !== undefined && value >= cfg.critAbove) return 'critical';
  if (cfg.critBelow !== undefined && value <= cfg.critBelow) return 'critical';
  if (cfg.warnAbove !== undefined && value >= cfg.warnAbove) return 'warning';
  if (cfg.warnBelow !== undefined && value <= cfg.warnBelow) return 'warning';
  return 'normal';
}

function StatusBadge({ status }: { status: 'normal' | 'warning' | 'critical' }) {
  if (status === 'critical') return <span className="badge-critical text-[9px]">Outside range</span>;
  if (status === 'warning') return <span className="badge-warning text-[9px]">Check range</span>;
  return <span className="badge-emerald text-[9px]">In range</span>;
}

function TrendIcon({ values }: { values: number[] }) {
  if (values.length < 3) return null;
  const recent = values.slice(-3);
  const trend = recent[2] - recent[0];
  if (trend > 2) return <TrendingUp className="w-3.5 h-3.5 text-rose-400" />;
  if (trend < -2) return <TrendingDown className="w-3.5 h-3.5 text-emerald-400" />;
  return <span className="text-slate-500 text-xs">—</span>;
}

// Mini sparkline canvas
function Sparkline({
  data,
  color,
  gradientFrom,
  gradientTo,
}: {
  data: number[];
  color: string;
  gradientFrom: string;
  gradientTo: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || data.length < 2) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;
    const step = w / (data.length - 1);

    const pts = data.map((v, i) => ({
      x: i * step,
      y: h - ((v - min) / range) * (h - 8) - 4,
    }));

    // Gradient fill
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, gradientFrom);
    grad.addColorStop(1, gradientTo);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    pts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(pts[pts.length - 1].x, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Line
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();

    // Dot at end
    const last = pts[pts.length - 1];
    ctx.beginPath();
    ctx.arc(last.x, last.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }, [data, color, gradientFrom, gradientTo]);

  return <canvas ref={ref} width={120} height={40} className="w-full h-10" />;
}

export const VitalsDashboardView: React.FC<VitalsDashboardViewProps> = ({
  patientId,
  vitals,
  onVitalsSaved
}) => {
  if (!vitals) {
    return <InitialVitalsForm patientId={patientId} onVitalsSaved={onVitalsSaved} />;
  }
  return (
    <RecordedVitalsDashboard
      patientId={patientId}
      vitals={vitals}
      onVitalsSaved={onVitalsSaved}
    />
  );
};

const InitialVitalsForm: React.FC<Pick<VitalsDashboardViewProps, 'patientId' | 'onVitalsSaved'>> = ({
  patientId,
  onVitalsSaved
}) => {
  const [values, setValues] = useState({
    heartRate: '',
    systolicBp: '',
    diastolicBp: '',
    spO2: '',
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const readings = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, Number(value)])
    ) as Record<keyof typeof values, number>;
    if (Object.values(values).some((value) => !value) ||
        Object.values(readings).some((value) => !Number.isFinite(value))) {
      setErrorMessage('Enter each reading before saving.');
      return;
    }

    setErrorMessage(null);
    setIsSaving(true);
    try {
      const saved = await apiService.recordVitals({
        patientId,
        ...readings
      });
      await onVitalsSaved(saved);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to save these readings.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="glass-card max-w-2xl p-6 space-y-5">
      <div>
        <h2 className="text-xl font-bold text-white">No vitals recorded yet</h2>
        <p className="mt-2 text-sm text-slate-300">
          Enter readings from your own device. This app is not connected to a medical sensor.
        </p>
      </div>
      <form onSubmit={(event) => void submit(event)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {([
          ['heartRate', 'Heart rate (BPM)', 30, 250],
          ['systolicBp', 'Systolic pressure (mmHg)', 50, 260],
          ['diastolicBp', 'Diastolic pressure (mmHg)', 30, 180],
          ['spO2', 'Blood oxygen (%)', 50, 100],
        ] as const).map(([key, label, min, max]) => (
          <label key={key} className="space-y-1 text-xs text-slate-300">
            <span>{label}</span>
            <input
              type="number"
              min={min}
              max={max}
              required
              value={values[key]}
              onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
            />
          </label>
        ))}
        {errorMessage && <p role="alert" className="sm:col-span-2 text-xs text-rose-300">{errorMessage}</p>}
        <button type="submit" disabled={isSaving} className="btn-primary sm:col-span-2 px-4 py-2 disabled:opacity-50">
          {isSaving ? 'Saving readings...' : 'Save readings'}
        </button>
      </form>
    </div>
  );
};

const RecordedVitalsDashboard: React.FC<RecordedVitalsDashboardProps> = ({
  patientId,
  vitals,
  onVitalsSaved
}) => {
  const [currentVitals, setCurrentVitals] = useState<VitalsTelemetry>(vitals);
  const [isLive, setIsLive] = useState<boolean>(false);
  const [lastPolled, setLastPolled] = useState<Date>(new Date());
  const [isPolling, setIsPolling] = useState<boolean>(false);
  const [alertCount, setAlertCount] = useState<number>(0);

  // History arrays for sparklines
  const [hrHistory, setHrHistory] = useState<number[]>([vitals.heartRate]);
  const [spo2History, setSpo2History] = useState<number[]>([vitals.spO2]);
  const [bpHistory, setBpHistory] = useState<number[]>([vitals.bloodPressureSys]);

  // Manual modal
  const [showModal, setShowModal] = useState<boolean>(false);
  const [hrInput, setHrInput] = useState<number>(vitals.heartRate);
  const [sysInput, setSysInput] = useState<number>(vitals.bloodPressureSys);
  const [diaInput, setDiaInput] = useState<number>(vitals.bloodPressureDia);
  const [spO2Input, setSpO2Input] = useState<number>(vitals.spO2);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const pushToHistory = useCallback(
    (v: VitalsTelemetry) => {
      setHrHistory((p) => [...p.slice(-29), v.heartRate]);
      setSpo2History((p) => [...p.slice(-29), v.spO2]);
      setBpHistory((p) => [...p.slice(-29), v.bloodPressureSys]);
    },
    []
  );

  // Compute alert count whenever vitals change
  useEffect(() => {
    const metricValues = [
      { cfg: VITALS_METRICS[0], value: currentVitals.heartRate },
      { cfg: VITALS_METRICS[1], value: currentVitals.spO2 },
      { cfg: VITALS_METRICS[2], value: currentVitals.bloodPressureSys },
    ];
    const alerts = metricValues.filter(({ cfg, value }) => getStatus(value, cfg) !== 'normal').length;
    setAlertCount(alerts);
  }, [currentVitals]);

  // Polling loop
  useEffect(() => {
    let active = true;
    const poll = async () => {
      setIsPolling(true);
      try {
        const live = await apiService.checkHealth();
        if (!active) return;
        setIsLive(live);
        if (!live) throw new Error('Backend is offline; showing the last saved vitals.');
        const newVitals = await apiService.getVitals(patientId);
        if (!active) return;
        if (!newVitals) throw new Error('No vitals reading is available for this patient.');
        setCurrentVitals(newVitals);
        const history = await apiService.getVitalsHistory(patientId);
        if (!active) return;
        setHrHistory(history.map((reading) => reading.heartRate));
        setSpo2History(history.map((reading) => reading.spO2));
        setBpHistory(history.map((reading) => reading.bloodPressureSys));
        setLastPolled(new Date());
        setErrorMessage(null);
      } catch (error) {
        if (active) setErrorMessage(error instanceof Error ? error.message : 'Unable to refresh vitals.');
      } finally {
        if (active) setIsPolling(false);
      }
    };

    void poll();
    const interval = setInterval(() => void poll(), 15000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [patientId, pushToHistory]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    try {
      const saved = await apiService.recordVitals({
        patientId,
        heartRate: hrInput,
        systolicBp: sysInput,
        diastolicBp: diaInput,
        spO2: spO2Input,
      });
      setCurrentVitals(saved);
      pushToHistory(saved);
      setLastPolled(new Date());
      setShowModal(false);
      await onVitalsSaved(saved);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to save vitals.');
    }
  };

  // Build metrics array from current vitals
  const metrics = [
    { cfg: VITALS_METRICS[0], value: currentVitals.heartRate, history: hrHistory, display: `${currentVitals.heartRate}` },
    { cfg: VITALS_METRICS[1], value: currentVitals.spO2, history: spo2History, display: `${currentVitals.spO2}%` },
    { cfg: VITALS_METRICS[2], value: currentVitals.bloodPressureSys, history: bpHistory, display: `${currentVitals.bloodPressureSys}/${currentVitals.bloodPressureDia}` },
  ];

  const overallStatus = alertCount === 0 ? 'normal' : alertCount >= 2 ? 'critical' : 'warning';

  return (
    <div className="space-y-5 animate-[fadeIn_0.4s_ease-out]">
      {errorMessage && <p role="status" className="text-xs text-amber-300">{errorMessage}</p>}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-5 glass-card border border-emerald-500/20">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            {isLive ? (
              <span className="flex items-center gap-1 text-xs text-emerald-400 font-mono">
                <Wifi className="w-3 h-3" /> Backend Connected
              </span>
            ) : (
              <span className="flex items-center gap-1 text-xs text-amber-400 font-mono">
                <WifiOff className="w-3 h-3" /> Backend Offline
              </span>
            )}
            {isPolling && <RefreshCw className="w-3 h-3 text-slate-400 animate-spin" />}
          </div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            RECORDED <span className="gradient-text-emerald">VITALS</span>
          </h2>
          <p className="text-xs text-slate-400">
            Latest saved reading · Refreshed:{' '}
            <span className="font-mono text-slate-300">{currentVitals.timestamp}</span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Alert summary */}
          <div
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border ${
              overallStatus === 'critical'
                ? 'bg-rose-500/10 border-rose-500/40 text-rose-400'
                : overallStatus === 'warning'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
            }`}
          >
            {overallStatus === 'normal' ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <AlertTriangle className="w-4 h-4" />
            )}
            {alertCount === 0 ? 'Within app ranges' : `${alertCount} range flag${alertCount > 1 ? 's' : ''}`}
          </div>
          <button onClick={() => setShowModal(true)} className="btn-primary text-xs py-2 px-4">
            <Plus className="w-4 h-4" /> Manual Entry
          </button>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {metrics.map(({ cfg, value, history, display }) => {
          const status = getStatus(value, cfg);
          const Icon = cfg.icon;
          const borderColor =
            status === 'critical'
              ? 'border-rose-500/50'
              : status === 'warning'
              ? 'border-amber-500/40'
              : 'border-slate-800';
          return (
            <div
              key={cfg.label}
              className={`glass-card p-4 border ${borderColor} space-y-3 transition-all duration-300`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Icon className="w-4 h-4" style={{ color: cfg.color }} />
                  <span className="font-semibold">{cfg.label}</span>
                </div>
                <StatusBadge status={status} />
              </div>

              <div className="flex items-end justify-between">
                <div>
                  <span
                    className="font-mono text-3xl font-extrabold"
                    style={{ color: status === 'critical' ? '#f87171' : status === 'warning' ? '#fbbf24' : cfg.color }}
                  >
                    {display}
                  </span>
                  <span className="text-xs text-slate-400 ml-1.5">{cfg.unit}</span>
                </div>
                <TrendIcon values={history} />
              </div>

              <Sparkline
                data={history}
                color={cfg.color}
                gradientFrom={cfg.gradientFrom}
                gradientTo={cfg.gradientTo}
              />

              <div className="text-[10px] text-slate-500 font-mono">Normal: {cfg.normalRange}</div>
            </div>
          );
        })}
      </div>

      {/* Recorded oxygen and pressure history */}
      <div className="grid grid-cols-1 gap-4">
        {/* SpO2 + BP combined */}
        <div className="glass-card p-5 border border-slate-800 space-y-4">
          <h3 className="text-xs font-bold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-400" /> OXYGEN & PRESSURE TRENDS
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="text-[10px] text-slate-400 font-mono">Saved SpO2 readings</div>
              <div className="h-16 bg-slate-950/60 rounded-lg overflow-hidden border border-slate-800">
                <Sparkline data={spo2History} color="#22d3ee" gradientFrom="rgba(34,211,238,0.25)" gradientTo="rgba(34,211,238,0)" />
              </div>
              <div className="flex justify-between text-[10px] font-mono">
                <span className="text-slate-500">Min: {Math.min(...spo2History)}%</span>
                <span className="text-cyan-400 font-bold">{spo2History[spo2History.length - 1]}%</span>
                <span className="text-slate-500">Max: {Math.max(...spo2History)}%</span>
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[10px] text-slate-400 font-mono">Saved systolic readings</div>
              <div className="h-16 bg-slate-950/60 rounded-lg overflow-hidden border border-slate-800">
                <Sparkline data={bpHistory} color="#a78bfa" gradientFrom="rgba(167,139,250,0.25)" gradientTo="rgba(167,139,250,0)" />
              </div>
              <div className="flex justify-between text-[10px] font-mono">
                <span className="text-slate-500">Min: {Math.min(...bpHistory)}</span>
                <span className="text-purple-400 font-bold">{bpHistory[bpHistory.length - 1]} mmHg</span>
                <span className="text-slate-500">Max: {Math.max(...bpHistory)}</span>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* Informational range flags */}
      {alertCount > 0 && (
        <div className="glass-card p-5 border border-rose-500/30 space-y-3 bg-rose-500/5">
          <h3 className="text-xs font-bold text-rose-400 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> REFERENCE RANGE FLAGS
          </h3>
          <p className="text-xs text-slate-400">These general thresholds are informational only, not a medical assessment.</p>
          <div className="space-y-2">
            {metrics
              .filter(({ cfg, value }) => getStatus(value, cfg) !== 'normal')
              .map(({ cfg, value }) => {
                const st = getStatus(value, cfg);
                return (
                  <div
                    key={cfg.label}
                    className={`flex items-center justify-between p-3 rounded-xl text-xs font-mono ${
                      st === 'critical' ? 'bg-rose-500/10 border border-rose-500/30' : 'bg-amber-500/10 border border-amber-500/30'
                    }`}
                  >
                    <span className={st === 'critical' ? 'text-rose-300' : 'text-amber-300'}>
                      {cfg.label}: <strong>{value} {cfg.unit}</strong>
                    </span>
                    <span className={st === 'critical' ? 'text-rose-400' : 'text-amber-400'}>
                      {st === 'critical' ? 'Outside app range' : 'Review with care team'}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Manual Entry Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
          <div className="relative w-full max-w-md glass-card p-6 border border-emerald-500/40 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                <Plus className="w-5 h-5 text-emerald-400" /> Record a reading
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-white text-lg font-bold transition-colors"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleManualSubmit} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="text-slate-300 font-bold block flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-rose-400" /> Heart Rate (BPM)
                </label>
                <input
                  type="number"
                  value={hrInput}
                  onChange={(e) => setHrInput(Number(e.target.value))}
                  min={30}
                  max={200}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-white font-mono focus:outline-none focus:border-emerald-500/60"
                />
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div className="space-y-1">
                  <label className="text-slate-300 font-bold block">Systolic BP</label>
                  <input
                    type="number"
                    value={sysInput}
                    onChange={(e) => setSysInput(Number(e.target.value))}
                    min={60}
                    max={220}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-white font-mono focus:outline-none focus:border-emerald-500/60"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-slate-300 font-bold block">Diastolic BP</label>
                  <input
                    type="number"
                    value={diaInput}
                    onChange={(e) => setDiaInput(Number(e.target.value))}
                    min={40}
                    max={140}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-white font-mono focus:outline-none focus:border-emerald-500/60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-slate-300 font-bold block flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-cyan-400" /> SpO2 (%)
                  </label>
                  <input
                    type="number"
                    value={spO2Input}
                    onChange={(e) => setSpO2Input(Number(e.target.value))}
                    min={70}
                    max={100}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-white font-mono focus:outline-none focus:border-emerald-500/60"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="btn-secondary py-2 px-4">
                  Cancel
                </button>
                <button type="submit" className="btn-primary py-2 px-5">
                  Save to Backend
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
