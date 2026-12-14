import React, { useState } from 'react';
import {
  Activity,
  ClipboardCheck,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { AssessmentsView } from './components/assessments/AssessmentsView';
import { AuthScreen } from './components/auth/AuthScreen';
import { ConsentScreen } from './components/auth/ConsentScreen';
import { OnboardingScreen } from './components/auth/OnboardingScreen';
import { CarePortalView } from './components/care/CarePortalView';
import { DashboardView } from './components/dashboard/DashboardView';
import { CarePrivacyView } from './components/profile/CarePrivacyView';
import { DailyCheckinView } from './components/rehab/DailyCheckinView';
import { DoctorReportsView } from './components/rehab/DoctorReportsView';
import { HealthHistoryView } from './components/rehab/HealthHistoryView';
import { RehabView } from './components/rehab/RehabView';
import { useNeuroSyncState } from './hooks/useNeuroSyncState';
import { neurosyncStore } from './services/neurosyncStore';

type PatientTab = 'dashboard' | 'rehab' | 'assessments' | 'privacy';
type PatientSubView = 'none' | 'daily_checkin' | 'health_history' | 'doctor_reports';

export const App: React.FC = () => {
  const state = useNeuroSyncState();
  const [consentAccepted, setConsentAccepted] = useState<boolean>(() =>
    neurosyncStore.isConsentAccepted(),
  );
  const [activeTab, setActiveTab] = useState<PatientTab>('dashboard');
  const [subView, setSubView] = useState<PatientSubView>('none');

  if (!consentAccepted) {
    return (
      <ConsentScreen
        onAccept={() => {
          neurosyncStore.acceptInitialConsent();
          setConsentAccepted(true);
        }}
      />
    );
  }

  const currentUser = state.currentUserId
    ? state.users.find((u) => u.id === state.currentUserId) ?? null
    : null;

  if (!currentUser) {
    return <AuthScreen />;
  }

  if (currentUser.role === 'therapist' || currentUser.role === 'caregiver') {
    return <CarePortalView user={currentUser} />;
  }

  const patientProfile = state.patientProfiles.find((p) => p.userId === currentUser.id) ?? null;
  if (!patientProfile) {
    return <OnboardingScreen user={currentUser} />;
  }

  const openTab = (tab: PatientTab) => {
    setActiveTab(tab);
    setSubView('none');
  };

  const navItems: Array<{ id: PatientTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'rehab', label: 'Rehab', icon: <Dumbbell className="h-4 w-4" /> },
    { id: 'assessments', label: 'Assessments', icon: <ClipboardCheck className="h-4 w-4" /> },
    { id: 'privacy', label: 'Care & Privacy', icon: <ShieldCheck className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#0A0E1A] text-[#E8EDF5] pb-20 md:pb-8">
      {/* 3-Zone Top Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-[#2A354D] bg-[#111827]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          {/* Left: Brand */}
          <button
            type="button"
            onClick={() => openTab('dashboard')}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#00BFA5]/15 border border-[#00BFA5]/40">
              <Activity className="h-5 w-5 text-[#00BFA5]" />
            </div>
            <div>
              <span className="block text-sm font-bold tracking-tight text-[#E8EDF5]">
                NeuroSync
              </span>
              <span className="block text-[11px] text-[#B0BDCE]">Recovery Workspace</span>
            </div>
          </button>

          {/* Center: Desktop Nav */}
          <nav className="hidden md:flex items-center gap-1 rounded-xl border border-[#2A354D] bg-[#0A0E1A] p-1">
            {navItems.map((item) => {
              const active = activeTab === item.id && subView === 'none';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openTab(item.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#00BFA5] text-[#0A0E1A]'
                      : 'text-[#B0BDCE] hover:text-[#E8EDF5]'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Patient Identity & Sign Out */}
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-[#E8EDF5]">{currentUser.fullName}</p>
              <p className="text-[11px] text-[#B0BDCE] capitalize">
                {patientProfile.affectedSide} side recovery
              </p>
            </div>
            <button
              type="button"
              onClick={() => neurosyncStore.signOut()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A354D] bg-[#1A2235] px-3 py-1.5 text-xs font-medium text-[#E8EDF5] hover:bg-[#222D45] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {subView === 'daily_checkin' ? (
          <DailyCheckinView
            patientId={currentUser.id}
            onBack={() => setSubView('none')}
          />
        ) : subView === 'health_history' ? (
          <HealthHistoryView
            patientId={currentUser.id}
            onBack={() => setSubView('none')}
          />
        ) : subView === 'doctor_reports' ? (
          <DoctorReportsView
            patientId={currentUser.id}
            onBack={() => setSubView('none')}
          />
        ) : activeTab === 'dashboard' ? (
          <DashboardView
            patientId={currentUser.id}
            showDailyCheckinButton
            onOpenDailyCheckin={() => setSubView('daily_checkin')}
            onOpenRehab={() => openTab('rehab')}
          />
        ) : activeTab === 'rehab' ? (
          <RehabView
            patientId={currentUser.id}
            onOpenDailyCheckin={() => setSubView('daily_checkin')}
            onOpenAssessments={() => openTab('assessments')}
            onOpenHealthHistory={() => setSubView('health_history')}
            onOpenDoctorReports={() => setSubView('doctor_reports')}
          />
        ) : activeTab === 'assessments' ? (
          <AssessmentsView patientId={currentUser.id} defaultPerformer="self" />
        ) : (
          <CarePrivacyView patientId={currentUser.id} />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[#2A354D] bg-[#111827]/95 py-2 backdrop-blur md:hidden">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => openTab(item.id)}
              className={`flex flex-col items-center gap-1 px-3 py-1 text-[11px] font-medium cursor-pointer ${
                active ? 'text-[#00BFA5]' : 'text-[#B0BDCE]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

export default App;
