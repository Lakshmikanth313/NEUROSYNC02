import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { useAuth } from './context/AuthContext';
import { ConsentPage } from './pages/ConsentPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LoginPage } from './pages/LoginPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SignupPage } from './pages/SignupPage';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const CheckInPage = lazy(() =>
  import('./pages/CheckInPage').then((m) => ({ default: m.CheckInPage })),
);
const AssessmentsPage = lazy(() =>
  import('./pages/AssessmentsPage').then((m) => ({ default: m.AssessmentsPage })),
);
const RehabPage = lazy(() =>
  import('./pages/RehabPage').then((m) => ({ default: m.RehabPage })),
);
const HealthHistoryPage = lazy(() =>
  import('./pages/HealthHistoryPage').then((m) => ({ default: m.HealthHistoryPage })),
);
const DoctorReportsPage = lazy(() =>
  import('./pages/DoctorReportsPage').then((m) => ({ default: m.DoctorReportsPage })),
);
const CarePrivacyPage = lazy(() =>
  import('./pages/CarePrivacyPage').then((m) => ({ default: m.CarePrivacyPage })),
);
const CarePortalPage = lazy(() =>
  import('./pages/CarePortalPage').then((m) => ({ default: m.CarePortalPage })),
);
const CameraRomPage = lazy(() =>
  import('./pages/CameraRomPage').then((m) => ({ default: m.CameraRomPage })),
);
const LegalInfoPage = lazy(() =>
  import('./pages/LegalInfoPage').then((m) => ({ default: m.LegalInfoPage })),
);

const RoleHomeRedirect: React.FC = () => {
  const { user, profile, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center text-sm text-[#B0BDCE]">
        Loading...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (profile?.role === 'therapist' || profile?.role === 'caregiver') {
    return <Navigate to="/care-portal" replace />;
  }
  return <Navigate to="/dashboard" replace />;
};

const RouteFallback: React.FC = () => (
  <div className="min-h-screen bg-[#0A0E1A] flex items-center justify-center text-sm text-[#B0BDCE]">
    Loading view...
  </div>
);

export const App: React.FC = () => {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<RoleHomeRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/privacy-policy" element={<LegalInfoPage mode="privacy" />} />
        <Route path="/medical-disclaimer" element={<LegalInfoPage mode="disclaimer" />} />

        <Route
          path="/consent"
          element={
            <ProtectedRoute allowedRoles={['patient']} skipConsentCheck skipOnboardingCheck>
              <ConsentPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/onboarding"
          element={
            <ProtectedRoute allowedRoles={['patient']} skipOnboardingCheck>
              <OnboardingPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={['patient']}>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/check-in"
          element={
            <ProtectedRoute allowedRoles={['patient']}>
              <CheckInPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assessments"
          element={
            <ProtectedRoute allowedRoles={['patient']}>
              <AssessmentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/rehab"
          element={
            <ProtectedRoute allowedRoles={['patient']}>
              <RehabPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/rehab/history"
          element={
            <ProtectedRoute allowedRoles={['patient']}>
              <HealthHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/rehab/reports"
          element={
            <ProtectedRoute allowedRoles={['patient']}>
              <DoctorReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/rehab/camera"
          element={
            <ProtectedRoute allowedRoles={['patient']}>
              <CameraRomPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/care"
          element={
            <ProtectedRoute allowedRoles={['patient']}>
              <CarePrivacyPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/care-portal"
          element={
            <ProtectedRoute allowedRoles={['therapist', 'caregiver']}>
              <CarePortalPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
};

export default App;
