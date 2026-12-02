import { Outlet } from 'react-router-dom';
import type { Role } from '@biosnap/shared';
import { useAuth } from '@/lib/auth';
import { Skeleton } from '@/components/feedback';

/**
 * No sign-in for now: entering /seller, /consumer or /broker is entering that app as its demo user.
 * The API still enforces role permissions on every request; the role comes from the URL (see lib/role.ts).
 * `role` is kept so the route table is unchanged when real sign-in is integrated.
 */
export function RequireRole({ role: _role }: { role: Role }) {
  const { loading } = useAuth();
  if (loading)
    return (
      <div style={{ padding: 24 }}>
        <Skeleton h={40} />
      </div>
    );
  return <Outlet />;
}
