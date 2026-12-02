// Thin fetch wrapper: cookies (HTTP-only JWT), CSRF header, and the { ok, data, error } envelope.
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: any,
  ) {
    super(message);
  }
}

import { currentRole } from './role';

const BASE = '/api/v1';

async function request<T>(
  method: string,
  url: string,
  body?: unknown,
  form?: FormData,
): Promise<{ data: T; meta?: any }> {
  const res = await fetch(BASE + url, {
    method,
    credentials: 'include',
    headers: {
      'x-biosnap-csrf': '1',
      ...(currentRole() ? { 'x-biosnap-role': currentRole()! } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) {
    const e = json?.error;
    throw new ApiError(res.status, e?.code ?? 'NETWORK', e?.message ?? 'Request failed', e?.details);
  }
  return { data: json.data as T, meta: json.meta };
}

export const api = {
  get: <T = any>(url: string) => request<T>('GET', url).then((r) => r.data),
  list: <T = any>(url: string) => request<T[]>('GET', url),
  post: <T = any>(url: string, body?: unknown) => request<T>('POST', url, body ?? {}).then((r) => r.data),
  patch: <T = any>(url: string, body?: unknown) => request<T>('PATCH', url, body ?? {}).then((r) => r.data),
  upload: <T = any>(url: string, form: FormData) =>
    request<T>('POST', url, undefined, form).then((r) => r.data),
};

export const qs = (params: Record<string, string | number | undefined | null>) => {
  const p = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return p.length ? '?' + p.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&') : '';
};
