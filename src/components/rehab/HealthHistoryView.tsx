import React, { useMemo } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNeuroSyncState } from '../../hooks/useNeuroSyncState';
import { LineSeriesChart } from '../charts/SimpleCharts';

interface HealthHistoryViewProps {
  patientId: string;
  onBack: () => void;
}

export const HealthHistoryView: React.FC<HealthHistoryViewProps> = ({ patientId, onBack }) => {
  const state = useNeuroSyncState();

  const logs = useMemo(
    () =>
      state.dailyLogs
        .filter((d) => d.patientId === patientId)
        .sort((a, b) => a.logDate.localeCompare(b.logDate))
        .slice(-30),
    [state.dailyLogs, patientId],
  );

  const labels = logs.map((l) => l.logDate.slice(5));
  const series = [
    { id: 'mobility', label: 'Mobility', color: '#00BFA5', values: logs.map((l) => l.mobility) },
    { id: 'mood', label: 'Mood & Focus', color: '#0D9CFF', values: logs.map((l) => l.moodFocus) },
    { id: 'pain', label: 'Pain', color: '#FF5252', values: logs.map((l) => l.pain) },
    { id: 'fatigue', label: 'Fatigue', color: '#FFAB00', values: logs.map((l) => l.fatigue) },
    { id: 'spasticity', label: 'Spasticity', color: '#7C4DFF', values: logs.map((l) => l.spasticity) },
  ];

  const reversedLogs = [...logs].reverse();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A354D] bg-[#1A2235] px-3 py-1.5 text-sm font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <div>
          <h1 className="text-xl font-bold text-[#E8EDF5]">Health History Trends</h1>
          <p className="text-xs text-[#B0BDCE]">
            Chronological symptom and wellness scores from your last 30 daily logs
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-5">
        <h2 className="mb-3 text-base font-semibold text-[#E8EDF5]">Daily Check-In Metrics (1–10)</h2>
        <LineSeriesChart
          labels={labels}
          series={series}
          yMin={0}
          yMax={10}
          height={260}
          emptyMessage="No daily logs recorded yet."
        />
      </div>

      <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] overflow-hidden">
        <div className="border-b border-[#2A354D] px-5 py-3.5">
          <h2 className="text-base font-semibold text-[#E8EDF5]">Daily Log Entries</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#2A354D] bg-[#111827] text-xs uppercase text-[#B0BDCE]">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Sleep</th>
                <th className="px-4 py-3">Meds</th>
                <th className="px-4 py-3">Mobility</th>
                <th className="px-4 py-3">Pain</th>
                <th className="px-4 py-3">Fatigue</th>
                <th className="px-4 py-3">Spasticity</th>
                <th className="px-4 py-3">Mood</th>
                <th className="px-4 py-3">Assistance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2A354D]">
              {reversedLogs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-sm text-[#B0BDCE]">
                    No daily check-ins recorded yet.
                  </td>
                </tr>
              ) : (
                reversedLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#222D45]/40">
                    <td className="px-4 py-3 font-mono text-xs text-[#E8EDF5]">{log.logDate}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[#E8EDF5]">
                      {log.sleepHours}h
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className={log.medicationTaken ? 'text-[#00E676]' : 'text-[#FFAB00]'}>
                        {log.medicationTaken ? 'Taken' : 'Missed'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[#00BFA5]">{log.mobility}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[#FF5252]">{log.pain}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[#FFAB00]">{log.fatigue}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[#7C4DFF]">
                      {log.spasticity}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[#0D9CFF]">
                      {log.moodFocus}
                    </td>
                    <td className="px-4 py-3 capitalize text-xs text-[#B0BDCE]">
                      {log.assistance}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
