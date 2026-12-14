import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import type { AppRole } from '../lib/database.types';
import { useAuth } from './useAuth';
import { friendlyAuthError } from './errors';

type AuthMode = 'login' | 'signup' | 'forgot';
type ConsentChoices = {
  health_data: boolean;
  analysis: boolean;
  sharing_with_care_team: boolean;
  notifications: boolean;
};

const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (value: string) => value.length >= 8 },
  { label: 'One uppercase letter', test: (value: string) => /[A-Z]/.test(value) },
  { label: 'One number', test: (value: string) => /\d/.test(value) },
  { label: 'One special character', test: (value: string) => /[^A-Za-z0-9]/.test(value) },
];

const inputClass =
  'min-h-11 w-full rounded-xl border border-white/15 bg-slate-950/70 px-4 py-2.5 text-base text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300';
const buttonClass =
  'inline-flex min-h-11 items-center justify-center rounded-xl bg-teal-300 px-5 py-2.5 text-base font-bold text-slate-950 transition hover:bg-teal-200 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white';

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-8">
      <div className="w-full max-w-lg space-y-6">
        <header className="text-center">
          <p className="text-sm font-bold uppercase tracking-[0.3em] text-teal-200">NeuroSync</p>
          <p className="mt-2 text-base text-slate-300">Stroke rehabilitation and care coordination</p>
        </header>
        <section className="glass-card space-y-6 p-6 sm:p-8">{children}</section>
      </div>
    </main>
  );
}

