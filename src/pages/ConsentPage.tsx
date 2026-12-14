import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const ConsentPage: React.FC = () => {
  const { consent, patientProfile, saveConsent, signOut } = useAuth();
  const navigate = useNavigate();

  const [healthData, setHealthData] = useState(consent?.health_data ?? true);
  const [analysis, setAnalysis] = useState(consent?.analysis ?? true);
  const [sharing, setSharing] = useState(consent?.sharing_with_care_team ?? false);
  const [notifications, setNotifications] = useState(consent?.notifications ?? true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !healthData) return;
    setError(null);
    setSubmitting(true);
    try {
      await saveConsent({
        health_data: healthData,
        analysis,
        sharing_with_care_team: sharing,
        notifications,
      });
      navigate(patientProfile ? '/dashboard' : '/onboarding', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save consent preferences.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center p-4 sm:p-6">
      <form onSubmit={handleSubmit} className="w-full max-w-xl ns-card p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#00BFA5]/15 text-[#00BFA5]">
            <Activity className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#00BFA5]">
              Health Data &amp; Medical Disclaimer
            </h1>
            <p className="text-xs text-[#B0BDCE]">Required consent before recording health metrics</p>
          </div>
        </div>

        <div className="rounded-xl border border-[#2A354D] bg-[#111827] p-4 space-y-2 text-xs text-[#B0BDCE] leading-relaxed">
          <p className="text-sm font-medium text-[#E8EDF5]">
            Scores are estimates and not a substitute for medical advice.
          </p>
          <p>
            Your recovery records are stored in your encrypted NeuroSync database and shared only with
            therapists or caregivers you invite via a 6-character invite code.
          </p>
        </div>

        <div className="space-y-3">
          <label className="flex items-start justify-between gap-3 rounded-xl border border-[#2A354D] bg-[#111827] p-4 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-[#E8EDF5]">
                Health Data Storage (Required)
              </p>
              <p className="mt-0.5 text-xs text-[#B0BDCE]">
                Store daily symptom logs, clinical tests, and exercise sessions.
              </p>
            </div>
            <input
              type="checkbox"
              checked={healthData}
              onChange={(e) => setHealthData(e.target.checked)}
              className="mt-1 h-5 w-5 accent-[#00BFA5]"
            />
          </label>

          <label className="flex items-start justify-between gap-3 rounded-xl border border-[#2A354D] bg-[#111827] p-4 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-[#E8EDF5]">Recovery Index &amp; Insights</p>
              <p className="mt-0.5 text-xs text-[#B0BDCE]">
                Allow automated computation of Recovery Index and trend summaries.
              </p>
            </div>
            <input
              type="checkbox"
              checked={analysis}
              onChange={(e) => setAnalysis(e.target.checked)}
              className="mt-1 h-5 w-5 accent-[#00BFA5]"
            />
          </label>

          <label className="flex items-start justify-between gap-3 rounded-xl border border-[#2A354D] bg-[#111827] p-4 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-[#E8EDF5]">Share with Linked Care Team</p>
              <p className="mt-0.5 text-xs text-[#B0BDCE]">
                Allow linked therapists and caregivers to view your live recovery dashboard.
              </p>
            </div>
            <input
              type="checkbox"
              checked={sharing}
              onChange={(e) => setSharing(e.target.checked)}
              className="mt-1 h-5 w-5 accent-[#00BFA5]"
            />
          </label>

          <label className="flex items-start justify-between gap-3 rounded-xl border border-[#2A354D] bg-[#111827] p-4 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-[#E8EDF5]">Rehab Reminders</p>
              <p className="mt-0.5 text-xs text-[#B0BDCE]">
                Enable scheduled reminders for daily check-ins and exercises.
              </p>
            </div>
            <input
              type="checkbox"
              checked={notifications}
              onChange={(e) => setNotifications(e.target.checked)}
              className="mt-1 h-5 w-5 accent-[#00BFA5]"
            />
          </label>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#FF5252]/40 bg-[#FF5252]/10 px-3.5 py-2.5 text-xs text-[#FF8A8A]"
          >
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void signOut()}
            className="ns-btn-secondary ns-touch-target"
          >
            Sign Out
          </button>
          <button
            type="submit"
            disabled={!healthData || submitting}
            className="ns-btn-primary ns-touch-target flex-1 sm:flex-none"
          >
            <ShieldCheck className="h-4 w-4" />
            {submitting ? 'Saving...' : 'Agree & Continue'}
          </button>
        </div>
      </form>
    </div>
  );
};
