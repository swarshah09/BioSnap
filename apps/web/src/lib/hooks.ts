import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from './api';
import { toast } from '@/components/feedback';

export const useGet = <T = any>(url: string | null, opts: Partial<UseQueryOptions<T>> = {}) =>
  useQuery<T>({
    queryKey: [url],
    queryFn: () => api.get<T>(url!),
    enabled: !!url,
    ...opts,
  } as UseQueryOptions<T>);

export const useList = <T = any>(
  url: string,
  opts: Partial<UseQueryOptions<{ data: T[]; meta?: any }>> = {},
) =>
  useQuery<{ data: T[]; meta?: any }>({
    queryKey: [url, 'list'],
    queryFn: () => api.list<T>(url),
    ...opts,
  } as UseQueryOptions<{ data: T[]; meta?: any }>);

/** Plain-language, translatable error text: errors.<CODE> if we have it, else the server's message. */
export function useErrorText() {
  const { t } = useTranslation();
  return (e: unknown) => {
    if (e instanceof ApiError) return t(`errors.${e.code}`, { defaultValue: e.message });
    return t('errors.NETWORK');
  };
}

/** Mutation helper: invalidates cached queries afterwards and shows a plain-language toast on failure. */
export function useAct<V = void, R = any>(
  fn: (v: V) => Promise<R>,
  opts: { success?: string; onSuccess?: (r: R, v: V) => void } = {},
) {
  const qc = useQueryClient();
  const { t } = useTranslation();
  const errText = useErrorText();
  return useMutation<R, unknown, V>({
    mutationFn: fn,
    onSuccess: (r, v) => {
      qc.invalidateQueries();
      if (opts.success) toast(t(opts.success), 'good');
      opts.onSuccess?.(r, v);
    },
    onError: (e) => toast(errText(e), 'bad'),
  });
}
