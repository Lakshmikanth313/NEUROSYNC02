import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types/database';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  skipConsentCheck?: boolean;
  skipOnboardingCheck?: boolean;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  allowedRoles,
  skipConsentCheck = false,
  skipOnboardingCheck = false,
}) => {
  const { user, profile, consent, patientProfile, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center p-6">
        <div className="ns-card px-6 py-5 text-sm text-[#B0BDCE]" role="status">
          Restoring your NeuroSync session...
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center p-6">
        <div className="ns-card px-6 py-5 text-sm text-[#B0BDCE]" role="status">
          Loading account profile...
        </div>
      </div>
    );
  }

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    const home = profile.role === 'patient' ? '/dashboard' : '/care-portal';
    return <Navigate to={home} replace />;
  }

  if (profile.role === 'patient') {
    if (!skipConsentCheck && (!consent || !consent.health_data)) {
      if (location.pathname !== '/consent') {
        return <Navigate to="/consent" replace />;
      }
    }

    if (
      !skipOnboardingCheck &&
      consent?.health_data &&
      !patientProfile &&
      location.pathname !== '/onboarding'
    ) {
      return <Navigate to="/onboarding" replace />;
    }
  }

  return <>{children}</>;
};
