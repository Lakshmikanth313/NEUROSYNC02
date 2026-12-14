import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { validateEmail } from '../utils/validation';

export const ForgotPasswordPage: React.FC = () => {
  const { sendPasswordReset, isConfigured } = useAuth();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }

    setSubmitting(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset link.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md ns-card p-6 sm:p-8 space-y-6">
        <div>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B0BDCE] hover:text-[#E8EDF5]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </Link>
          <h1 className="mt-3 text-xl font-bold text-[#E8EDF5]">Reset your password</h1>
          <p className="mt-1 text-xs text-[#B0BDCE]">
            Enter your account email and we will send a recovery link.
          </p>
        </div>

        {sent ? (
          <div className="rounded-xl border border-[#00E676]/40 bg-[#00E676]/10 p-4 space-y-2 text-xs text-[#E8EDF5]">
            <div className="flex items-center gap-2 font-semibold text-[#00E676]">
              <CheckCircle2 className="h-4 w-4" />
              Reset email sent
            </div>
            <p className="text-[#B0BDCE]">
              Check <strong className="text-[#E8EDF5]">{email}</strong> for your password reset link.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="forgot-email" className="block text-xs font-medium text-[#B0BDCE]">
                Email address
              </label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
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
              <Mail className="h-4 w-4" />
              {submitting ? 'Sending link...' : 'Send Reset Link'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
