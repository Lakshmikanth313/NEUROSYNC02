import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { validateConfirmPassword, validatePassword } from '../utils/validation';

export const ResetPasswordPage: React.FC = () => {
  const { updatePassword, user } = useAuth();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updated, setUpdated] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const err =
      validatePassword(password) || validateConfirmPassword(password, confirmPassword);
    if (err) {
      setError(err);
      return;
    }

    setSubmitting(true);
    try {
      await updatePassword(password);
      setUpdated(true);
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : 'Unable to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md ns-card p-6 sm:p-8 space-y-6">
        <div>
          <h1 className="text-xl font-bold text-[#E8EDF5]">Set a new password</h1>
          <p className="mt-1 text-xs text-[#B0BDCE]">
            {user
              ? 'Choose a strong password for your NeuroSync account.'
              : 'Open this page from your password recovery email link.'}
          </p>
        </div>

        {updated ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-xl border border-[#00E676]/40 bg-[#00E676]/10 p-4 text-sm text-[#00E676]">
              <CheckCircle2 className="h-5 w-5" />
              Password updated successfully.
            </div>
            <button
              type="button"
              onClick={() => navigate('/dashboard', { replace: true })}
              className="ns-btn-primary ns-touch-target w-full"
            >
              Continue to NeuroSync
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="reset-password" className="block text-xs font-medium text-[#B0BDCE]">
                New password
              </label>
              <input
                id="reset-password"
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
              <label htmlFor="reset-confirm" className="block text-xs font-medium text-[#B0BDCE]">
                Confirm new password
              </label>
              <input
                id="reset-confirm"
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
              disabled={submitting || !user}
              className="ns-btn-primary ns-touch-target w-full"
            >
              <KeyRound className="h-4 w-4" />
              {submitting ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
