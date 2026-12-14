import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Layout } from '../components/Layout';

export const LegalInfoPage: React.FC<{ mode: 'privacy' | 'disclaimer' }> = ({ mode }) => {
  const isPrivacy = mode === 'privacy';

  return (
    <Layout realtimeStatus="idle">
      <div className="mx-auto max-w-3xl ns-card p-6 sm:p-8 space-y-5">
        <Link to="/care" className="ns-btn-secondary ns-touch-target text-xs w-fit">
          <ArrowLeft className="h-4 w-4" />
          Back to Care &amp; Privacy
        </Link>

        <h1 className="text-2xl font-bold text-[#E8EDF5]">
          {isPrivacy ? 'NeuroSync Privacy Policy' : 'NeuroSync Medical Disclaimer'}
        </h1>

        {isPrivacy ? (
          <div className="space-y-3 text-sm text-[#B0BDCE] leading-relaxed">
            <p>
              NeuroSync stores your recovery logs, clinical assessments, exercise sessions, and
              range-of-motion measurements in Supabase Postgres protected by Row-Level Security (RLS).
            </p>
            <p>
              Only you—and therapists or caregivers you explicitly link via a temporary invite code
              while care-team sharing is enabled—can view your recovery metrics.
            </p>
            <p>
              When using browser camera or photo range-of-motion tracking, video frames stay strictly
              on your device and are never uploaded. Only numeric joint angles and rep metrics are saved.
            </p>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-[#B0BDCE] leading-relaxed">
            <p className="font-semibold text-[#E8EDF5]">
              Scores are estimates and not a substitute for medical advice.
            </p>
            <p>
              NeuroSync is designed to support post-stroke rehabilitation tracking and care team
              communication. It does not diagnose medical conditions or replace licensed clinical
              evaluation.
            </p>
            <p>
              Stop any exercise immediately if you experience severe pain (8+), chest pain, sudden
              dizziness, or new neurological symptoms, and contact emergency or clinical care.
            </p>
          </div>
        )}
      </div>
    </Layout>
  );
};
