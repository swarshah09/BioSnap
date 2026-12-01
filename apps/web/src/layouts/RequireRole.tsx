import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { Role } from '@biosnap/shared';
import { homeFor, useAuth } from '@/lib/auth';
import { Skeleton } from '@/components/feedback';

/** Client-side convenience only. The API enforces the same rules and is the real security boundary. */
export function RequireRole({ role }: { role: Role }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading)
    return (
      <div style={{ padding: 24 }}>
        <Skeleton h={40} />
      </div>
    );
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (user.role !== role) return <Navigate to={homeFor(user.role)} replace />;
  return <Outlet />;
}
