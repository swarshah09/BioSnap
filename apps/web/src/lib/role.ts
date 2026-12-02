import type { Role } from '@biosnap/shared';

/**
 * TEMPORARY (no sign-in): the role the user is acting as is simply the app they are in.
 * /seller/* -> seller, /consumer/* -> consumer, /broker/* -> broker; public pages have no role.
 * The API receives it as the `x-biosnap-role` header. Remove this once real sign-in is integrated.
 */
export function roleFromPath(pathname: string): Role | undefined {
  const first = pathname.split('/')[1];
  return first === 'seller' || first === 'consumer' || first === 'broker' ? first : undefined;
}
export const currentRole = () =>
  typeof window === 'undefined' ? undefined : roleFromPath(window.location.pathname);
