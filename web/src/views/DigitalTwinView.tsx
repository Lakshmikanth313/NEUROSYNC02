import React, { useState } from 'react';
import { DigitalTwinCanvas } from '../components/DigitalTwinCanvas';
import type { DigitalTwinData, PatientProfile } from '../types';
import { Brain, TrendingUp } from 'lucide-react';

interface DigitalTwinViewProps {
  digitalTwin: DigitalTwinData;
  patient: PatientProfile;
}

export const DigitalTwinView: React.FC<DigitalTwinViewProps> = ({
  digitalTwin,
  patient
}) => {
  const [activeCurveTab, setActiveCurveTab] = useState<'30day' | '90day'>('30day');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 p-6 glass-card border border-cyan-500/20">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="badge-cyan text-[10px] font-mono uppercase">Recovery overview</span>
            <span className="text-xs text-slate-400 font-mono">ID: {digitalTwin.id}</span>
          </div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            PATIENT DIGITAL TWIN: <span className="gradient-text">{patient.name}</span>
          </h2>
          <p className="text-xs text-slate-400">
            Stroke Condition: <strong className="text-slate-200">{patient.strokeType} ({patient.severity})</strong> • Affected Side: <strong className="text-slate-200">{patient.affectedSide}</strong>
          </p>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs">
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
            <span className="text-slate-400 block text-[10px]">Overall Recovery</span>
            <span className="font-extrabold text-cyan-400 text-lg">{digitalTwin.overallRecoveryScore}%</span>
          </div>

          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
            <span className="text-slate-400 block text-[10px]">Neuroplasticity Index</span>
            <span className="font-extrabold text-emerald-400 text-lg">{digitalTwin.neuroplasticityIndex}%</span>
          </div>
        </div>
      </div>

      <DigitalTwinCanvas
        motorFunctionScore={digitalTwin.motorFunctionScore}
        cognitiveScore={digitalTwin.cognitiveFunctionScore}
        neuroplasticityIndex={digitalTwin.neuroplasticityIndex}
        affectedRegions={digitalTwin.affectedBrainRegions}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card p-6 space-y-4 border border-slate-800">
          <h3 className="font-extrabold text-base text-white flex items-center gap-2">
            <Brain className="w-5 h-5 text-cyan-400" />
            CORTICAL PATHWAYS & LESION ASSESSMENT
          </h3>

          <div className="space-y-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
              <span className="text-slate-400 block text-[11px] font-mono">Affected Anatomical Brain Regions:</span>
              <div className="flex flex-wrap gap-2">
                {digitalTwin.affectedBrainRegions.map((region) => (
                  <span key={region} className="badge-rose">
                    {region}
                  </span>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
              <span className="text-slate-400 block text-[11px] font-mono">Active Synaptic Pathways:</span>
              <div className="flex flex-wrap gap-2">
                {digitalTwin.activePathways.map((pathway) => (
                  <span key={pathway} className="badge-emerald">
                    {pathway}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="glass-card p-6 space-y-4 border border-slate-800">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-base text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
              PREDICTIVE RECOVERY TRAJECTORY
            </h3>

            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800 text-[10px]">
              <button
                onClick={() => setActiveCurveTab('30day')}
                className={`px-2.5 py-1 rounded font-bold ${
                  activeCurveTab === '30day' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                30 Days
              </button>
              <button
                onClick={() => setActiveCurveTab('90day')}
                className={`px-2.5 py-1 rounded font-bold ${
                  activeCurveTab === '90day' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                90 Days
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <div className="relative w-full h-44 bg-slate-950 rounded-xl p-4 border border-slate-800 flex items-end justify-between">
              {digitalTwin.motorRecoveryCurve.map((pt, idx) => (
                <div key={idx} className="flex flex-col items-center gap-2 flex-1 group relative">
                  <div className="absolute -top-8 bg-slate-900 border border-cyan-500/40 text-[10px] text-cyan-300 px-2 py-0.5 rounded opacity-0 group-hover:opacity-100 transition whitespace-nowrap font-mono z-10">
                    Day {pt.day}: {pt.actual > 0 ? `Actual ${pt.actual}%` : `Pred ${pt.predicted}%`}
                  </div>

                  <div className="w-full flex justify-center items-end h-28 gap-1">
                    {pt.actual > 0 && (
                      <div
                        className="w-3 bg-gradient-to-t from-cyan-500 to-blue-400 rounded-t transition-all duration-500"
                        style={{ height: `${pt.actual}%` }}
                      />
                    )}

                    <div
                      className="w-3 bg-slate-800 border border-slate-700 rounded-t transition-all duration-500"
                      style={{ height: `${pt.predicted}%` }}
                    />
                  </div>

                  <span className="text-[10px] font-mono text-slate-500">Day {pt.day}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-cyan-400 inline-block" />
                <span>Actual Recorded Progress</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-slate-800 border border-slate-700 inline-block" />
                <span>Illustrative recovery overview</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
