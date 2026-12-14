import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Activity, CheckCircle2, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/database';
import {
  validateConfirmPassword,
  validateEmail,
  validateName,
  validatePassword,
} from '../utils/validation';

export const SignupPage: React.FC = () => {
  const { user, profile, loading, isConfigured, signUp } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<UserRole>('patient');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  if (!loading && user && profile) {
    return <Navigate to={profile.role === 'patient' ? '/dashboard' : '/care-portal'} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const validationError =
      validateName(fullName) ||
      validateEmail(email) ||
      validatePassword(password) ||
      validateConfirmPassword(password, confirmPassword);

    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await signUp({ fullName, email, password, role });
      if (res.needsEmailConfirmation) {
        setConfirmationSent(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md ns-card p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#00BFA5]/40 bg-[#00BFA5]/15 text-[#00BFA5]">
            <Activity className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#E8EDF5]">Create NeuroSync Account</h1>
            <p className="text-xs text-[#B0BDCE]">Choose your role to personalize your workspace</p>
          </div>
        </div>

        {confirmationSent ? (
          <div className="space-y-4 rounded-xl border border-[#00E676]/40 bg-[#00E676]/10 p-5 text-sm text-[#E8EDF5]">
            <div className="flex items-center gap-2 text-[#00E676] font-semibold">
              <CheckCircle2 className="h-5 w-5" />
              Check your email to confirm
            </div>
            <p className="text-xs text-[#B0BDCE] leading-relaxed">
              We sent a confirmation link to <strong className="text-[#E8EDF5]">{email}</strong>. Click
              the link in your inbox, then sign in below.
            </p>
            <Link to="/login" className="ns-btn-primary ns-touch-target w-full">
              Go to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="signup-name" className="block text-xs font-medium text-[#B0BDCE]">
                Full name
              </label>
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Maya Patel"
                className="ns-input ns-touch-target mt-1.5"
              />
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-xs font-medium text-[#B0BDCE]">
                Email address
              </label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="ns-input ns-touch-target mt-1.5"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-[#B0BDCE]">Account role</span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {(['patient', 'therapist', 'caregiver'] as UserRole[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setRole(item)}
                    className={`ns-touch-target rounded-lg border px-2 py-2 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                      role === item
                        ? 'border-[#00BFA5] bg-[#00BFA5]/15 text-[#5DF2D6]'
                        : 'border-[#2A354D] bg-[#111827] text-[#B0BDCE] hover:text-[#E8EDF5]'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-xs font-medium text-[#B0BDCE]">
                Password
              </label>
              <input
                id="signup-password"
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="8+ chars, uppercase, number, symbol"
                className="ns-input ns-touch-target mt-1.5"
              />
            </div>

            <div>
              <label htmlFor="signup-confirm" className="block text-xs font-medium text-[#B0BDCE]">
                Confirm password
              </label>
              <input
                id="signup-confirm"
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="ns-input ns-touch-target mt-1.5"
              />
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
              disabled={submitting || !isConfigured}
              className="ns-btn-primary ns-touch-target w-full"
            >
              <UserPlus className="h-4 w-4" />
              {submitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        )}

        <p className="text-center text-xs text-[#B0BDCE]">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-[#00BFA5] hover:text-[#5DF2D6]">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};
