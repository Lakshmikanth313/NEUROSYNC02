import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import { useAuth } from './auth/useAuth';
import { RequireAuth, RoleRedirect } from './auth/RequireAuth';
import PatientAppShell from './components/PatientAppShell';
import type { AppRole } from './lib/database.types';

const AuthPage = lazy(() => import('./auth/AuthPages').then((module) => ({ default: module.AuthPage })));
const ConsentPage = lazy(() => import('./auth/AuthPages').then((module) => ({ default: module.ConsentPage })));
const ResetPasswordPage = lazy(() => import('./auth/AuthPages').then((module) => ({ default: module.ResetPasswordPage })));
const RoleLandingPage = lazy(() => import('./auth/AuthPages').then((module) => ({ default: module.RoleLandingPage })));
const PatientDashboardPage = lazy(() => import('./views/PatientDashboardPage'));
const DailyCheckInPage = lazy(() => import('./views/DailyCheckInPage'));
const AssessmentsPage = lazy(() => import('./views/AssessmentsPage'));
const AssessmentScalePage = lazy(() => import('./views/AssessmentScalePage'));
const RehabPage = lazy(() => import('./views/RehabPage'));
const CarePrivacyPage = lazy(() => import('./views/CarePrivacyPage'));
const RehabToolsPage = lazy(() => import('./views/RehabToolsPage'));

function SetupMessage() {
  const { configError } = useAuth();
  if (!configError) return null;
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 px-6">
      <h1 className="text-2xl font-bold text-white">Supabase configuration required</h1>
      <p role="alert" className="text-base text-rose-100">{configError}</p>
      <p className="text-base text-slate-300">Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in <code>web/.env</code>, then restart the Vite server.</p>
    </main>
  );
}

function RoutedApp() {
  const { configError } = useAuth();
  if (configError) return <SetupMessage />;

  const protectedLanding = (allowedRoles: AppRole[]) => (
    <RequireAuth allowedRoles={allowedRoles}>
      <RoleLandingPage />
    </RequireAuth>
  );

  return (
    <Suspense fallback={<p role="status" className="p-8 text-center text-lg text-teal-100">Loading NeuroSync…</p>}>
      <Routes>
        <Route path="/" element={<RoleRedirect />} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/signup" element={<AuthPage />} />
        <Route path="/forgot-password" element={<AuthPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route
          path="/consent"
          element={
            <RequireAuth consentRoute>
              <ConsentPage />
            </RequireAuth>
          }
        />
        <Route
          path="/patient/check-in"
          element={
            <RequireAuth allowedRoles={['patient']}>
              <DailyCheckInPage />
            </RequireAuth>
          }
        />
        <Route
          path="/patient"
          element={
            <RequireAuth allowedRoles={['patient']}>
              <PatientAppShell />
            </RequireAuth>
          }
        >
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<PatientDashboardPage />} />
          <Route path="assessments" element={<AssessmentsPage />} />
          <Route path="assessments/:scaleKey" element={<AssessmentScalePage />} />
          <Route path="rehab" element={<RehabPage />} />
          <Route path="profile" element={<CarePrivacyPage />} />
          <Route
            path="health-history"
            element={
              <RehabToolsPage
                page="health-history"
              />
            }
          />
          <Route
            path="doctor-reports"
            element={
              <RehabToolsPage
                page="doctor-reports"
              />
            }
          />
        </Route>
        <Route path="/care-team/*" element={protectedLanding(['therapist', 'caregiver'])} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <BrowserRouter
      basename={import.meta.env.BASE_URL}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <AuthProvider>
        <RoutedApp />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
