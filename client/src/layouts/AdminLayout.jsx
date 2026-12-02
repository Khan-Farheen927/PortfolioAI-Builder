import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Cpu,
  CreditCard,
  FolderKanban,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  Repeat,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import Logo from '../components/ui/Logo.jsx';
import ThemeToggle from '../components/ui/ThemeToggle.jsx';
import GlobalAlexaAssistant from '../components/alexa/GlobalAlexaAssistant.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { initials } from '../utils/format.js';

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/portfolios', label: 'Portfolios', icon: FolderKanban },
  { to: '/admin/ai-projects', label: 'AI Projects', icon: Cpu },
  { to: '/admin/templates', label: 'Templates', icon: LayoutTemplate },
  { to: '/admin/subscriptions', label: 'Subscriptions', icon: Repeat },
  { to: '/admin/payments', label: 'Payments', icon: CreditCard },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

const SECTION_TITLES = {
  '/admin': 'Admin Dashboard',
  '/admin/users': 'User Management',
  '/admin/portfolios': 'Portfolio Management',
  '/admin/subscriptions': 'Subscription Management',
  '/admin/payments': 'Payment Management',
  '/admin/templates': 'Template Management',
  '/admin/ai-projects': 'AI Project Management',
  '/admin/settings': 'Admin Settings & Audit Logs',
};

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
      toast.success('Signed out of Admin Console.');
      navigate('/login', { replace: true });
    } catch (err) {
      toast.error(err.message || 'Could not sign out.');
    } finally {
      setSigningOut(false);
    }
  };

  const pageTitle = SECTION_TITLES[location.pathname] || 'Admin Console';

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 bg-overlay lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={`sidebar-shell fixed inset-y-0 left-0 z-50 flex w-[256px] flex-col border-r transition-transform duration-200 lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-line px-4">
          <div className="flex items-center gap-2.5">
            <Logo to="/admin" />
            <span className="badge-cyan">ADMIN</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="btn-ghost h-8 w-8 p-0 lg:hidden"
            aria-label="Close admin sidebar"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4 scroll-slim">
          <p className="mb-2 px-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-faint">
            Platform Operations
          </p>
          <nav aria-label="Admin navigation" className="flex flex-col gap-1">
            {ADMIN_NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      size={16}
                      className={`shrink-0 transition-colors ${isActive ? 'text-highlight' : ''}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="mt-6 rounded-xl border border-line bg-canvasAlt p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink">
              <ShieldCheck size={14} className="text-brandCyan-ink" aria-hidden="true" />
              RBAC Protected
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
              All mutations are verified server-side against live ADMIN role permissions and logged in the audit trail.
            </p>
          </div>
        </div>

        <div className="border-t border-line p-3 space-y-2">
          <Link to="/dashboard" className="btn-secondary btn-sm w-full justify-between">
            <span>User Workspace</span>
            <ArrowUpRight size={13} aria-hidden="true" />
          </Link>

          <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvasAlt px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-contrast">
                {initials(user?.name || 'Admin')}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-ink">{user?.name}</p>
                <p className="truncate text-[10.5px] text-muted">{user?.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="btn-ghost h-7 w-7 p-0 text-muted hover:text-danger"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-[256px]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-line px-4 sm:px-6 lg:px-8 glass-bar">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="btn-ghost h-9 w-9 p-0 lg:hidden"
              aria-label="Open admin menu"
            >
              <Menu size={18} aria-hidden="true" />
            </button>
            <div>
              <h1 className="text-[16px] font-semibold tracking-[-0.015em] text-ink sm:text-[18px]">
                {pageTitle}
              </h1>
              <p className="hidden text-[11.5px] text-muted sm:block">
                PortiAI Platform Administration · Verified Live Database Metrics
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle size="sm" />
            <Link to="/" className="btn-ghost btn-sm hidden sm:inline-flex">
              Public Site
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-[1280px] p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
      <GlobalAlexaAssistant />
    </div>
  );
}
