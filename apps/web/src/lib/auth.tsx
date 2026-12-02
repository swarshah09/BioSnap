import { createContext, useContext, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import type { Role } from '@biosnap/shared';
import { api } from './api';
import { roleFromPath } from './role';

export interface Me {
  id: string;
  name: string;
  email: string;
  role: Role;
  language: string;
  isDemo: boolean;
}
interface Ctx {
  /** The demo user for the app the visitor is in (null on public pages). There is no sign-in for now. */
  user: Me | null;
  loading: boolean;
}
const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);
export const homeFor = (role: Role) => `/${role}/dashboard`;

export function AuthProvider({ children }: { children: ReactNode }) {
  const role = roleFromPath(useLocation().pathname);
  const q = useQuery<Me | null>({
    queryKey: ['me', role],
    queryFn: () =>
      api
        .get<{ user: Me | null }>('/auth/session')
        .then((r) => r.user)
        .catch(() => null),
    enabled: !!role,
    staleTime: 60_000,
    retry: false,
  });
  return (
    <AuthCtx.Provider value={{ user: role ? (q.data ?? null) : null, loading: !!role && q.isLoading }}>
      {children}
    </AuthCtx.Provider>
  );
}
