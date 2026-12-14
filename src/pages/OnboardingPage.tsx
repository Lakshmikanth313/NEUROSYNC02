import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AffectedSide, StrokeType } from '../types/database';

export const OnboardingPage: React.FC = () => {
  const { profile, savePatientProfile } = useAuth();
  const navigate = useNavigate();

  const todayStr = new Date().toISOString().slice(0, 10);
  const [strokeDate, setStrokeDate] = useState(todayStr);
  const [affectedSide, setAffectedSide] = useState<AffectedSide>('left');
  const [strokeType, setStrokeType] = useState<StrokeType>('ischemic');
  const [goals, setGoals] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    if (!strokeDate || !/^\d{4}-\d{2}-\d{2}$/.test(strokeDate)) {
      setError('Please enter a valid stroke date.');
      return;
    }

    setSubmitting(true);
    try {
      await savePatientProfile({
        strokeDate,
        affectedSide,
        strokeType,
        goals,
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save patient profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center p-4 sm:p-6">
      <form onSubmit={handleSubmit} className="w-full max-w-xl ns-card p-6 sm:p-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#E8EDF5]">
            Welcome, {profile?.full_name ?? 'Patient'}
          </h1>
          <p className="mt-1 text-sm text-[#B0BDCE]">
            Set up your stroke recovery profile to personalize your baseline and exercises.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="onboard-date" className="block text-xs font-medium text-[#B0BDCE]">
              Stroke date
            </label>
            <input
              id="onboard-date"
              type="date"
              max={todayStr}
              required
              value={strokeDate}
              onChange={(e) => setStrokeDate(e.target.value)}
              className="ns-input ns-touch-target mt-1.5"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[#B0BDCE]">Affected side</span>
            <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['left', 'right', 'bilateral', 'unsure'] as AffectedSide[]).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setAffectedSide(side)}
                  className={`ns-touch-target rounded-lg border px-3 py-2 text-xs font-semibold capitalize cursor-pointer ${
                    affectedSide === side
                      ? 'border-[#00BFA5] bg-[#00BFA5]/15 text-[#5DF2D6]'
                      : 'border-[#2A354D] bg-[#111827] text-[#B0BDCE]'
                  }`}
                >
                  {side}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#B0BDCE]">Stroke type</span>
            <div className="mt-1.5 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['ischemic', 'hemorrhagic', 'tia', 'unsure'] as StrokeType[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStrokeType(st)}
                  className={`ns-touch-target rounded-lg border px-3 py-2 text-xs font-semibold uppercase cursor-pointer ${
                    strokeType === st
                      ? 'border-[#00BFA5] bg-[#00BFA5]/15 text-[#5DF2D6]'
                      : 'border-[#2A354D] bg-[#111827] text-[#B0BDCE]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="onboard-goals" className="block text-xs font-medium text-[#B0BDCE]">
              Personal rehabilitation goals
            </label>
            <textarea
              id="onboard-goals"
              rows={3}
              value={goals}
              onChange={(e) => setGoals(e.target.value)}
              placeholder="e.g. Lift left arm comfortably and walk stairs safely."
              className="ns-input mt-1.5"
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#FF5252]/40 bg-[#FF5252]/10 px-3.5 py-2.5 text-xs text-[#FF8A8A]"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="ns-btn-primary ns-touch-target w-full"
        >
          {submitting ? 'Saving Profile...' : 'Continue to Dashboard'}
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
};
