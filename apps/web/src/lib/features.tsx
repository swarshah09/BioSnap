import { Navigate, Outlet } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { DEFAULT_FEATURES, type FeatureFlags, type FeatureKey } from '@biosnap/shared';
import { api } from './api';
import { Skeleton } from '@/components/feedback';

/**
 * Feature flags come from the API (GET /features), which also enforces them. While they load, everything is treated as
 * OFF so a disabled screen never flashes. See packages/shared/src/features.ts for what each flag covers.
 */
export function useFeatures() {
  const q = useQuery<FeatureFlags>({
    queryKey: ['features'],
    queryFn: () => api.get<FeatureFlags>('/features'),
    staleTime: 5 * 60_000,
    retry: 1,
  });
  return { flags: q.data ?? DEFAULT_FEATURES, loading: q.isLoading };
}
export const useFeature = (k: FeatureKey) => useFeatures().flags[k];

/** Product types the marketplace may show: raw waste always, processed fuels only when that feature is on. */
export function useProductTypes() {
  const processed = useFeature('processedFuelSales');
  return processed
    ? (['RAW_BIOMASS', 'PELLET', 'BRIQUETTE', 'CBG_ENQUIRY'] as const)
    : (['RAW_BIOMASS'] as const);
}

/** Route wrapper: a disabled feature is unreachable by URL as well as by navigation. */
export function FeatureGate({ flag, fallback }: { flag: FeatureKey; fallback: string }) {
  const { flags, loading } = useFeatures();
  if (loading)
    return (
      <div style={{ padding: 24 }}>
        <Skeleton h={40} />
      </div>
    );
  return flags[flag] ? <Outlet /> : <Navigate to={fallback} replace />;
}
