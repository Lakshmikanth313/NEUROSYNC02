import React from 'react';
import {
  Brain,
  Activity,
  Zap,
  TrendingUp,
  ClipboardList,
  Users,
  Calendar,
  Layers,
  ChevronRight
} from 'lucide-react';
import type { DigitalTwinData, Role } from '../types';

export type ViewTab =
  | 'digital-twin'
  | 'rehab-suite'
  | 'risk-prediction'
  | 'vitals-dashboard'
  | 'symptoms'
  | 'clinician-portal'
  | 'appointments';

interface SidebarProps {
  currentTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  currentRole: Role;
  digitalTwin: DigitalTwinData;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  currentRole,
  digitalTwin
}) => {
  const patientNavItems = [
    {
      id: 'digital-twin' as ViewTab,
      label: 'Digital Twin 3D',
      subLabel: 'Brain Neural Map',
      icon: Brain,
      color: 'text-cyan-400',
      badge: 'Interactive 3D'
    },
    {
      id: 'rehab-suite' as ViewTab,
      label: 'Rehab Studio',
      subLabel: 'Movement & speech practice',
      icon: Zap,
      color: 'text-purple-400',
      badge: 'Practice'
    },
    {
      id: 'risk-prediction' as ViewTab,
      label: 'Risk Factor Explorer',
      subLabel: 'Illustrative, unvalidated calculator',
      icon: TrendingUp,
      color: 'text-amber-400'
    },
    {
      id: 'vitals-dashboard' as ViewTab,
      label: 'Sensor Telemetry',
      subLabel: 'Recorded vitals & gait',
      icon: Activity,
      color: 'text-emerald-400',
      badge: 'Saved data'
    },
    {
      id: 'symptoms' as ViewTab,
      label: 'Symptom Journal',
      subLabel: 'Tremors & Fatigue Logs',
      icon: ClipboardList,
      color: 'text-blue-400'
    },
    {
      id: 'appointments' as ViewTab,
      label: 'Telehealth Schedule',
      subLabel: 'Doctor Consultations',
      icon: Calendar,
      color: 'text-rose-400'
    }
  ];

  const clinicianNavItems = [
    {
      id: 'clinician-portal' as ViewTab,
      label: 'Patient Roster',
      subLabel: 'Clinical Monitoring & Care Plans',
      icon: Users,
      color: 'text-emerald-400',
      badge: 'Clinician'
    },
    {
      id: 'digital-twin' as ViewTab,
      label: 'Digital Twin Inspection',
      subLabel: 'Multi-hemisphere Analysis',
      icon: Brain,
      color: 'text-cyan-400'
    },
    {
      id: 'risk-prediction' as ViewTab,
      label: 'Risk Factor Explorer',
      subLabel: 'Illustrative, unvalidated calculator',
      icon: TrendingUp,
      color: 'text-amber-400'
    },
    {
      id: 'rehab-suite' as ViewTab,
      label: 'Rehab Plan Editor',
      subLabel: 'Assign & Monitor Drills',
      icon: Layers,
      color: 'text-purple-400'
    }
  ];

  const navItems = currentRole === 'PATIENT' ? patientNavItems : clinicianNavItems;

  return (
    <aside className="w-64 glass-card rounded-none border-r border-t-0 border-b-0 border-l-0 p-4 flex flex-col justify-between shrink-0 hidden md:flex min-h-[calc(100vh-65px)]">
      <div className="space-y-6">
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-widest text-slate-500 px-3 mb-3 font-mono">
            {currentRole === 'PATIENT' ? 'PATIENT NAVIGATION' : 'CLINICIAN WORKSPACE'}
          </div>
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full p-3 rounded-xl transition-all duration-200 flex items-center justify-between text-left group ${
                    isActive
                      ? 'bg-slate-800/90 border border-cyan-500/30 text-white shadow-lg shadow-cyan-500/10'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2 rounded-lg ${
                        isActive
                          ? 'bg-cyan-500/20 text-cyan-400'
                          : 'bg-slate-900/60 text-slate-400 group-hover:text-slate-200'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${isActive ? item.color : ''}`} />
                    </div>
                    <div>
                      <div className="text-xs font-bold tracking-tight">{item.label}</div>
                      <div className="text-[10px] text-slate-500">{item.subLabel}</div>
                    </div>
                  </div>

                  {item.badge && (
                    <span
                      className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                        isActive
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                          : 'bg-slate-900 text-slate-500'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Quick Health Stats Widget */}
        <div className="glass-panel p-3.5 rounded-xl border border-slate-800/80 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-300">Digital Twin Health</span>
            <span className="badge-emerald text-[9px]">Optimal</span>
          </div>
          <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-800">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-teal-300 rounded-full transition-all duration-500"
              style={{ width: `${digitalTwin.overallRecoveryScore}%` }}
            />
          </div>
          <div className="flex justify-between items-center text-[10px] text-slate-400">
            <span>Recovery Score</span>
            <span className="font-bold text-cyan-400">{digitalTwin.overallRecoveryScore}%</span>
          </div>
        </div>
      </div>

      {/* Footer Info */}
      <div className="pt-4 border-t border-slate-800 text-[11px] text-slate-500 flex items-center justify-between font-mono">
        <span>Rehabilitation tracking</span>
        <span className="flex items-center gap-1 text-slate-400">
          Sync Live <ChevronRight className="w-3 h-3 text-cyan-400" />
        </span>
      </div>
    </aside>
  );
};
