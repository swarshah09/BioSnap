import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, Button, Modal } from '@/components/ui';
import { useAct } from '@/lib/hooks';
import s from './broker.module.scss';

// Brand-derived chart palette (distinguishable in greyscale: dark green / mid green / gold / earth / slate).
export const COLORS = [
  '#174A36',
  '#27865A',
  '#D5A548',
  '#896B49',
  '#4F6D7A',
  '#9CBF8E',
  '#B3261E',
  '#6D5337',
  '#7B8FA1',
  '#C0A062',
];

export function ChartCard({
  title,
  note,
  children,
  height = 260,
}: {
  title: string;
  note?: string;
  children: ReactNode;
  height?: number;
}) {
  return (
    <Card className={s.chart}>
      <h3>{title}</h3>
      <div style={{ height }} role="img" aria-label={title}>
        {children}
      </div>
      {note && <p className={s.note}>{note}</p>}
    </Card>
  );
}

export const rupeeTick = (v: number) =>
  v >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : v >= 1000 ? `₹${(v / 1000).toFixed(0)}k` : `₹${v}`;

/** Confirmation modal for an action that calls the API. Keeps destructive/financial actions explicit. */
export function ConfirmAction({
  open,
  onClose,
  title,
  body,
  confirmLabel,
  run,
  danger = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  run: () => Promise<unknown>;
  danger?: boolean;
}) {
  const { t } = useTranslation();
  const m = useAct(run, { onSuccess: onClose });
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={m.isPending} onClick={() => m.mutate()}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {body}
    </Modal>
  );
}

export function useToggle(initial = false) {
  const [on, set] = useState(initial);
  return [on, () => set(true), () => set(false)] as const;
}
export const rupeesToPaise = (v: string | number) => Math.round(Number(v) * 100);
