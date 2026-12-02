import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EmptyState } from './feedback';
import { Button } from './ui';
import s from './data.module.scss';

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: 'end';
  hideOnMobile?: boolean;
}

/** Responsive table: a normal table on tablets and desktops, stacked cards (label + value) on phones. */
export function DataTable<T extends { _id?: string }>({
  columns,
  rows,
  onRowClick,
  empty,
  caption,
}: {
  columns: Column<T>[];
  rows: T[];
  onRowClick?: (r: T) => void;
  empty?: string;
  caption?: string;
}) {
  const { t } = useTranslation();
  if (!rows.length) return <EmptyState title={empty ?? t('common.nothingYet')} />;
  return (
    <div className={s.wrap} tabIndex={0} role="region" aria-label={caption ?? t('common.table')}>
      <table className={s.table}>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={`${c.align === 'end' ? s.end : ''} ${c.hideOnMobile ? s.hm : ''}`}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r._id ?? i} className={onRowClick ? s.click : ''} onClick={() => onRowClick?.(r)}>
              {columns.map((c) => (
                <td
                  key={c.key}
                  data-label={c.header}
                  className={`${c.align === 'end' ? s.end : ''} ${c.hideOnMobile ? s.hm : ''}`}
                >
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({
  page,
  total,
  limit,
  onPage,
}: {
  page: number;
  total: number;
  limit: number;
  onPage: (p: number) => void;
}) {
  const { t } = useTranslation();
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  return (
    <nav className={s.pager} aria-label={t('common.pagination')}>
      <Button
        variant="secondary"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        icon={<ChevronLeft size={18} aria-hidden />}
      >
        {t('common.prev')}
      </Button>
      <span>{t('common.pageOf', { page, pages })}</span>
      <Button
        variant="secondary"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
        icon={<ChevronRight size={18} aria-hidden />}
      >
        {t('common.next')}
      </Button>
    </nav>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'default',
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
  tone?: 'default' | 'gold' | 'green';
}) {
  return (
    <div className={`${s.stat} ${s[tone]}`}>
      {icon && <span className={s.statIcon}>{icon}</span>}
      <div>
        <p className={s.statLabel}>{label}</p>
        <p className={s.statValue}>{value}</p>
        {hint && <p className={s.statHint}>{hint}</p>}
      </div>
    </div>
  );
}

export const Grid = ({
  children,
  min = 220,
  className = '',
  dense = false,
}: {
  children: ReactNode;
  min?: number;
  className?: string;
  /** Stat-card grids: two compact columns on phones. */
  dense?: boolean;
}) => (
  <div
    className={`${s.grid} ${dense ? s.dense : ''} ${className}`}
    style={{ gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${min}px), 1fr))` }}
  >
    {children}
  </div>
);

export const DL = ({ items }: { items: [string, ReactNode][] }) => (
  <dl className={s.dl}>
    {items.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);
