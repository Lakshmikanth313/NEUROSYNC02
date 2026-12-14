import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { AppRole } from '../lib/database.types';
import { useAuth } from './useAuth';

const ROLE_HOME: Record<AppRole, string> = {
  patient: '/patient/dashboard',
  therapist: '/care-team',
  caregiver: '/care-team',
};

function LoadingPanel({ message }: { message: string }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center justify-center px-6 text-center">
      <p role="status" className="text-lg text-teal-100">{message}</p>
    </main>
  );
}

export function RoleRedirect() {
  const { isLoading, user, profile, accountError, consentReviewed, refreshProfile } = useAuth();

  if (isLoading) return <LoadingPanel message="Restoring your NeuroSync session…" />;
  if (!user) return <Navigate to="/login" replace />;
  if (accountError || !profile) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-2xl font-bold text-white">Account details unavailable</h1>
        <p role="alert" className="text-base text-rose-200">
          {accountError ?? 'Your profile is not available.'}
        </p>
        <button className="btn-primary min-h-11" onClick={refreshProfile}>Try again</button>
      </main>
    );
  }
  if (!consentReviewed) return <Navigate to="/consent" replace />;
  return <Navigate to={ROLE_HOME[profile.role]} replace />;
}

export function RequireAuth({
  children,
  allowedRoles,
  consentRoute = false,
}: {
  children: ReactNode;
  allowedRoles?: AppRole[];
  consentRoute?: boolean;
}) {
  const { isLoading, user, profile, accountError, consent, consentReviewed, refreshProfile } = useAuth();
  const location = useLocation();

  if (isLoading) return <LoadingPanel message="Loading your secure NeuroSync account…" />;
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (accountError || !profile || !consent) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-2xl font-bold text-white">Account details unavailable</h1>
        <p role="alert" className="text-base text-rose-200">
          {accountError ?? 'Your profile or consent record is not available.'}
        </p>
        <button className="btn-primary min-h-11" onClick={refreshProfile}>Try again</button>
      </main>
    );
  }
  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    const home = profile.role === 'patient' ? '/patient/dashboard' : '/care-team';
    return <Navigate to={home} replace />;
  }
  if (!consentRoute && !consentReviewed) return <Navigate to="/consent" replace />;

  return children;
}
