import React, { useState } from 'react';
import { Activity, ArrowRight, KeyRound, UserCheck } from 'lucide-react';
import { neurosyncStore } from '../../services/neurosyncStore';
import type { UserRole } from '../../types/neurosync';
import {
  validateConfirmPassword,
  validateEmail,
  validateName,
  validatePassword,
} from '../../utils/validation';

export const AuthScreen: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<UserRole>('patient');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setInfoBanner(null);
    const emailErr = validateEmail(email);
    if (emailErr) {
      setErrorBanner(emailErr);
      return;
    }
    if (!password) {
      setErrorBanner('Password is required.');
      return;
    }
    try {
      neurosyncStore.signIn(email, password);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to sign in.');
    }
  };

  const handleSignup = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setInfoBanner(null);
    const nameErr = validateName(fullName);
    const emailErr = validateEmail(email);
    const passErr = validatePassword(password);
    const confirmErr = validateConfirmPassword(password, confirmPassword);
    const firstErr = nameErr || emailErr || passErr || confirmErr;
    if (firstErr) {
      setErrorBanner(firstErr);
      return;
    }
    try {
      neurosyncStore.signUp(fullName, email, password, role);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to create account.');
    }
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateEmail(forgotEmail);
    if (err) {
      setErrorBanner(err);
      return;
    }
    setShowForgotModal(false);
    setInfoBanner(
      `Password reset instructions prepared for ${forgotEmail.trim()}. Demo accounts use Password1!.`,
    );
    setForgotEmail('');
  };

  return (
    <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 gap-6 items-stretch">
        <div className="lg:col-span-3 ns-card p-8 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#00BFA5]/15 text-[#00BFA5]">
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-[#E8EDF5] tracking-tight">NeuroSync</h1>
                <p className="text-xs text-[#B0BDCE]">
                  {mode === 'login' ? 'Sign in to your account' : 'Create your recovery account'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-[#111827] p-1 border border-[#2A354D]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorBanner(null);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'login' ? 'bg-[#00BFA5] text-[#06211D]' : 'text-[#B0BDCE] hover:text-white'
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorBanner(null);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'signup' ? 'bg-[#00BFA5] text-[#06211D]' : 'text-[#B0BDCE] hover:text-white'
                }`}
              >
                Sign Up
              </button>
            </div>
          </div>

          {errorBanner && (
            <div className="rounded-xl border border-[#FF5252]/40 bg-[#FF5252]/10 px-4 py-3 text-sm text-[#FF9E9E]">
              {errorBanner}
            </div>
          )}

          {infoBanner && (
            <div className="rounded-xl border border-[#00BFA5]/40 bg-[#00BFA5]/10 px-4 py-3 text-sm text-[#5DF2D6]">
              {infoBanner}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#B0BDCE] mb-1.5">Email</label>
                <input
                  type="email"
                  className="ns-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="patient@neurosync.app"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#B0BDCE] mb-1.5">Password</label>
                <input
                  type="password"
                  className="ns-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="text-xs font-medium text-[#0D9CFF] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
                <button type="submit" className="ns-btn-primary">
                  Log In
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSignup} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#B0BDCE] mb-1.5">
                  Account Role
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['patient', 'therapist', 'caregiver'] as UserRole[]).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setRole(option)}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold capitalize cursor-pointer transition-colors ${
                        role === option
                          ? 'bg-[#00BFA5]/15 border-[#00BFA5] text-[#5DF2D6]'
                          : 'bg-[#111827] border-[#2A354D] text-[#B0BDCE] hover:text-white'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#B0BDCE] mb-1.5">Full Name</label>
                <input
                  type="text"
                  className="ns-input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#B0BDCE] mb-1.5">Email</label>
                <input
                  type="email"
                  className="ns-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#B0BDCE] mb-1.5">
                    Password
                  </label>
                  <input
                    type="password"
                    className="ns-input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="8+ chars, A-Z, 0-9, symbol"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#B0BDCE] mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    className="ns-input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                  />
                </div>
              </div>
              <button type="submit" className="ns-btn-primary w-full py-2.5">
                Create Account
              </button>
            </form>
          )}
        </div>

        <div className="lg:col-span-2 ns-card p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[#00BFA5]">
              <UserCheck className="h-4 w-4" />
              <h2 className="text-sm font-bold text-[#E8EDF5]">Quick Role Access</h2>
            </div>
            <p className="text-xs text-[#B0BDCE] leading-relaxed">
              Sign directly into pre-populated stroke rehabilitation accounts to test patient
              tracking, therapist plan assignment, and read-only caregiver monitoring.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => neurosyncStore.signInDemo('patient')}
              className="w-full text-left rounded-xl border border-[#2A354D] bg-[#111827] p-3.5 hover:border-[#00BFA5] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#E8EDF5]">Patient · Maya Patel</span>
                <span className="text-xs font-mono text-[#00BFA5]">Enter</span>
              </div>
              <p className="text-xs text-[#B0BDCE] mt-0.5">
                Dashboard, ROM camera/photo tracking, Barthel/Berg/FMA-UE, Care &amp; Privacy
              </p>
            </button>

            <button
              type="button"
              onClick={() => neurosyncStore.signInDemo('therapist')}
              className="w-full text-left rounded-xl border border-[#2A354D] bg-[#111827] p-3.5 hover:border-[#0D9CFF] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#E8EDF5]">
                  Therapist · Dr. Elena Rostova
                </span>
                <span className="text-xs font-mono text-[#0D9CFF]">Enter</span>
              </div>
              <p className="text-xs text-[#B0BDCE] mt-0.5">
                Link via invite code, live patient progress, clinical notes, assign rehab plan
              </p>
            </button>

            <button
              type="button"
              onClick={() => neurosyncStore.signInDemo('caregiver')}
              className="w-full text-left rounded-xl border border-[#2A354D] bg-[#111827] p-3.5 hover:border-[#7C4DFF] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#E8EDF5]">
                  Caregiver · Arjun Patel
                </span>
                <span className="text-xs font-mono text-[#B47CFF]">Enter</span>
              </div>
              <p className="text-xs text-[#B0BDCE] mt-0.5">
                Read-only care portal with live recovery index &amp; assessment progress
              </p>
            </button>
          </div>

          <p className="text-[11px] text-[#8A99B0]">
            Invite code for linking Maya Patel in Care Portals:{' '}
            <span className="font-mono text-[#E8EDF5]">NS4829</span>
          </p>
        </div>
      </div>

      {showForgotModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form onSubmit={handleForgotSubmit} className="w-full max-w-md ns-card p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#00BFA5]">
              <KeyRound className="h-4 w-4" />
              <h3 className="text-base font-bold text-[#E8EDF5]">Reset Password</h3>
            </div>
            <p className="text-xs text-[#B0BDCE]">
              Enter your registered email to receive password reset guidance.
            </p>
            <input
              type="email"
              className="ns-input"
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              placeholder="Enter your registered email"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="ns-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" className="ns-btn-primary">
                Send Link
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
