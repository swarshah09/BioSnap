import { useEffect, type ReactNode } from 'react';
import { create } from 'zustand';
import { useTranslation } from 'react-i18next';
import { CircleAlert, Inbox, RotateCw } from 'lucide-react';
import { Button } from './ui';
import { useErrorText } from '@/lib/hooks';
import s from './feedback.module.scss';

// ---- toasts (announced through an aria-live region)
interface Toast {
  id: number;
  text: string;
  tone: 'good' | 'bad' | 'info';
}
const useToasts = create<{
  items: Toast[];
  push: (t: Omit<Toast, 'id'>) => void;
  drop: (id: number) => void;
}>((set) => ({
  items: [],
  push: (t) => set((st) => ({ items: [...st.items, { ...t, id: Date.now() + Math.random() }].slice(-3) })),
  drop: (id) => set((st) => ({ items: st.items.filter((x) => x.id !== id) })),
}));
export const toast = (text: string, tone: Toast['tone'] = 'info') =>
  useToasts.getState().push({ text, tone });

export function Toaster() {
  const { items, drop } = useToasts();
  useEffect(() => {
    const timers = items.map((i) => setTimeout(() => drop(i.id), 6000));
    return () => timers.forEach(clearTimeout);
  }, [items, drop]);
  return (
    <div className={s.toasts} aria-live="polite" role="status">
      {items.map((i) => (
        <div key={i.id} className={`${s.toast} ${s[i.tone]}`}>
          {i.text}
        </div>
      ))}
    </div>
  );
}

export const Skeleton = ({ h = 20, w = '100%', r = 8 }: { h?: number; w?: string | number; r?: number }) => (
  <span className={s.skeleton} style={{ height: h, width: w, borderRadius: r }} aria-hidden />
);
export const SkeletonCards = ({ n = 3 }: { n?: number }) => (
  <div className={s.skelGrid} aria-busy="true" aria-label="Loading">
    {Array.from({ length: n }, (_, i) => (
      <Skeleton key={i} h={120} r={14} />
    ))}
  </div>
);

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className={s.empty}>
      <Inbox size={36} aria-hidden />
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const { t } = useTranslation();
  const txt = useErrorText();
  return (
    <div className={s.error} role="alert">
      <CircleAlert size={28} aria-hidden />
      <p>{txt(error)}</p>
      {retry && (
        <Button variant="secondary" onClick={retry} icon={<RotateCw size={18} aria-hidden />}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  );
}

/** Standard loading / error / empty handling so every screen has meaningful states. */
export function Async<T>({
  q,
  children,
  empty,
  skeleton,
}: {
  q: { isLoading: boolean; error: unknown; data: T | undefined; refetch: () => unknown };
  children: (d: T) => ReactNode;
  empty?: (d: T) => boolean;
  skeleton?: ReactNode;
}) {
  const { t } = useTranslation();
  if (q.isLoading) return <>{skeleton ?? <SkeletonCards />}</>;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (q.data === undefined) return null;
  if (empty?.(q.data)) return <EmptyState title={t('common.nothingYet')} />;
  return <>{children(q.data)}</>;
}
