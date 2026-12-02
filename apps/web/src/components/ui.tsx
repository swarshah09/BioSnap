import { forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, CircleAlert, CircleCheck, CircleX, Clock, Loader2, X, Info } from 'lucide-react';
import { SpeakButton } from '@/voice/components';
import s from './ui.module.scss';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'md' | 'lg';
  loading?: boolean;
  block?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = 'primary', size = 'md', loading, block, icon, children, className = '', disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      className={`${s.btn} ${s[variant]} ${s[size]} ${block ? s.block : ''} ${className}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Loader2 className={s.spin} size={20} aria-hidden /> : icon}
      <span>{children}</span>
    </button>
  );
});

export function LinkButton({
  variant = 'primary',
  size = 'md',
  block,
  icon,
  children,
  className = '',
  ...rest
}: LinkProps & { variant?: Variant; size?: 'md' | 'lg'; block?: boolean; icon?: ReactNode }) {
  return (
    <Link className={`${s.btn} ${s[variant]} ${s[size]} ${block ? s.block : ''} ${className}`} {...rest}>
      {icon}
      <span>{children}</span>
    </Link>
  );
}

export const Card = ({
  children,
  className = '',
  pad = true,
  as: Tag = 'div',
}: {
  children: ReactNode;
  className?: string;
  pad?: boolean;
  as?: 'div' | 'section' | 'article';
}) => <Tag className={`${s.card} ${pad ? s.pad : ''} ${className}`}>{children}</Tag>;

// Status is never conveyed by colour alone: every badge has an icon AND a text label.
const TONES: Record<string, { tone: 'good' | 'warn' | 'bad' | 'info' | 'neutral'; icon: typeof Check }> = {
  APPROVED: { tone: 'good', icon: CircleCheck },
  SETTLED: { tone: 'good', icon: CircleCheck },
  COMPLETED: { tone: 'good', icon: CircleCheck },
  PAID: { tone: 'good', icon: CircleCheck },
  ACTIVE: { tone: 'good', icon: CircleCheck },
  VERIFIED: { tone: 'good', icon: CircleCheck },
  WEIGHT_VERIFIED: { tone: 'good', icon: CircleCheck },
  READY: { tone: 'good', icon: CircleCheck },
  IN_STOCK: { tone: 'good', icon: CircleCheck },
  AVAILABLE: { tone: 'good', icon: CircleCheck },
  ACCEPTED: { tone: 'good', icon: CircleCheck },
  REJECTED: { tone: 'bad', icon: CircleX },
  CANCELLED: { tone: 'bad', icon: CircleX },
  SUSPENDED: { tone: 'bad', icon: CircleX },
  OUT_OF_STOCK: { tone: 'bad', icon: CircleX },
  FAILED: { tone: 'bad', icon: CircleX },
  MAINTENANCE: { tone: 'bad', icon: CircleX },
  EXPIRED: { tone: 'bad', icon: CircleX },
  LOW_STOCK: { tone: 'warn', icon: CircleAlert },
  PENDING: { tone: 'warn', icon: Clock },
  DRAFT: { tone: 'neutral', icon: Clock },
  SUPERSEDED: { tone: 'neutral', icon: Clock },
  SCHEDULED: { tone: 'info', icon: Clock },
};
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const { t } = useTranslation();
  const m = TONES[status] ?? { tone: 'info' as const, icon: Info };
  const Icon = m.icon;
  return (
    <span className={`${s.badge} ${s[m.tone]}`}>
      <Icon size={14} aria-hidden />
      {label ?? t(`status.${status}`, { defaultValue: status.replace(/_/g, ' ').toLowerCase() })}
    </span>
  );
}
export const Pill = ({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'good' | 'warn' | 'bad' | 'info' | 'neutral';
}) => <span className={`${s.badge} ${s[tone]}`}>{children}</span>;

/** Banner used for "demo data", "demo estimate", "modelled impact" etc. so simulated content is always labelled. */
export const Notice = ({
  children,
  tone = 'warn',
  icon,
}: {
  children: ReactNode;
  tone?: 'warn' | 'info' | 'bad' | 'good';
  icon?: ReactNode;
}) => (
  <div className={`${s.notice} ${s[`n_${tone}`]}`} role={tone === 'bad' ? 'alert' : 'note'}>
    {icon ?? <Info size={20} aria-hidden />}
    <div>{children}</div>
  </div>
);

export function PageHeader({
  title,
  intro,
  introKey,
  actions,
  speak = true,
}: {
  title: string;
  intro?: string;
  introKey?: string;
  actions?: ReactNode;
  speak?: boolean;
}) {
  return (
    <header className={s.pageHeader}>
      <div className={s.titleBlock}>
        <div className={s.titleRow}>
          <h1>{title}</h1>
          {speak &&
            (introKey ? (
              <SpeakButton k={introKey} size="sm" />
            ) : intro ? (
              <SpeakButton text={`${title}. ${intro}`} size="sm" />
            ) : null)}
        </div>
        {intro && <p className={s.intro}>{intro}</p>}
      </div>
      {actions && <div className={s.headerActions}>{actions}</div>}
    </header>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current!;
    const focusables = () =>
      Array.from(
        el.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((x) => !x.hasAttribute('disabled'));
    focusables()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab') {
        const f = focusables();
        if (!f.length) return;
        const first = f[0],
          last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className={s.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={s.modal} role="dialog" aria-modal="true" aria-labelledby={id}>
        <div className={s.modalHead}>
          <h2 id={id}>{title}</h2>
          <button type="button" className={s.iconBtn} onClick={onClose} aria-label={t('common.close')}>
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className={s.modalBody}>{children}</div>
        {footer && <div className={s.modalFoot}>{footer}</div>}
      </div>
    </div>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div
      className={s.progress}
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

/** Wizard progress indicator: current step is announced to screen readers and shown with text, not just colour. */
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t('common.progress')} className={s.stepper}>
      <p className={s.stepLabel}>
        {t('common.stepOf', { current: current + 1, total: steps.length })}: <strong>{steps[current]}</strong>
      </p>
      <ol>
        {steps.map((st, i) => (
          <li
            key={st}
            className={i < current ? s.done : i === current ? s.now : ''}
            aria-current={i === current ? 'step' : undefined}
          >
            <span>{i < current ? <Check size={14} aria-hidden /> : i + 1}</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export interface TimelineItem {
  key: string;
  label: string;
  state: 'done' | 'current' | 'todo';
  meta?: string;
}
export function Timeline({ items }: { items: TimelineItem[] }) {
  const { t } = useTranslation();
  return (
    <ol className={s.timeline}>
      {items.map((it) => (
        <li key={it.key} className={s[it.state]} aria-current={it.state === 'current' ? 'step' : undefined}>
          <span className={s.dot}>
            {it.state === 'done' ? (
              <Check size={14} aria-hidden />
            ) : it.state === 'current' ? (
              <Clock size={14} aria-hidden />
            ) : null}
          </span>
          <div>
            <strong>{it.label}</strong>
            <span className="sr-only">
              {it.state === 'done'
                ? t('common.done')
                : it.state === 'current'
                  ? t('common.inProgress')
                  : t('common.upcoming')}
            </span>
            {it.meta && <small>{it.meta}</small>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function Logo({ light = false, size = 36 }: { light?: boolean; size?: number }) {
  return (
    <span className={s.logo} style={{ color: light ? '#fff' : 'var(--forest)' }}>
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
        <rect width="64" height="64" rx="16" fill={light ? '#fff' : '#174A36'} />
        <path d="M18 44c0-14 9-24 28-26-1 17-9 28-24 28-2 0-4-.5-4-2z" fill={light ? '#174A36' : '#E7F0E8'} />
        <path
          d="M20 46c6-10 12-16 20-21"
          stroke={light ? '#fff' : '#174A36'}
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M12 22v-6h6M52 22v-6h-6M12 42v6h6M52 42v6h-6"
          stroke="#D5A548"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
      <span data-wordmark>
        BioSnap<small>Markets</small>
      </span>
    </span>
  );
}
