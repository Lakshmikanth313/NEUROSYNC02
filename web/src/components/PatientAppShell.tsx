import { ClipboardCheck, Dumbbell, LayoutDashboard, UserRound } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/patient/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/patient/assessments', label: 'Assessments', icon: ClipboardCheck },
  { to: '/patient/rehab', label: 'Rehab', icon: Dumbbell },
  { to: '/patient/profile', label: 'Care & Privacy', icon: UserRound },
] as const;

export default function PatientAppShell() {
  return (
    <div className="min-h-screen bg-[#0A0E1A] pb-24 text-slate-100">
      <Outlet />
      <nav
        aria-label="Patient navigation"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-[#111827]/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur"
      >
        <div className="mx-auto flex max-w-2xl items-stretch justify-around">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex min-h-14 min-w-16 flex-col items-center justify-center gap-1 rounded-xl px-2 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-teal-300/10 text-teal-200'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                }`
              }
            >
              <Icon aria-hidden="true" className="h-5 w-5" />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
