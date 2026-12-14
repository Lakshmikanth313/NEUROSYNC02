import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  CalendarCheck,
  ClipboardCheck,
  Contrast,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Type,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface LayoutProps {
  children: React.ReactNode;
  realtimeStatus?: 'live' | 'reconnecting' | 'idle';
}

export const Layout: React.FC<LayoutProps> = ({ children, realtimeStatus = 'live' }) => {
  const { profile, signOut, accountDataError } = useAuth();
  const navigate = useNavigate();

  const [largeText, setLargeText] = useState<boolean>(() => {
    return typeof window !== 'undefined' && window.localStorage.getItem('ns_large_text') === '1';
  });
  const [highContrast, setHighContrast] = useState<boolean>(() => {
    return typeof window !== 'undefined' && window.localStorage.getItem('ns_high_contrast') === '1';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('ns-large-text', largeText);
    window.localStorage.setItem('ns_large_text', largeText ? '1' : '0');
  }, [largeText]);

  useEffect(() => {
    document.documentElement.classList.toggle('ns-high-contrast', highContrast);
    window.localStorage.setItem('ns_high_contrast', highContrast ? '1' : '0');
  }, [highContrast]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const isPatient = profile?.role === 'patient';
  const navItems = isPatient
    ? [
        { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
        { to: '/check-in', label: 'Check-In', icon: <CalendarCheck className="h-4 w-4" /> },
        { to: '/assessments', label: 'Assessments', icon: <ClipboardCheck className="h-4 w-4" /> },
        { to: '/rehab', label: 'Rehab', icon: <Dumbbell className="h-4 w-4" /> },
        { to: '/care', label: 'Care & Privacy', icon: <ShieldCheck className="h-4 w-4" /> },
      ]
    : [{ to: '/care-portal', label: 'Care Portal', icon: <Users className="h-4 w-4" /> }];

  return (
    <div className="min-h-screen bg-[var(--ns-dark-background)] text-[var(--ns-text-primary)] pb-24 md:pb-8">
      <header className="no-print sticky top-0 z-30 border-b border-[var(--ns-divider)] bg-[var(--ns-surface)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            to={isPatient ? '/dashboard' : '/care-portal'}
            className="flex items-center gap-2.5 min-h-[44px]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#00BFA5]/40 bg-[#00BFA5]/15">
              <Activity className="h-5 w-5 text-[#00BFA5]" />
            </div>
            <div>
              <span className="block text-sm font-bold tracking-tight">NeuroSync</span>
              <span className="block text-xs text-[var(--ns-text-secondary)] capitalize">
                {profile?.role ?? 'Recovery'} Workspace
              </span>
            </div>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 rounded-xl border border-[var(--ns-divider)] bg-[var(--ns-dark-background)] p-1"
          >
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `inline-flex min-h-[44px] items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#00BFA5] text-[#06211D]'
                      : 'text-[var(--ns-text-secondary)] hover:text-[var(--ns-text-primary)]'
                  }`
                }
              >
                {item.icon}
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {realtimeStatus !== 'idle' && (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[var(--ns-divider)] px-2.5 py-1 text-xs font-medium ${
                  realtimeStatus === 'live' ? 'text-[#00E676]' : 'text-[#FFAB00]'
                }`}
                aria-live="polite"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    realtimeStatus === 'live' ? 'bg-[#00E676]' : 'bg-[#FFAB00]'
                  }`}
                />
                {realtimeStatus === 'live' ? 'Live' : 'Reconnecting...'}
              </span>
            )}

            <button
              type="button"
              onClick={() => setLargeText((v) => !v)}
              aria-pressed={largeText}
              title="Toggle large text"
              aria-label="Toggle large text"
              className={`ns-touch-target inline-flex items-center justify-center rounded-lg border px-2.5 text-xs ${
                largeText
                  ? 'border-[#00BFA5] bg-[#00BFA5]/15 text-[#5DF2D6]'
                  : 'border-[var(--ns-divider)] bg-[var(--ns-card-surface)] text-[var(--ns-text-secondary)]'
              }`}
            >
              <Type className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setHighContrast((v) => !v)}
              aria-pressed={highContrast}
              title="Toggle high contrast"
              aria-label="Toggle high contrast"
              className={`ns-touch-target inline-flex items-center justify-center rounded-lg border px-2.5 text-xs ${
                highContrast
                  ? 'border-[#00BFA5] bg-[#00BFA5]/15 text-[#5DF2D6]'
                  : 'border-[var(--ns-divider)] bg-[var(--ns-card-surface)] text-[var(--ns-text-secondary)]'
              }`}
            >
              <Contrast className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              className="ns-touch-target inline-flex items-center gap-1.5 rounded-lg border border-[var(--ns-divider)] bg-[var(--ns-card-surface)] px-3 py-2 text-xs font-medium text-[var(--ns-text-primary)] hover:bg-[var(--ns-card-elevated)] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6">
        {accountDataError && (
          <div
            role="alert"
            className="rounded-xl border border-[#FF8A8A]/40 bg-[#FF8A8A]/10 px-4 py-3 text-sm text-[#FFB3B3]"
          >
            {accountDataError}
          </div>
        )}
        {children}
      </main>

      <nav
        aria-label="Mobile navigation"
        className="no-print fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--ns-divider)] bg-[var(--ns-surface)]/95 py-1.5 backdrop-blur md:hidden"
      >
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium ${
                isActive ? 'text-[#00BFA5]' : 'text-[var(--ns-text-secondary)]'
              }`
            }
          >
            {item.icon}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
};
