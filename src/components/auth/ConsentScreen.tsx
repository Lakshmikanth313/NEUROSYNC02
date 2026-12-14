import React, { useState } from 'react';
import { Activity, ShieldCheck } from 'lucide-react';
import { neurosyncStore } from '../../services/neurosyncStore';

interface ConsentScreenProps {
  onAccept?: () => void;
}

export const ConsentScreen: React.FC<ConsentScreenProps> = ({ onAccept }) => {
  const [checked, setChecked] = useState(false);

  const handleContinue = () => {
    neurosyncStore.acceptInitialConsent();
    onAccept?.();
  };

  return (
    <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center p-6">
      <div className="w-full max-w-xl ns-card p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#00BFA5]/15 text-[#00BFA5]">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#00BFA5] tracking-tight">
              Health Data &amp; Medical Disclaimer
            </h1>
            <p className="text-xs text-[#B0BDCE]">NeuroSync Stroke Rehabilitation</p>
          </div>
        </div>

        <div className="rounded-xl border border-[#2A354D] bg-[#111827] p-5 space-y-3 text-sm text-[#E8EDF5] leading-relaxed">
          <p>
            NeuroSync collects your rehabilitation exercises, daily symptom check-ins, and motion
            sensor readings to support stroke-recovery tracking.
          </p>
          <ul className="list-disc pl-5 space-y-2 text-[#B0BDCE]">
            <li>
              Your data is stored securely in this workspace and shared only with caregivers or
              therapists you explicitly invite.
            </li>
            <li>Recovery scores and summaries are estimates, NOT medical advice.</li>
            <li>
              Always consult your physician or licensed therapist before changing your
              rehabilitation regimen.
            </li>
          </ul>
        </div>

        <label className="flex items-start gap-3 cursor-pointer select-none rounded-xl border border-[#2A354D] bg-[#111827]/70 p-4 hover:border-[#00BFA5]/50 transition-colors">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#00BFA5] cursor-pointer"
          />
          <span className="text-sm text-[#E8EDF5]">
            I understand and consent to health data tracking for recovery support (not medical
            advice).
          </span>
        </label>

        <button
          type="button"
          disabled={!checked}
          onClick={handleContinue}
          className="ns-btn-primary w-full py-3 text-base"
        >
          <ShieldCheck className="h-4 w-4" />
          Agree &amp; Continue
        </button>
      </div>
    </div>
  );
};