export function AuthPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signIn, signUp, requestPasswordReset } = useAuth();
  const mode: AuthMode = location.pathname === '/signup'
    ? 'signup'
    : location.pathname === '/forgot-password' ? 'forgot' : 'login';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<AppRole>('patient');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setError(null);
    setSuccess(null);
    setPassword('');
    setConfirmPassword('');
  }, [mode]);

  if (user) return <Navigate to="/" replace />;

  const validate = (): string | null => {
    if (mode === 'signup' && !name.trim()) return 'Enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address.';
    if (mode === 'login' && !password) return 'Enter your password.';
    if (mode === 'signup') {
      if (!PASSWORD_RULES.every((rule) => rule.test(password))) {
        return 'Use at least 8 characters, including an uppercase letter, a number, and a special character.';
      }
      if (password !== confirmPassword) return 'The passwords do not match.';
    }
    return null;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'signup') {
        const confirmationRequired = await signUp({ name, email, password, role });
        setSuccess(
          confirmationRequired
            ? 'Account created. Check your email and confirm the address before signing in.'
            : 'Account created. You are signed in.',
        );
        setPassword('');
        setConfirmPassword('');
        if (!confirmationRequired) navigate('/', { replace: true });
      } else if (mode === 'login') {
        await signIn(email, password);
        const from = (location.state as { from?: string } | null)?.from;
        navigate(from ?? '/', { replace: true });
      } else {
        await requestPasswordReset(email);
        setSuccess('If an account exists for that email, a password reset link will be sent.');
      }
    } catch (requestError) {
      setError(
        friendlyAuthError(
          requestError,
          mode === 'login'
            ? 'Could not sign in. Check your details and try again.'
            : mode === 'signup'
              ? 'Could not create your account. Please try again.'
              : 'Could not send the reset link. Please try again.',
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const heading = mode === 'login'
    ? 'Sign in'
    : mode === 'signup' ? 'Create your account' : 'Reset your password';

  return (
    <AuthShell>
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-bold text-white">{heading}</h1>
        <p className="text-base text-slate-300">
          {mode === 'login'
            ? 'Use your NeuroSync account to continue.'
            : mode === 'signup'
              ? 'Your account uses the same NeuroSync Supabase project as the mobile app.'
              : 'We will email a secure password reset link.'}
        </p>
      </div>

      {error && <p role="alert" className="rounded-xl border border-rose-400/40 bg-rose-950/40 p-3 text-base text-rose-100">{error}</p>}
      {success && <p role="status" className="rounded-xl border border-teal-300/40 bg-teal-950/40 p-3 text-base text-teal-100">{success}</p>}

      <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)} noValidate>
        {mode === 'signup' && (
          <>
            <div className="space-y-2">
              <label className="block text-base font-semibold text-slate-100" htmlFor="full-name">Full name</label>
              <input id="full-name" className={inputClass} autoComplete="name" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} required />
            </div>
            <div className="space-y-2">
              <label className="block text-base font-semibold text-slate-100" htmlFor="role">Account role</label>
              <select id="role" className={inputClass} value={role} onChange={(event) => setRole(event.target.value as AppRole)}>
                <option value="patient">Patient</option>
                <option value="therapist">Therapist</option>
                <option value="caregiver">Caregiver</option>
              </select>
            </div>
          </>
        )}

        <div className="space-y-2">
          <label className="block text-base font-semibold text-slate-100" htmlFor="email">Email address</label>
          <input id="email" className={inputClass} type="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} required />
        </div>

        {mode !== 'forgot' && (
          <div className="space-y-2">
            <label className="block text-base font-semibold text-slate-100" htmlFor="password">Password</label>
            <input id="password" className={inputClass} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} required />
            {mode === 'signup' && (
              <ul className="grid gap-1 text-sm text-slate-300 sm:grid-cols-2" aria-label="Password requirements">
                {PASSWORD_RULES.map((rule) => (
                  <li key={rule.label} className={rule.test(password) ? 'text-teal-200' : ''}>
                    {rule.test(password) ? '✓ ' : '• '}{rule.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {mode === 'signup' && (
          <div className="space-y-2">
            <label className="block text-base font-semibold text-slate-100" htmlFor="confirm-password">Confirm password</label>
            <input id="confirm-password" className={inputClass} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
          </div>
        )}

        <button className={`${buttonClass} w-full`} type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Please wait…' : mode === 'login' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
        </button>
      </form>

      <nav className="flex flex-wrap justify-center gap-x-5 gap-y-3 text-base" aria-label="Account options">
        {mode === 'login' && (
          <>
            <Link className="min-h-11 content-center text-teal-200 underline underline-offset-4" to="/signup">Create account</Link>
            <Link className="min-h-11 content-center text-teal-200 underline underline-offset-4" to="/forgot-password">Forgot password?</Link>
          </>
        )}
        {mode === 'signup' && <Link className="min-h-11 content-center text-teal-200 underline underline-offset-4" to="/login">Already have an account? Sign in</Link>}
        {mode === 'forgot' && <Link className="min-h-11 content-center text-teal-200 underline underline-offset-4" to="/login">Back to sign in</Link>}
      </nav>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const { isLoading, user, updatePassword } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isLoading) return <p role="status" className="p-8 text-center text-lg text-teal-100">Checking your secure reset link…</p>;

  return (
    <AuthShell>
      <h1 className="text-center text-2xl font-bold text-white">Choose a new password</h1>
      {!user ? (
        <div className="space-y-4 text-center">
          <p role="alert" className="text-base text-rose-100">This reset link is invalid or expired. Request a new link to continue.</p>
          <Link className={`${buttonClass} w-full`} to="/forgot-password">Request another link</Link>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            if (!PASSWORD_RULES.every((rule) => rule.test(password))) {
              setError('Use at least 8 characters, including an uppercase letter, a number, and a special character.');
              return;
            }
            if (password !== confirmPassword) {
              setError('The passwords do not match.');
              return;
            }
            setIsSubmitting(true);
            void updatePassword(password)
              .then(() => navigate('/', { replace: true }))
              .catch((requestError: unknown) => setError(friendlyAuthError(requestError, 'Could not update your password. Request a new reset link.')))
              .finally(() => setIsSubmitting(false));
          }}
          noValidate
        >
          <div className="space-y-2">
            <label className="block text-base font-semibold text-slate-100" htmlFor="new-password">New password</label>
            <input id="new-password" className={inputClass} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </div>
          <div className="space-y-2">
            <label className="block text-base font-semibold text-slate-100" htmlFor="confirm-new-password">Confirm new password</label>
            <input id="confirm-new-password" className={inputClass} type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
          </div>
          {error && <p role="alert" className="text-base text-rose-200">{error}</p>}
          <button className={`${buttonClass} w-full`} type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving…' : 'Save new password'}</button>
        </form>
      )}
    </AuthShell>
  );
}

export function ConsentPage() {
  const navigate = useNavigate();
  const { consent, saveConsent } = useAuth();
  const [choices, setChoices] = useState<ConsentChoices | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (consent) {
      setChoices({
        health_data: consent.health_data,
        analysis: consent.analysis,
        sharing_with_care_team: consent.sharing_with_care_team,
        notifications: consent.notifications,
      });
    }
  }, [consent]);

  if (!choices) return <p role="status" className="p-8 text-center text-lg text-teal-100">Loading your privacy settings…</p>;

  const toggles: Array<{ key: keyof ConsentChoices; title: string; detail: string }> = [
    { key: 'health_data', title: 'Health data processing', detail: 'Allow your rehabilitation records to be stored and used by NeuroSync features.' },
    { key: 'analysis', title: 'Recovery analysis', detail: 'Allow the database Recovery Index engine to calculate summaries from your records.' },
    { key: 'sharing_with_care_team', title: 'Care-team sharing', detail: 'Allow linked therapists or caregivers to view the records permitted by your database policies.' },
    { key: 'notifications', title: 'Notifications', detail: 'Allow NeuroSync notification preferences to be used for your account.' },
  ];

  return (
    <AuthShell>
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-white">Review your privacy choices</h1>
        <p className="text-base text-slate-300">
          Choose how your NeuroSync account uses health data. Your choices are saved to your account; this browser remembers that you reviewed them.
        </p>
      </div>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          setIsSubmitting(true);
          void saveConsent(choices)
            .then(() => navigate('/', { replace: true }))
            .catch((requestError: unknown) => setError(friendlyAuthError(requestError, 'Could not save your privacy choices. Try again.')))
            .finally(() => setIsSubmitting(false));
        }}
      >
        <div className="space-y-3">
          {toggles.map((toggle) => (
            <label key={toggle.key} className="flex min-h-16 cursor-pointer items-start gap-4 rounded-xl border border-white/10 bg-slate-950/40 p-4">
              <input
                className="mt-1 h-5 w-5 shrink-0 accent-teal-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-200"
                type="checkbox"
                checked={choices[toggle.key]}
                onChange={(event) => setChoices((current) => current ? { ...current, [toggle.key]: event.target.checked } : current)}
              />
              <span>
                <span className="block text-base font-semibold text-white">{toggle.title}</span>
                <span className="mt-1 block text-sm text-slate-300">{toggle.detail}</span>
              </span>
            </label>
          ))}
        </div>
        {error && <p role="alert" className="text-base text-rose-200">{error}</p>}
        <button className={`${buttonClass} w-full`} type="submit" disabled={isSubmitting}>{isSubmitting ? 'Saving choices…' : 'Save and continue'}</button>
        <p className="text-sm text-slate-400">You can change these settings later in Care &amp; Privacy.</p>
      </form>
    </AuthShell>
  );
}

