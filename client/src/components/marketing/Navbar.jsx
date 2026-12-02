import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Crown, LayoutDashboard, Menu, Shield, X } from 'lucide-react';
import Logo from '../ui/Logo.jsx';
import ThemeMenu from '../theme/ThemeMenu.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

const LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Features', to: '/features' },
  { label: 'Templates', to: '/templates' },
  { label: 'AI Project Builder', to: '/dashboard/project-builder' },
  { label: 'Pricing', to: '/premium' },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { user, loading, isPremium, isAdmin } = useAuth();
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname, location.hash]);

  const isActive = (link) => {
    if (link.to === '/') return location.pathname === '/';
    return (
      location.pathname === link.to ||
      (link.to === '/premium' && location.pathname === '/pricing') ||
      location.pathname.startsWith(`${link.to}/`)
    );
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line glass-bar">
      <div className="container-wide flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-7">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-6 md:flex">
            {LINKS.map((link) => (
              <Link
                key={link.label}
                to={link.to}
                aria-current={isActive(link) ? 'page' : undefined}
                className={`text-[13.5px] font-medium transition-colors ${
                  isActive(link) ? 'text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden items-center gap-2.5 md:flex">
            {loading ? (
              <span className="h-8 w-24 animate-pulse rounded-md bg-canvasAlt" aria-hidden="true" />
            ) : user ? (
              <>
                <span className={isPremium ? 'badge-premium' : 'badge-free'}>
                  {isPremium ? (
                    <>
                      <Crown size={10} aria-hidden="true" />
                      Premium
                    </>
                  ) : (
                    'Free Plan'
                  )}
                </span>
                {isAdmin ? (
                  <Link to="/admin" className="btn-secondary btn-sm">
                    <Shield size={13} className="text-brandCyan-ink" aria-hidden="true" />
                    Admin
                  </Link>
                ) : null}
                <Link to="/dashboard" className="btn-primary btn-sm">
                  <LayoutDashboard size={13} aria-hidden="true" />
                  Dashboard
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-2.5 text-[13.5px] font-medium text-muted transition-colors hover:text-ink"
                >
                  Sign In
                </Link>
                <Link to="/signup" className="btn-primary btn-sm">
                  Start Building
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </>
            )}
          </div>

          <ThemeMenu size="sm" />

          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-surfaceRaised hover:text-ink md:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {open ? (
        <div id="mobile-nav" className="border-t border-line bg-surface px-4 py-4 md:hidden animate-fadeIn">
          <nav aria-label="Mobile" className="flex flex-col gap-1">
            {LINKS.map((link) => (
              <Link
                key={link.label}
                to={link.to}
                className="rounded-md px-3 py-2.5 text-[14px] font-medium text-inkSoft hover:bg-surfaceRaised hover:text-ink"
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
              {user ? (
                <>
                  {isAdmin ? (
                    <Link to="/admin" className="btn-secondary w-full justify-center">
                      <Shield size={14} className="text-brandCyan-ink" aria-hidden="true" />
                      Open Admin Panel
                    </Link>
                  ) : null}
                  <Link to="/dashboard" className="btn-primary w-full justify-center">
                    Open Dashboard
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn-secondary w-full justify-center">
                    Sign in
                  </Link>
                  <Link to="/signup" className="btn-primary w-full justify-center">
                    Start Building Free
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
