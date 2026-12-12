import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User
} from 'lucide-react';
import type { Role, UserProfile } from '../types';
import { apiService } from '../services/api';

type AuthMode = 'login' | 'signup' | 'forgot' | 'reset';
type AuthField = 'name' | 'email' | 'password' | 'confirmPassword';
type FieldErrors = Partial<Record<AuthField, string>>;

interface LoginViewProps {
  onLoginSuccess: (role: Role, user: UserProfile) => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_REQUIREMENTS = [
  { label: 'At least 8 characters', test: (password: string) => password.length >= 8 },
  { label: 'One uppercase letter', test: (password: string) => /[A-Z]/.test(password) },
  { label: 'One number', test: (password: string) => /\d/.test(password) },
  { label: 'One special character', test: (password: string) => /[^A-Za-z0-9]/.test(password) }
];

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [resetToken] = useState(() => (
    typeof window === 'undefined'
      ? ''
      : new URLSearchParams(window.location.search).get('resetToken') || ''
  ));
  const [mode, setMode] = useState<AuthMode>(resetToken ? 'reset' : 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const clearMessages = () => {
    setFieldErrors({});
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const validate = (): boolean => {
    const errors: FieldErrors = {};
    if (mode === 'signup' && !name.trim()) errors.name = 'Enter your full name.';
    if ((mode === 'login' || mode === 'signup' || mode === 'forgot') && !EMAIL_PATTERN.test(email.trim())) {
      errors.email = 'Enter a valid email address.';
    }

    if (mode === 'login' && !password) errors.password = 'Enter your password.';
    if (mode === 'signup' || mode === 'reset') {
      for (const requirement of PASSWORD_REQUIREMENTS) {
        if (!requirement.test(password)) {
          errors.password = 'Use at least 8 characters, including an uppercase letter, a number, and a special character.';
          break;
        }
      }
      if (password !== confirmPassword) errors.confirmPassword = 'Passwords do not match.';
      if (mode === 'reset' && !resetToken) {
        setErrorMsg('This reset link is invalid or missing. Request a new link.');
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0 && !(mode === 'reset' && !resetToken);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    clearMessages();
    if (!validate()) return;

    setIsLoading(true);
    try {
      if (mode === 'signup') {
        await apiService.register({ name, email, password });
        setPassword('');
        setConfirmPassword('');
        setMode('login');
        setSuccessMsg('Account created. Sign in with your new credentials.');
      } else if (mode === 'login') {
        const result = await apiService.login(email, password, rememberMe);
        onLoginSuccess(result.user.role, result.user);
      } else if (mode === 'forgot') {
        await apiService.forgotPassword(email);
        setSuccessMsg('If an account exists for that email, a reset link will be sent shortly.');
      } else {
        await apiService.resetPassword(resetToken, password);
        setPassword('');
        setConfirmPassword('');
        setMode('login');
        window.history.replaceState({}, '', window.location.pathname);
        setSuccessMsg('Password reset. Sign in with your new password.');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Authentication failed. Please try again.';
      if (mode === 'signup' && message === 'Email already registered') {
        setFieldErrors({ email: message });
      } else if ((mode === 'signup' || mode === 'reset') && message.toLowerCase().includes('password')) {
        setFieldErrors({ password: message });
      } else {
        setErrorMsg(message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const changeMode = (nextMode: AuthMode) => {
    clearMessages();
    setMode(nextMode);
    setPassword('');
    setConfirmPassword('');
  };

  const heading = {
    login: 'Sign in to NeuroSync',
    signup: 'Create your account',
    forgot: 'Reset your password',
    reset: 'Choose a new password'
  }[mode];
  const description = {
    login: 'Access your rehabilitation dashboard.',
    signup: 'Create a patient account to get started.',
    forgot: 'We will email a one-time password reset link.',
    reset: 'Your reset link is valid for a limited time.'
  }[mode];
  const submitLabel = {
    login: 'Sign in',
    signup: 'Create account',
    forgot: 'Send reset link',
    reset: 'Save new password'
  }[mode];

  const passwordInput = (
    field: 'password' | 'confirmPassword',
    label: string,
    value: string,
    onChange: (value: string) => void,
    visible: boolean,
    setVisible: (visible: boolean) => void,
    autocomplete: string
  ) => (
    <div className="space-y-1.5">
      <label htmlFor={field} className="text-xs font-semibold text-slate-300 block">{label}</label>
      <div className="relative">
        <Lock aria-hidden="true" className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
        <input
          id={field}
          name={field}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            setFieldErrors((current) => ({ ...current, [field]: undefined }));
          }}
          autoComplete={autocomplete}
          required
          aria-invalid={Boolean(fieldErrors[field])}
          aria-describedby={fieldErrors[field] ? `${field}-error` : undefined}
          className="w-full bg-slate-900 border border-slate-800 rounded-xl py-2.5 pl-10 pr-12 text-sm text-white placeholder-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus:border-cyan-500 transition-colors"
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          aria-pressed={visible}
          className="absolute right-3 top-2.5 p-1 text-slate-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded"
        >
          {visible ? <EyeOff aria-hidden="true" className="w-4 h-4" /> : <Eye aria-hidden="true" className="w-4 h-4" />}
        </button>
      </div>
      {fieldErrors[field] && <p id={`${field}-error`} role="alert" className="text-xs text-rose-300">{fieldErrors[field]}</p>}
      {(mode === 'signup' || mode === 'reset') && field === 'password' && (
        <ul className="grid grid-cols-2 gap-1 pt-1 text-[10px] text-slate-400" aria-label="Password requirements">
          {PASSWORD_REQUIREMENTS.map(({ label: requirement, test }) => (
            <li key={requirement} className={test(value) ? 'text-emerald-300' : ''}>
              {test(value) ? '✓ ' : '· '}{requirement}
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-[#080C14] flex flex-col items-center justify-center p-4 relative overflow-hidden font-sans">
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-md w-full relative z-10 space-y-6">
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-cyan-500 via-blue-600 to-purple-600 flex items-center justify-center mx-auto shadow-xl shadow-cyan-500/20">
            <Activity aria-hidden="true" className="w-9 h-9 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-extrabold text-white tracking-tight">
              NEURO<span className="gradient-text">SYNC</span>
            </h1>
            <p className="text-xs text-slate-400 font-mono tracking-wider mt-1">
              NEUROLOGICAL REHABILITATION PLATFORM
            </p>
          </div>
        </div>

        <div className="glass-card p-6 sm:p-8 rounded-2xl border border-cyan-500/20 shadow-2xl space-y-6">
          <div className="text-center space-y-1">
            <h2 className="text-xl font-bold text-white">{heading}</h2>
            <p className="text-xs text-slate-400">{description}</p>
          </div>

          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex items-center gap-2">
              <ShieldCheck aria-hidden="true" className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div role="status" className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-sm flex items-center gap-2">
              <CheckCircle2 aria-hidden="true" className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4" noValidate>
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label htmlFor="full-name" className="text-xs font-semibold text-slate-300 block">Full name</label>
                <div className="relative">
                  <User aria-hidden="true" className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    id="full-name"
                    name="name"
                    type="text"
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      setFieldErrors((current) => ({ ...current, name: undefined }));
                    }}
                    autoComplete="name"
                    maxLength={120}
                    required
                    aria-invalid={Boolean(fieldErrors.name)}
                    aria-describedby={fieldErrors.name ? 'name-error' : undefined}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus:border-cyan-500 transition-colors"
                  />
                </div>
                {fieldErrors.name && <p id="name-error" role="alert" className="text-xs text-rose-300">{fieldErrors.name}</p>}
              </div>
            )}

            {mode !== 'reset' && (
              <div className="space-y-1.5">
                <label htmlFor="email" className="text-xs font-semibold text-slate-300 block">Email address</label>
                <div className="relative">
                  <Mail aria-hidden="true" className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setFieldErrors((current) => ({ ...current, email: undefined }));
                    }}
                    autoComplete="email"
                    maxLength={254}
                    required
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? 'email-error' : undefined}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus:border-cyan-500 transition-colors"
                  />
                </div>
                {fieldErrors.email && <p id="email-error" role="alert" className="text-xs text-rose-300">{fieldErrors.email}</p>}
              </div>
            )}

            {(mode === 'login' || mode === 'signup' || mode === 'reset') && passwordInput(
              'password',
              mode === 'login' ? 'Password' : 'Password',
              password,
              setPassword,
              showPassword,
              setShowPassword,
              mode === 'login' ? 'current-password' : 'new-password'
            )}

            {(mode === 'signup' || mode === 'reset') && passwordInput(
              'confirmPassword',
              'Confirm password',
              confirmPassword,
              setConfirmPassword,
              showConfirmPassword,
              setShowConfirmPassword,
              'new-password'
            )}

            {mode === 'login' && (
              <div className="flex items-center justify-between gap-3 text-xs">
                <label htmlFor="remember-me" className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    id="remember-me"
                    name="rememberMe"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(event) => setRememberMe(event.target.checked)}
                    className="w-4 h-4 accent-cyan-400 focus-visible:ring-2 focus-visible:ring-cyan-400"
                  />
                  Remember me
                </label>
                <button type="button" onClick={() => changeMode('forgot')} className="font-semibold text-cyan-300 hover:text-cyan-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded">
                  Forgot password?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-400 via-blue-500 to-purple-600 text-slate-950 font-extrabold text-xs uppercase tracking-wider hover:opacity-90 transition-all shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {isLoading ? (
                <>
                  <span className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                  <span>Working...</span>
                </>
              ) : (
                <>
                  <span>{submitLabel}</span>
                  <ArrowRight aria-hidden="true" className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="text-center text-xs text-slate-400">
            {mode === 'login' && (
              <>New to NeuroSync?{' '}
                <button type="button" onClick={() => changeMode('signup')} className="font-semibold text-cyan-300 hover:text-cyan-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded">
                  Create account
                </button>
              </>
            )}
            {mode === 'signup' && (
              <>Already have an account?{' '}
                <button type="button" onClick={() => changeMode('login')} className="font-semibold text-cyan-300 hover:text-cyan-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded">
                  Sign in
                </button>
              </>
            )}
            {(mode === 'forgot' || mode === 'reset') && (
              <button type="button" onClick={() => changeMode('login')} className="font-semibold text-cyan-300 hover:text-cyan-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded">
                Back to sign in
              </button>
            )}
          </div>
        </div>

        <p className="text-center text-[10px] text-slate-500">
          NeuroSync supports rehabilitation tracking and care coordination.
        </p>
      </div>
    </div>
  );
};
