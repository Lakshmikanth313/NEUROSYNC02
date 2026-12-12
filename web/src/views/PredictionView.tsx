import React, { useState } from 'react';
import type { RiskExplorerInputs, RiskPrediction, VitalsTelemetry } from '../types';
import { Activity, Sliders, FileText } from 'lucide-react';

interface PredictionViewProps {
  initialPrediction: RiskPrediction;
  vitals: VitalsTelemetry;
  onRecalculate: (inputs: Partial<RiskExplorerInputs>) => Promise<RiskPrediction>;
}

export const PredictionView: React.FC<PredictionViewProps> = ({
  initialPrediction,
  vitals,
  onRecalculate
}) => {
  const [prediction, setPrediction] = useState<RiskPrediction>(initialPrediction);
  const [inputs, setInputs] = useState({
    heartRate: vitals.heartRate,
    bloodPressureSys: vitals.bloodPressureSys,
    gaitSymmetry: 91,
    tremorFrequencyHz: 1.8
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSliderChange = async (key: keyof typeof inputs, value: number) => {
    const nextInputs = { ...inputs, [key]: value };
    setInputs(nextInputs);
    setErrorMessage(null);
    try {
      const updated = await onRecalculate(nextInputs);
      setPrediction(updated);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to calculate this estimate.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 p-6 glass-card border border-amber-500/20">
        <div>
          <div className="flex items-center gap-2">
            <span className="badge-amber text-[10px] font-mono">ILLUSTRATIVE ESTIMATE</span>
            <span className="pulse-dot" />
          </div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            Risk Factor <span className="gradient-text">Explorer</span>
          </h2>
          <p className="text-xs text-slate-400">
            A simplified, unvalidated calculator for exploring input changes. It is not a diagnosis or clinical risk model.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 font-mono">Last Inferred: {prediction.timestamp}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="glass-card p-6 border border-slate-800 space-y-3 relative overflow-hidden">
          <div className="flex justify-between items-center text-xs text-slate-400">
            <span>Illustrative stroke factor index</span>
            <span className={prediction.strokeRiskPercentage > 20 ? 'badge-rose' : 'badge-emerald'}>
              {prediction.riskLevel}
            </span>
          </div>

          <div className="font-mono text-4xl font-extrabold text-white flex items-baseline gap-2">
            {prediction.strokeRiskPercentage}%
            <span className="text-xs text-slate-400 font-sans">not a probability</span>
          </div>

          <div className="w-full bg-slate-900 h-2.5 rounded-full overflow-hidden border border-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                prediction.strokeRiskPercentage > 35
                  ? 'bg-rose-500'
                  : prediction.strokeRiskPercentage > 20
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
              }`}
              style={{ width: `${prediction.strokeRiskPercentage}%` }}
            />
          </div>
        </div>

        <div className="glass-card p-6 border border-slate-800 space-y-3">
          <div className="flex justify-between items-center text-xs text-slate-400">
            <span>Illustrative seizure factor index</span>
            <span className="badge-cyan">not diagnostic</span>
          </div>

          <div className="font-mono text-4xl font-extrabold text-cyan-400 flex items-baseline gap-2">
            {prediction.seizureRiskPercentage}%
            <span className="text-xs text-slate-400 font-sans">not a probability</span>
          </div>

          <div className="w-full bg-slate-900 h-2.5 rounded-full overflow-hidden border border-slate-800">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 rounded-full transition-all duration-500"
              style={{ width: `${prediction.seizureRiskPercentage}%` }}
            />
          </div>
        </div>

        <div className="glass-card p-6 border border-slate-800 space-y-3">
          <div className="flex justify-between items-center text-xs text-slate-400">
            <span>Illustrative tremor input</span>
            <span className="badge-amber">entered value</span>
          </div>

          <div className="font-mono text-4xl font-extrabold text-amber-400 flex items-baseline gap-2">
            {inputs.tremorFrequencyHz} Hz
            <span className="text-xs text-slate-400 font-sans">assumed input</span>
          </div>

          <div className="w-full bg-slate-900 h-2.5 rounded-full overflow-hidden border border-slate-800">
            <div
              className="h-full bg-amber-400 rounded-full transition-all duration-500"
              style={{ width: `${Math.min((inputs.tremorFrequencyHz / 10) * 100, 100)}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card p-6 space-y-5 border border-slate-800">
          <h3 className="font-extrabold text-base text-white flex items-center gap-2">
            <Sliders className="w-5 h-5 text-cyan-400" />
            WHAT-IF EXPLORER (NOT SAVED)
          </h3>
          <p className="text-xs text-amber-300">Gait and tremor values are example assumptions, not measured patient data.</p>
          {errorMessage && <p role="alert" className="text-xs text-rose-400">{errorMessage}</p>}

          <div className="space-y-4 text-xs font-mono">
            <div className="space-y-1.5 p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="flex justify-between text-slate-300">
                <span>Systolic Blood Pressure</span>
                <strong className="text-cyan-400">{inputs.bloodPressureSys} mmHg</strong>
              </div>
              <input
                type="range"
                min="90"
                max="180"
                value={inputs.bloodPressureSys}
                onChange={(e) => handleSliderChange('bloodPressureSys', Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div className="space-y-1.5 p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="flex justify-between text-slate-300">
                <span>Heart Rate (BPM)</span>
                <strong className="text-rose-400">{inputs.heartRate} BPM</strong>
              </div>
              <input
                type="range"
                min="50"
                max="130"
                value={inputs.heartRate}
                onChange={(e) => handleSliderChange('heartRate', Number(e.target.value))}
                className="w-full accent-rose-400 cursor-pointer"
              />
            </div>

            <div className="space-y-1.5 p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="flex justify-between text-slate-300">
                <span>Gait Symmetry Index</span>
                <strong className="text-emerald-400">{inputs.gaitSymmetry}%</strong>
              </div>
              <input
                type="range"
                min="60"
                max="100"
                value={inputs.gaitSymmetry}
                onChange={(e) => handleSliderChange('gaitSymmetry', Number(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>

            <div className="space-y-1.5 p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="flex justify-between text-slate-300">
                <span>Tremor Frequency (Hz)</span>
                <strong className="text-amber-400">{inputs.tremorFrequencyHz} Hz</strong>
              </div>
              <input
                type="range"
                min="0.5"
                max="8.0"
                step="0.1"
                value={inputs.tremorFrequencyHz}
                onChange={(e) => handleSliderChange('tremorFrequencyHz', Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="glass-card p-6 space-y-5 border border-slate-800">
          <h3 className="font-extrabold text-base text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-400" />
            CONTRIBUTING FACTORS BREAKDOWN
          </h3>

          <div className="space-y-3 text-xs">
            {prediction.contributingFactors.map((cf) => (
              <div key={cf.factor} className="space-y-1">
                <div className="flex justify-between text-slate-300">
                  <span>{cf.factor}</span>
                  <span className="font-mono text-cyan-400 font-bold">{cf.impact}% impact</span>
                </div>
                <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden border border-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 rounded-full"
                    style={{ width: `${cf.impact}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2 text-xs">
            <h4 className="font-bold text-slate-200 flex items-center gap-2">
              <FileText className="w-4 h-4 text-cyan-400" />
              Important
            </h4>
            <ul className="space-y-1.5 text-slate-300 list-disc list-inside leading-relaxed">
              {prediction.clinicalRecommendations.map((rec, i) => (
                <li key={i}>{rec}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
