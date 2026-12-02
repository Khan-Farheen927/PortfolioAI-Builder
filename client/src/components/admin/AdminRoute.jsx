import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { Spinner } from '../ui/Primitives.jsx';

/**
 * Role-Based Access Control (RBAC) guard for `/admin/*` frontend routes.
 *
 * Every `/api/admin/*` endpoint also enforces `requireAuth` + `requireAdmin`
 * independently on the server so client routing can never be bypassed.
 */
export default function AdminRoute() {
  const { user, loading, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <Spinner label="Verifying administrator session…" />
      </div>
    );
  }

  if (!user) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace state={{ from: next }} />;
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-6 text-center">
        <div className="max-w-md rounded-2xl border border-line bg-surface p-8 shadow-float">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-dangerLine bg-dangerSoft text-danger">
            <ShieldAlert size={22} aria-hidden="true" />
          </span>
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-danger">
            403 · Access Restricted
          </p>
          <h1 className="mt-2 text-xl font-semibold text-ink">
            Administrator privileges required
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Your account (<span className="font-medium text-ink">{user.email}</span>) is signed in with the standard{' '}
            <code className="rounded bg-canvasAlt px-1.5 py-0.5 font-mono text-xs text-ink">USER</code> role and cannot
            access the PortiAI Admin Console.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <Link to="/dashboard" className="btn-primary btn-sm">
              <ArrowLeft size={13} aria-hidden="true" />
              Return to User Studio
            </Link>
            <Link to="/" className="btn-secondary btn-sm">
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
