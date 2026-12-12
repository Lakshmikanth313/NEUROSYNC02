import React, { useEffect, useState } from 'react';
import type { SymptomLog } from '../types';
import { ClipboardList, Plus } from 'lucide-react';

interface SymptomsTrackerViewProps {
  patientId: string;
  logs: SymptomLog[];
  onAddLog: (log: Omit<SymptomLog, 'id'>) => Promise<SymptomLog>;
}

export const SymptomsTrackerView: React.FC<SymptomsTrackerViewProps> = ({ patientId, logs, onAddLog }) => {
  const [symptomList, setSymptomList] = useState<SymptomLog[]>(logs);
  const [symptomType, setSymptomType] = useState<SymptomLog['symptomType']>('Tremor');
  const [severity, setSeverity] = useState<number>(4);
  const [triggers, setTriggers] = useState<string>('Morning fatigue, Coffee');
  const [notes, setNotes] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => setSymptomList(logs), [logs]);

  const handleAddSymptom = async (e: React.FormEvent) => {
    e.preventDefault();
    const triggerArr = triggers.split(',').map((t) => t.trim()).filter(Boolean);

    setErrorMessage(null);
    try {
      const newLog = await onAddLog({
        patientId,
        date: new Date().toISOString().split('T')[0],
        symptomType,
        severity,
        triggers: triggerArr,
        notes
      });
      setSymptomList((previous) => [newLog, ...previous]);
      setNotes('');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to save symptom log.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 p-6 glass-card border border-blue-500/20">
        <div>
          <div className="flex items-center gap-2">
            <span className="badge-cyan text-[10px] font-mono">MEDICAL DIARY</span>
          </div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            SYMPTOM & TRIGGER <span className="gradient-text">JOURNAL</span>
          </h2>
          <p className="text-xs text-slate-400">
            Record symptoms to discuss with your care team. Entries are not used to diagnose or predict risk.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="glass-card p-6 border border-slate-800 space-y-4">
          <h3 className="font-extrabold text-base text-white flex items-center gap-2">
            <Plus className="w-5 h-5 text-cyan-400" />
            NEW SYMPTOM ENTRY
          </h3>

          <form onSubmit={handleAddSymptom} className="space-y-4 text-xs">
            {errorMessage && <p role="alert" className="text-rose-400">{errorMessage}</p>}
            <div className="space-y-1.5">
              <label className="text-slate-300 font-bold block">Symptom Type</label>
              <select
                value={symptomType}
                onChange={(e) => setSymptomType(e.target.value as any)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-white font-medium focus:border-cyan-400"
              >
                <option value="Tremor">Tremor</option>
                <option value="Facial Droop">Facial Droop</option>
                <option value="Speech Slur">Speech Slur</option>
                <option value="Dizziness">Dizziness</option>
                <option value="Muscle Stiffness">Muscle Stiffness</option>
                <option value="Fatigue">Fatigue</option>
                <option value="Memory Fog">Memory Fog</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-slate-300 font-bold">
                <span>Severity Scale (1 - 10)</span>
                <span className="text-cyan-400 font-mono">{severity} / 10</span>
              </div>
              <input
                type="range"
                min="1"
                max="10"
                value={severity}
                onChange={(e) => setSeverity(Number(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-300 font-bold block">Observed Triggers (comma separated)</label>
              <input
                type="text"
                value={triggers}
                onChange={(e) => setTriggers(e.target.value)}
                placeholder="e.g. Cold weather, Fatigue"
                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-white placeholder-slate-500 focus:border-cyan-400"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-300 font-bold block">Detailed Observations / Context</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                placeholder="Describe duration, affected limb, or relief methods..."
                className="w-full bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-white placeholder-slate-500 focus:border-cyan-400"
              />
            </div>

            <button type="submit" className="btn-primary w-full text-xs justify-center py-2.5">
              Save Symptom Log
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 glass-card p-6 border border-slate-800 space-y-4">
          <h3 className="font-extrabold text-base text-white flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-emerald-400" />
            RECENT SYMPTOM TIMELINE HISTORY
          </h3>

          <div className="space-y-3">
            {symptomList.map((log) => (
              <div key={log.id} className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-sm text-white">{log.symptomType}</span>
                    <span className={log.severity > 6 ? 'badge-rose' : log.severity > 3 ? 'badge-amber' : 'badge-cyan'}>
                      Severity {log.severity}/10
                    </span>
                  </div>

                  <span className="text-xs font-mono text-slate-400">{log.date}</span>
                </div>

                <p className="text-xs text-slate-300">{log.notes}</p>

                {log.triggers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] text-slate-500 font-mono">Triggers:</span>
                    {log.triggers.map((t) => (
                      <span key={t} className="badge-cyan text-[9px]">
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
