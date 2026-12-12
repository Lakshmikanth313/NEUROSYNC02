import React from 'react';
import { LayoutDashboard, Activity, Sparkles, Dumbbell, User, Users, LineChart, Calendar, Bell } from 'lucide-react';
import type { Role } from '../types';

interface BottomNavBarProps {
  activeScreen: string;
  onNavigate: (route: string) => void;
  currentRole: Role;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  activeScreen,
  onNavigate,
  currentRole
}) => {
  const patientItems = [
    { route: 'patient_dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { route: 'monitoring_dashboard', label: 'Monitor', icon: Activity },
    { route: 'digital_twin', label: 'Twin', icon: Sparkles },
    { route: 'patient_rehabilitation', label: 'Rehab', icon: Dumbbell },
    { route: 'patient_profile', label: 'Profile', icon: User }
  ];

  const clinicianItems = [
    { route: 'clinician_dashboard', label: 'Patients', icon: Users },
    { route: 'clinician_analytics', label: 'Analytics', icon: LineChart },
    { route: 'patient_appointments', label: 'Schedule', icon: Calendar },
    { route: 'notifications', label: 'Alerts', icon: Bell }
  ];

  const items = currentRole === 'CLINICIAN' ? clinicianItems : patientItems;
  const isTealTheme = currentRole === 'PATIENT';

  return (
    <nav className="sticky bottom-0 z-40 w-full bg-[#111827] border-t border-slate-800 px-4 py-2 flex items-center justify-around backdrop-blur-lg">
      {items.map((item) => {
        const Icon = item.icon;
        const isSelected = activeScreen === item.route;
        return (
          <button
            key={item.route}
            onClick={() => onNavigate(item.route)}
            className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl transition-all duration-200 ${
              isSelected
                ? isTealTheme
                  ? 'text-[#00BFA5] bg-[#00BFA5]/10 font-bold scale-105'
                  : 'text-[#7C4DFF] bg-[#7C4DFF]/10 font-bold scale-105'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon className="w-5 h-5" />
            <span className="text-[11px] font-sans tracking-tight">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