export function RoleLandingPage() {
  const navigate = useNavigate();
  const { profile, signOut } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);

  if (!profile) return null;
  const roleName = profile.role.charAt(0).toUpperCase() + profile.role.slice(1);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col justify-center gap-6 px-5 py-10">
      <section className="glass-card space-y-4 p-6 sm:p-8">
        <p className="text-sm font-bold uppercase tracking-[0.25em] text-teal-200">Signed in · {roleName}</p>
        <h1 className="text-3xl font-bold text-white">Welcome, {profile.full_name || 'NeuroSync user'}</h1>
        <p className="text-base text-slate-300">Your secure website account is connected to the NeuroSync Supabase project.</p>
        <p className="text-base text-slate-400">The live dashboard and care features will be added in the next approved implementation phase.</p>
        {error && <p role="alert" className="text-base text-rose-200">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <button
            className={buttonClass}
            disabled={isSigningOut}
            onClick={() => {
              setError(null);
              setIsSigningOut(true);
              void signOut()
                .then(() => navigate('/login', { replace: true }))
                .catch((requestError: unknown) => setError(friendlyAuthError(requestError, 'Could not sign out. Please try again.')))
                .finally(() => setIsSigningOut(false));
            }}
          >
            {isSigningOut ? 'Signing out…' : 'Sign out'}
          </button>
          <button className="btn-secondary min-h-11" onClick={() => navigate('/consent')}>Privacy choices</button>
        </div>
      </section>
    </main>
  );
}
