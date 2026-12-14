import React, { useState } from 'react';
import { Calendar, Check } from 'lucide-react';
import { neurosyncStore } from '../../services/neurosyncStore';
import type { AffectedSide, StrokeType, UserAccount } from '../../types/neurosync';

interface OnboardingScreenProps {
  user: UserAccount;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ user }) => {
  const [strokeDate, setStrokeDate] = useState(
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  );
  const [affectedSide, setAffectedSide] = useState<AffectedSide>('left');
  const [strokeType, setStrokeType] = useState<StrokeType>('ischemic');
  const [goals, setGoals] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!strokeDate) {
      setError('Please select the stroke date.');
      return;
    }
    neurosyncStore.savePatientProfile({
      userId: user.id,
      strokeDate,
      affectedSide,
      strokeType,
      goals: goals.trim() || 'Improve daily independence and motor coordination',
    });
  };

  return (
    <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center p-6">
      <form onSubmit={handleSave} className="w-full max-w-lg ns-card p-8 space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-[#00BFA5]">Patient Profile Setup</h1>
          <p className="text-sm text-[#B0BDCE] mt-1">
            Welcome, {user.fullName}. Configure your stroke rehabilitation baseline.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-[#FF5252]/40 bg-[#FF5252]/10 px-3 py-2 text-xs text-[#FF9E9E]">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#B0BDCE] mb-1.5">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              Stroke Date
            </span>
          </label>
          <input
            type="date"
            className="ns-input font-mono"
            value={strokeDate}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setStrokeDate(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#B0BDCE] mb-1.5">
              Affected Side
            </label>
            <select
              className="ns-input"
              value={affectedSide}
              onChange={(e) => setAffectedSide(e.target.value as AffectedSide)}
            >
              <option value="left">Left</option>
              <option value="right">Right</option>
              <option value="bilateral">Bilateral</option>
              <option value="unsure">Unsure</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#B0BDCE] mb-1.5">
              Stroke Type
            </label>
            <select
              className="ns-input"
              value={strokeType}
              onChange={(e) => setStrokeType(e.target.value as StrokeType)}
            >
              <option value="ischemic">Ischemic</option>
              <option value="hemorrhagic">Hemorrhagic</option>
              <option value="tia">TIA</option>
              <option value="unsure">Unsure</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#B0BDCE] mb-1.5">
            Rehabilitation Goals
          </label>
          <textarea
            rows={3}
            className="ns-input"
            value={goals}
            onChange={(e) => setGoals(e.target.value)}
            placeholder="Improve daily independence and motor coordination"
          />
        </div>

        <button type="submit" className="ns-btn-primary w-full py-2.5">
          <Check className="h-4 w-4" />
          Save Profile
        </button>
      </form>
    </div>
  );
};
