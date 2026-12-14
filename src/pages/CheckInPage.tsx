import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Save } from 'lucide-react';
import { Layout } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { usePatientDashboardQueries } from '../hooks/usePatientData';
import { usePatientRealtime } from '../hooks/usePatientRealtime';
import { formatHumanError, refreshRecoveryIndex, requireSupabase } from '../lib/supabase';
import type { AssistanceLevel } from '../types/database';

interface SliderInputProps {
  id: string;
  label: string;
  value: number;
  onChange: (val: number) => void;
  lowText: string;
  highText: string;
  warnHigh?: boolean;
}

const SliderInput: React.FC<SliderInputProps> = ({
  id,
  label,
  value,
  onChange,
  lowText,
  highText,
  warnHigh = false,
}) => {
  const valueColor = warnHigh
    ? value >= 8
      ? 'text-[#FF5252]'
      : value >= 5
        ? 'text-[#FFAB00]'
        : 'text-[#00E676]'
    : 'text-[#00BFA5]';

  return (
    <div className="rounded-xl border border-[#2A354D] bg-[#111827] p-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-[#E8EDF5]">
          {label}
        </label>
        <span className={`font-mono text-base font-bold tabular-nums ${valueColor}`}>
          {value} / 10
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={1}
        max={10}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full min-h-[44px] accent-[#00BFA5] cursor-pointer"
      />
      <div className="flex justify-between text-xs text-[#B0BDCE]">
        <span>{lowText}</span>
        <span>{highText}</span>
      </div>
    </div>
  );
};

export const CheckInPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const realtimeStatus = usePatientRealtime(user?.id);
  const { logsQuery } = usePatientDashboardQueries(user?.id);

  const todayStr = new Date().toISOString().slice(0, 10);
  const existingToday = (logsQuery.data ?? []).find((l) => l.log_date === todayStr) ?? null;

  const [sleepHours, setSleepHours] = useState('7.5');
  const [medicationTaken, setMedicationTaken] = useState(true);
  const [mobility, setMobility] = useState(6);
  const [pain, setPain] = useState(2);
  const [fatigue, setFatigue] = useState(3);
  const [spasticity, setSpasticity] = useState(3);
  const [moodFocus, setMoodFocus] = useState(7);
  const [assistance, setAssistance] = useState<AssistanceLevel>('independent');
  const [formError, setFormError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    if (!existingToday) return;
    setSleepHours(String(existingToday.sleep_hours));
    setMedicationTaken(existingToday.medication_taken);
    setMobility(existingToday.mobility);
    setPain(existingToday.pain);
    setFatigue(existingToday.fatigue);
    setSpasticity(existingToday.spasticity);
    setMoodFocus(existingToday.mood_focus);
    setAssistance(existingToday.assistance);
  }, [existingToday]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('You must be signed in.');
      const sleepNum = Number(sleepHours);
      if (!Number.isFinite(sleepNum) || sleepNum < 0 || sleepNum > 24) {
        throw new Error('Sleep hours must be between 0 and 24.');
      }

      const client = requireSupabase();
      const payload = {
        patient_id: user.id,
        log_date: todayStr,
        sleep_hours: Math.round(sleepNum * 10) / 10,
        medication_taken: medicationTaken,
        mobility,
        pain,
        fatigue,
        spasticity,
        mood_focus: moodFocus,
        assistance,
      };

      if (existingToday) {
        const { error } = await client
          .from('daily_logs')
          .update(payload)
          .eq('id', existingToday.id);
        if (error) throw new Error(formatHumanError(error));
      } else {
        const { error } = await client.from('daily_logs').insert(payload);
        if (error) throw new Error(formatHumanError(error));
      }

      return await refreshRecoveryIndex(client, user.id);
    },
    onSuccess: (recoveryWarning) => {
      setFormError(recoveryWarning);
      setSavedBanner(true);
      void queryClient.invalidateQueries({ queryKey: ['patient', user?.id, 'daily_logs'] });
      void queryClient.invalidateQueries({ queryKey: ['patient', user?.id, 'recovery_index'] });
      void queryClient.invalidateQueries({ queryKey: ['patient', user?.id, 'alerts'] });
    },
    onError: (err) => {
      setSavedBanner(false);
      setFormError(err instanceof Error ? err.message : 'Unable to save daily check-in.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (saveMutation.isPending) return;
    setFormError(null);
    setSavedBanner(false);
    saveMutation.mutate();
  };

  return (
    <Layout realtimeStatus={realtimeStatus}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#E8EDF5]">Daily Wellness Check-In</h1>
          <p className="mt-1 text-sm text-[#B0BDCE]">
            {existingToday
              ? `Editing today's check-in (${todayStr}). One entry per day keeps your recovery index accurate.`
              : `Log today's symptoms (${todayStr}) to update your Recovery Index in real time.`}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="ns-card p-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="checkin-sleep" className="block text-xs font-medium text-[#B0BDCE]">
                Hours slept (0 to 24)
              </label>
              <input
                id="checkin-sleep"
                type="number"
                step="0.5"
                min={0}
                max={24}
                required
                value={sleepHours}
                onChange={(e) => setSleepHours(e.target.value)}
                className="ns-input ns-touch-target mt-1.5 font-mono"
              />
            </div>

            <div>
              <label
                htmlFor="checkin-assistance"
                className="block text-xs font-medium text-[#B0BDCE]"
              >
                Caregiver assistance
              </label>
              <select
                id="checkin-assistance"
                value={assistance}
                onChange={(e) => setAssistance(e.target.value as AssistanceLevel)}
                className="ns-input ns-touch-target mt-1.5"
              >
                <option value="independent">Independent</option>
                <option value="minimal">Minimal Help</option>
                <option value="full">Full Assistance</option>
              </select>
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 rounded-xl border border-[#2A354D] bg-[#111827] p-4 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-[#E8EDF5]">Prescribed medication taken</p>
              <p className="text-xs text-[#B0BDCE]">
                Confirm whether today&apos;s scheduled doses were taken
              </p>
            </div>
            <input
              type="checkbox"
              checked={medicationTaken}
              onChange={(e) => setMedicationTaken(e.target.checked)}
              className="h-5 w-5 accent-[#00BFA5]"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <SliderInput
              id="slider-mobility"
              label="Mobility"
              value={mobility}
              onChange={setMobility}
              lowText="1 · Very limited"
              highText="10 · Independent"
            />
            <SliderInput
              id="slider-mood"
              label="Mood &amp; Cognitive Focus"
              value={moodFocus}
              onChange={setMoodFocus}
              lowText="1 · Foggy / low"
              highText="10 · Sharp / steady"
            />
            <SliderInput
              id="slider-pain"
              label="Pain"
              value={pain}
              onChange={setPain}
              lowText="1 · None"
              highText="10 · Severe (8+ triggers alert)"
              warnHigh
            />
            <SliderInput
              id="slider-fatigue"
              label="Fatigue"
              value={fatigue}
              onChange={setFatigue}
              lowText="1 · Rested"
              highText="10 · Exhausted"
              warnHigh
            />
            <div className="sm:col-span-2">
              <SliderInput
                id="slider-spasticity"
                label="Spasticity / Stiffness"
                value={spasticity}
                onChange={setSpasticity}
                lowText="1 · Relaxed"
                highText="10 · Severe stiffness (8+ triggers alert)"
                warnHigh
              />
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-[#FF5252]/40 bg-[#FF5252]/10 px-4 py-3 text-xs text-[#FF8A8A]"
            >
              {formError}
            </div>
          )}

          {savedBanner && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-[#00E676]/40 bg-[#00E676]/10 px-4 py-3 text-xs text-[#00E676]"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Check-in saved to Supabase and Recovery Index recalculated across your devices.
              </span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="ns-btn-primary ns-touch-target w-full sm:w-auto"
            >
              <Save className="h-4 w-4" />
              {saveMutation.isPending
                ? 'Saving Check-In...'
                : existingToday
                  ? 'Update Today’s Check-In'
                  : 'Save Daily Check-In'}
            </button>
          </div>
        </form>
      </div>
    </Layout>
  );
};
