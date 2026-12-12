import React from 'react';
import { Activity, ShieldAlert, Wifi, LogOut } from 'lucide-react';
import type { PatientProfile, Role, UserProfile } from '../types';

interface NavbarProps {
  currentRole: Role;
  activePatient: PatientProfile;
  currentUser: UserProfile | null;
  onOpenSos: () => void;
  isBackendConnected: boolean;
  onLogout?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentRole,
  activePatient,
  currentUser,
  onOpenSos,
  isBackendConnected,
  onLogout
}) => {
  return (
    <header className="sticky top-0 z-40 w-full glass-card rounded-none border-b border-t-0 border-x-0 px-6 py-3 flex items-center justify-between backdrop-blur-md">
      {/* Brand Logo */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 via-blue-600 to-purple-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
          <Activity className="w-6 h-6 text-white animate-pulse" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-extrabold text-xl tracking-tight text-white font-sans">
              NEURO<span className="gradient-text">SYNC</span>
            </h1>
          </div>
          <p className="text-xs text-slate-400 font-medium hidden sm:block">
            Neurological Rehabilitation & Digital Twin Health Monitoring
          </p>
        </div>
      </div>

      {/* Center Actions */}
      <div className="flex items-center gap-3">
        {/* Live Backend Connection Indicator */}
        <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800 text-xs">
          <Wifi className={`w-3.5 h-3.5 ${isBackendConnected ? 'text-emerald-400' : 'text-amber-400'}`} />
          <span className="text-slate-300 font-medium">
            {isBackendConnected ? 'Backend Connected' : 'Backend Offline'}
          </span>
          <span className={isBackendConnected ? 'pulse-dot' : 'w-2 h-2 rounded-full bg-amber-400'} />
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-3">
        {/* Emergency SOS Button */}
        <button
          onClick={onOpenSos}
          className="btn-sos text-xs"
          title="Trigger Emergency SOS Protocol"
        >
          <ShieldAlert className="w-4 h-4 animate-bounce" />
          <span className="font-extrabold tracking-wider">EMERGENCY SOS</span>
        </button>

        {/* Profile Card & Logout */}
        <div className="flex items-center gap-2.5 pl-2 border-l border-slate-800">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-cyan-400 to-blue-500 flex items-center justify-center font-bold text-slate-950 text-xs shadow-md">
            {(currentUser?.name || activePatient.name).split(' ').map(n => n[0]).join('')}
          </div>
          <div className="hidden xl:block text-left">
            <div className="text-xs font-bold text-slate-200">
              {currentUser?.name || activePatient.name}
            </div>
            <div className="text-[10px] text-slate-400">
              {currentRole === 'PATIENT' ? `Patient · ${activePatient.strokeType}` : currentUser?.role || 'Clinician'}
            </div>
          </div>
          {onLogout && (
            <button
              onClick={onLogout}
              className="ml-1 p-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-rose-500/40 text-slate-400 hover:text-rose-400 transition-colors text-xs flex items-center gap-1"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
