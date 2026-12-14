import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Sparkles } from 'lucide-react';
import { useNeuroSyncState } from '../../hooks/useNeuroSyncState';
import { neurosyncStore } from '../../services/neurosyncStore';
import type { AssistanceLevel } from '../../types/neurosync';

interface DailyCheckinViewProps {
  patientId: string;
  onBack: () => void;
}

interface SliderFieldProps {
  label: string;
  value: number;
  onChange: (val: number) => void;
  lowLabel: string;
  highLabel: string;
  invertAccent?: boolean;
}

const SliderField: React.FC<SliderFieldProps> = ({
  label,
  value,
  onChange,
  lowLabel,
  highLabel,
  invertAccent = false,
}) => {
  const accentColor = invertAccent
    ? value >= 8
      ? 'text-[#FF5252]'
      : value >= 5
        ? 'text-[#FFAB00]'
        : 'text-[#00E676]'
    : 'text-[#00BFA5]';

  return (
    <div className="rounded-lg border border-[#2A354D] bg-[#111827] p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-[#E8EDF5]">{label}</span>
        <span className={`font-mono text-base font-bold tabular-nums ${accentColor}`}>
          {value} / 10
        </span>
      </div>
      <input
        type="range"
        min={1}
        max={10}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2.5 w-full accent-[#00BFA5] cursor-pointer"
      />
      <div className="mt-1 flex justify-between text-[11px] text-[#B0BDCE]">
        <span>{lowLabel}</span>
        <span>{highLabel}</span>
      </div>
    </div>
  );
};

export const DailyCheckinView: React.FC<DailyCheckinViewProps> = ({ patientId, onBack }) => {
  const state = useNeuroSyncState();
  const todayStr = new Date().toISOString().slice(0, 10);

  const [logDate, setLogDate] = useState(todayStr);
  const [sleepHours, setSleepHours] = useState('7.5');
  const [medicationTaken, setMedicationTaken] = useState(true);
  const [mobility, setMobility] = useState(7);
  const [pain, setPain] = useState(2);
  const [fatigue, setFatigue] = useState(3);
  const [spasticity, setSpasticity] = useState(3);
  const [moodFocus, setMoodFocus] = useState(7);
  const [assistance, setAssistance] = useState<AssistanceLevel>('independent');
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const existing = state.dailyLogs.find(
      (d) => d.patientId === patientId && d.logDate === logDate,
    );
    if (existing) {
      setSleepHours(String(existing.sleepHours));
      setMedicationTaken(existing.medicationTaken);
      setMobility(existing.mobility);
      setPain(existing.pain);
      setFatigue(existing.fatigue);
      setSpasticity(existing.spasticity);
      setMoodFocus(existing.moodFocus);
      setAssistance(existing.assistance);
    }
  }, [logDate, patientId, state.dailyLogs]);

  const recovery = state.recoveryIndices.find((r) => r.patientId === patientId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const sleepNum = Number(sleepHours);
    if (!Number.isFinite(sleepNum) || sleepNum < 0 || sleepNum > 24) {
      setError('Sleep hours must be between 0 and 24.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(logDate)) {
      setError('Enter a valid date in YYYY-MM-DD format.');
      return;
    }

    neurosyncStore.saveDailyLog({
      patientId,
      logDate,
      sleepHours: Math.round(sleepNum * 10) / 10,
      medicationTaken,
      mobility,
      pain,
      fatigue,
      spasticity,
      moodFocus,
      assistance,
    });
    setSavedNotice(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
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
            <h1 className="text-xl font-bold text-[#E8EDF5]">Daily Wellness Check-In</h1>
            <p className="text-xs text-[#B0BDCE]">
              Record symptoms, sleep, medication, and mobility to update your Recovery Index
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 space-y-4 rounded-xl border border-[#2A354D] bg-[#1A2235] p-5"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-[#B0BDCE]" htmlFor="checkin-date">
                Log Date
              </label>
              <input
                id="checkin-date"
                type="date"
                max={todayStr}
                value={logDate}
                onChange={(e) => {
                  setSavedNotice(false);
                  setLogDate(e.target.value);
                }}
                className="mt-1.5 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5] focus:border-[#00BFA5] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#B0BDCE]" htmlFor="checkin-sleep">
                Sleep Hours (0–24)
              </label>
              <input
                id="checkin-sleep"
                type="number"
                step="0.5"
                min={0}
                max={24}
                value={sleepHours}
                onChange={(e) => {
                  setSavedNotice(false);
                  setSleepHours(e.target.value);
                }}
                className="mt-1.5 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 font-mono text-sm text-[#E8EDF5] focus:border-[#00BFA5] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#B0BDCE]" htmlFor="checkin-assist">
                Assistance Needed
              </label>
              <select
                id="checkin-assist"
                value={assistance}
                onChange={(e) => {
                  setSavedNotice(false);
                  setAssistance(e.target.value as AssistanceLevel);
                }}
                className="mt-1.5 w-full rounded-lg border border-[#2A354D] bg-[#111827] px-3 py-2 text-sm text-[#E8EDF5] focus:border-[#00BFA5] focus:outline-none"
              >
                <option value="independent">Independent</option>
                <option value="minimal">Minimal assistance</option>
                <option value="full">Full assistance</option>
              </select>
            </div>
          </div>

          <label className="flex items-center justify-between rounded-lg border border-[#2A354D] bg-[#111827] px-4 py-3 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-[#E8EDF5]">Prescribed Medication Taken</p>
              <p className="text-xs text-[#B0BDCE]">
                Confirm whether today&apos;s scheduled medications were taken on time
              </p>
            </div>
            <input
              type="checkbox"
              checked={medicationTaken}
              onChange={(e) => {
                setSavedNotice(false);
                setMedicationTaken(e.target.checked);
              }}
              className="h-5 w-5 accent-[#00BFA5]"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SliderField
              label="Mobility Confidence"
              value={mobility}
              onChange={(v) => {
                setSavedNotice(false);
                setMobility(v);
              }}
              lowLabel="1 · Very limited"
              highLabel="10 · Steady"
            />
            <SliderField
              label="Mood &amp; Focus"
              value={moodFocus}
              onChange={(v) => {
                setSavedNotice(false);
                setMoodFocus(v);
              }}
              lowLabel="1 · Foggy"
              highLabel="10 · Clear"
            />
            <SliderField
              label="Pain Level"
              value={pain}
              onChange={(v) => {
                setSavedNotice(false);
                setPain(v);
              }}
              lowLabel="1 · None"
              highLabel="10 · Severe (triggers alert at 8+)"
              invertAccent
            />
            <SliderField
              label="Fatigue Level"
              value={fatigue}
              onChange={(v) => {
                setSavedNotice(false);
                setFatigue(v);
              }}
              lowLabel="1 · Rested"
              highLabel="10 · Exhausted"
              invertAccent
            />
            <div className="sm:col-span-2">
              <SliderField
                label="Muscle Spasticity / Stiffness"
                value={spasticity}
                onChange={(v) => {
                  setSavedNotice(false);
                  setSpasticity(v);
                }}
                lowLabel="1 · Relaxed"
                highLabel="10 · Severe stiffness (triggers alert at 8+)"
                invertAccent
              />
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-[#FF5252]/40 bg-[#FF5252]/10 px-3 py-2 text-sm text-[#FF5252]">
              {error}
            </p>
          )}

          {savedNotice && (
            <div className="flex items-center gap-2 rounded-lg border border-[#00E676]/40 bg-[#00E676]/10 px-3 py-2 text-sm text-[#00E676]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Daily check-in saved and Recovery Index recalculated.</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              className="rounded-lg bg-[#00BFA5] px-5 py-2.5 text-sm font-semibold text-[#0A0E1A] hover:bg-[#5DF2D6] transition-colors cursor-pointer"
            >
              Save Check-In &amp; Update Index
            </button>
          </div>
        </form>

        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-xl border border-[#2A354D] bg-[#1A2235] p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B0BDCE]">
              <Sparkles className="h-4 w-4 text-[#00BFA5]" />
              Updated Recovery Snapshot
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-mono text-4xl font-bold tabular-nums text-[#E8EDF5]">
                {recovery?.overallRecoveryIndex ?? '—'}
              </span>
              <span className="font-mono text-sm text-[#B0BDCE]">/ 100</span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#E8EDF5]">
              {recovery?.ruleSummary ?? 'Save today’s log to calculate your updated index.'}
            </p>
            {recovery && recovery.suggestions.length > 0 && (
              <ul className="mt-4 space-y-2 border-t border-[#2A354D] pt-3">
                {recovery.suggestions.map((suggestion, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs text-[#B0BDCE]">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00BFA5]" />
                    <span>{suggestion}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
