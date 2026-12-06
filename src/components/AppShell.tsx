import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Building2,
  ChevronRight,
  Compass,
  FileText,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Send,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Logo } from './Logo';

interface AppShellProps {
  breadcrumbs?: Array<{ label: string; to?: string }>;
  actions?: ReactNode;
  children: ReactNode;
}

const NAV_ITEMS = [
  { label: 'Dashboard', to: '/app/dashboard', icon: LayoutDashboard },
  { label: 'Discover Founders', to: '/app/discover', icon: Compass },
  { label: 'Email Generator', to: '/app/emails/new', icon: Mail },
  { label: 'Outreach Tracker', to: '/app/outreach', icon: Send },
  { label: 'Startup Database', to: '/app/database', icon: Building2 },
  { label: 'Email Research', to: '/app/email-research', icon: ShieldCheck },
  { label: 'Resume & Profile', to: '/app/profile', icon: FileText },
];

export function AppShell({ breadcrumbs = [], actions, children }: AppShellProps) {
  const { user, systemStatus, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const initials = (user?.profile.fullName || user?.name || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/auth');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200">
      <div>
        <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200">
          <Link to="/app/dashboard" className="focus-visible:outline-none">
            <Logo />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="p-3 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-200 space-y-2.5 text-xs text-slate-500">
        {user?.isDemo ? (
          <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-indigo-900">
            <p className="font-medium">Demo Account Active</p>
            <p className="mt-0.5 text-indigo-700 leading-snug">
              Read-only curated catalog · {systemStatus?.databaseMode === 'mongodb' ? 'MongoDB' : 'Local Demo Storage'}.
            </p>
          </div>
        ) : null}
        <div className="flex items-center justify-between px-1">
          <span>SMTP status</span>
          <span
            className={`font-medium ${
              systemStatus?.smtpVerified
                ? 'text-emerald-700'
                : systemStatus?.smtpConfigured
                  ? 'text-amber-700'
                  : 'text-slate-600'
            }`}
          >
            {systemStatus?.smtpVerified
              ? 'SMTP Verified'
              : systemStatus?.smtpConfigured
                ? 'SMTP Unverified'
                : 'Not Configured'}
          </span>
        </div>
        <div className="flex items-center justify-between px-1">
          <span>Account email</span>
          <span
            className={`font-medium ${
              user?.isDemo
                ? 'text-slate-600'
                : user?.emailVerified
                  ? 'text-emerald-700'
                  : 'text-amber-700'
            }`}
          >
            {user?.isDemo ? 'Demo (Unverified)' : user?.emailVerified ? 'Verified' : 'Unverified'}
          </span>
        </div>
        <Link
          to="/app/onboarding"
          onClick={() => setMobileOpen(false)}
          className={`flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors ${
            location.pathname === '/app/onboarding' ? 'bg-slate-100' : 'bg-white'
          }`}
        >
          <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
          <span>Resume Onboarding Wizard</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-50">{sidebarContent}</div>
        </div>
      ) : null}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
            >
              <Menu className="h-4 w-4" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
              <Link
                to="/app/dashboard"
                className="text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap hidden sm:inline"
              >
                Workspace
              </Link>
              {breadcrumbs.map((crumb, idx) => (
                <span key={`${crumb.label}-${idx}`} className="flex items-center gap-1.5 min-w-0">
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0 hidden sm:inline" />
                  {crumb.to ? (
                    <Link
                      to={crumb.to}
                      className="text-slate-500 hover:text-slate-900 transition-colors truncate"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="font-medium text-slate-900 truncate">{crumb.label}</span>
                  )}
                </span>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {actions}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm hover:bg-slate-50 transition-colors"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-indigo-600 text-xs font-semibold text-white">
                  {initials || 'FR'}
                </span>
                <span className="hidden md:inline font-medium text-slate-800 max-w-[140px] truncate">
                  {user?.profile.fullName || user?.name}
                </span>
              </button>

              {menuOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg z-40"
                >
                  <div className="px-3.5 py-2 border-b border-slate-100">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {user?.profile.fullName || user?.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                  </div>
                  <Link
                    to="/app/profile"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <FileText className="h-4 w-4 text-slate-400" />
                    <span>Edit Resume & Profile</span>
                  </Link>
                  <Link
                    to="/app/onboarding"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <UserCheck className="h-4 w-4 text-slate-400" />
                    <span>Re-run Onboarding</span>
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-sm text-rose-700 hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign out</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
