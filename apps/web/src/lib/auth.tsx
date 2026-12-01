import { createContext, useContext, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Role } from '@biosnap/shared';
import { api } from './api';
import { setAppLanguage } from '@/i18n';

export interface Me {
  id: string;
  name: string;
  email: string;
  role: Role;
  language: string;
  isDemo: boolean;
}
interface Ctx {
  user: Me | null;
  loading: boolean;
  refresh: () => Promise<unknown>;
  signIn: (u: Me) => void;
  signOut: () => Promise<void>;
}
const AuthCtx = createContext<Ctx>(null as unknown as Ctx);
export const useAuth = () => useContext(AuthCtx);
export const homeFor = (role: Role) => `/${role === 'consumer' ? 'consumer' : role}/dashboard`;

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const q = useQuery<Me | null>({
    queryKey: ['me'],
    queryFn: () =>
      api
        .get<{ user: Me | null }>('/auth/session')
        .then((r) => r.user)
        .catch(() => null),
    staleTime: 60_000,
    retry: false,
  });
  const signIn = (u: Me) => {
    // Drop cached data from the previous account, but keep the session entry so route guards never see a "no user" gap.
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
    qc.setQueryData(['me'], u);
    if (u.language) setAppLanguage(u.language).catch(() => undefined);
  };
  const signOut = async () => {
    await api.post('/auth/logout').catch(() => undefined);
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
    qc.setQueryData(['me'], null);
  };
  return (
    <AuthCtx.Provider
      value={{ user: q.data ?? null, loading: q.isLoading, refresh: q.refetch, signIn, signOut }}
    >
      {children}
    </AuthCtx.Provider>
  );
}
