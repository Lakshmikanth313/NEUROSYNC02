import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Activity, AlertCircle, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { validateEmail } from '../utils/validation';

export const LoginPage: React.FC = () => {
  const { user, profile, loading, isConfigured, signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && user && profile) {
    return <Navigate to={profile.role === 'patient' ? '/dashboard' : '/care-portal'} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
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
            <h1 className="text-xl font-bold text-[#E8EDF5]">Sign in to NeuroSync</h1>
            <p className="text-xs text-[#B0BDCE]">Synced live with your NeuroSync mobile account</p>
          </div>
        </div>

        {!isConfigured && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-[#FFAB00]/40 bg-[#FFAB00]/10 p-3.5 text-xs text-[#FFAB00]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Add <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
              <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> to your{' '}
              <code className="font-mono">.env</code> file to connect Supabase.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-[#B0BDCE]">
              Email address
            </label>
            <input
              id="login-email"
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
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="block text-xs font-medium text-[#B0BDCE]">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-[#00BFA5] hover:text-[#5DF2D6] py-1"
              >
                Forgot password?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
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
            <LogIn className="h-4 w-4" />
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="text-center text-xs text-[#B0BDCE]">
          New to NeuroSync?{' '}
          <Link to="/signup" className="font-semibold text-[#00BFA5] hover:text-[#5DF2D6]">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
};
