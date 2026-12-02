import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ClipboardCheck, PackageSearch, Truck } from 'lucide-react';
import { Async } from '@/components/feedback';
import { Notice, PageHeader, StatusBadge } from '@/components/ui';
import { DataTable, Grid, Pager, StatCard } from '@/components/data';
import { useGet, useList } from '@/lib/hooks';
import { date, weight } from '@/lib/format';
import s from './broker.module.scss';

const FILTERS = [
  'OPEN',
  'REQUESTED',
  'UNDER_REVIEW',
  'QUOTED',
  'CONFIRMED',
  'SOURCING',
  'READY',
  'COMPLETED',
  'CLOSED',
] as const;
const STATUS_FOR: Record<string, string> = {
  OPEN: 'REQUESTED,UNDER_REVIEW,QUOTED,CONFIRMED,SOURCING,READY',
  CLOSED: 'CANCELLED,REJECTED',
};
// What the broker has to do next, per stage.
const NEXT: Record<string, string> = {
  REQUESTED: 'review',
  UNDER_REVIEW: 'quote',
  QUOTED: 'waitBuyer',
  CONFIRMED: 'allocate',
  SOURCING: 'source',
  READY: 'handover',
};

/** Broker queue: every buyer request lands here for review, quotation, allocation, sourcing and fulfilment. */
export default function BulkOrders() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const [f, setF] = useState<(typeof FILTERS)[number]>('OPEN');
  const [page, setPage] = useState(1);
  const dash = useGet<any>('/analytics/dashboard');
  const gaps = useGet<any[]>('/bulk-orders/supply-gaps');
  const q = useList<any>(`/bulk-orders?limit=15&page=${page}&status=${STATUS_FOR[f] ?? f}`);
  const b = dash.data?.bulkOrders;
  return (
    <>
      <PageHeader title={t('broker.bulk.title')} intro={t('broker.bulk.intro')} speak={false} />
      {b && (
        <Grid min={190} dense>
          <StatCard
            icon={<ClipboardCheck size={20} aria-hidden />}
            tone={b.awaitingAction ? 'gold' : undefined}
            label={t('broker.bulk.awaiting')}
            value={b.awaitingAction}
            hint={t('broker.bulk.awaitingHint')}
          />
          <StatCard
            icon={<PackageSearch size={20} aria-hidden />}
            label={t('broker.bulk.quoted')}
            value={b.quoted}
          />
          <StatCard
            icon={<Truck size={20} aria-hidden />}
            label={t('broker.bulk.sourcing')}
            value={b.sourcing}
          />
          <StatCard
            icon={<AlertTriangle size={20} aria-hidden />}
            tone={b.shortfallKg ? 'gold' : undefined}
            label={t('broker.bulk.shortfall')}
            value={weight(b.shortfallKg)}
            hint={t('broker.bulk.shortfallHint')}
          />
        </Grid>
      )}
      <Async q={gaps} empty={(d) => !d.length}>
        {(rows) => (
          <Notice tone="warn">
            <strong>{t('broker.bulk.gapsTitle')}</strong>{' '}
            {rows
              .filter((g) => g.shortfallKg > 0)
              .map((g) => `${t(`biomass.${g.category}`)} ${g.grade}: ${weight(g.shortfallKg)}`)
              .join(' · ') || t('broker.bulk.noGaps')}
          </Notice>
        )}
      </Async>
      <div className={s.tabs} role="tablist" aria-label={t('broker.bulk.filter')}>
        {FILTERS.map((x) => (
          <button
            key={x}
            role="tab"
            aria-selected={f === x}
            className={f === x ? s.on : ''}
            onClick={() => {
              setF(x);
              setPage(1);
            }}
          >
            {t(`broker.bulk.filters.${x}`)}
          </button>
        ))}
      </div>
      <Async q={q} empty={(d) => !d.data.length}>
        {(d) => (
          <>
            <DataTable
              caption={t('broker.bulk.title')}
              rows={d.data}
              onRowClick={(r) => nav(`/broker/bulk-orders/${r._id}`)}
              columns={[
                {
                  key: 'c',
                  header: t('orders.order'),
                  render: (r) => <Link to={`/broker/bulk-orders/${r._id}`}>{r.code}</Link>,
                },
                {
                  key: 'b',
                  header: t('broker.bulk.buyer'),
                  render: (r) => r.company?.name ?? r.buyer?.name,
                  hideOnMobile: true,
                },
                { key: 'm', header: t('bulk.material'), render: (r) => r.items[0]?.name },
                {
                  key: 'q',
                  header: t('cart.qty'),
                  render: (r) => weight(r.items[0]?.quantityKg),
                  align: 'end',
                },
                {
                  key: 'd',
                  header: t('bulk.date'),
                  render: (r) => date(r.preferredDate),
                  hideOnMobile: true,
                },
                {
                  key: 's',
                  header: t('seller.statusCol'),
                  render: (r) => (
                    <StatusBadge
                      status={r.status}
                      label={t(
                        r.status === 'READY'
                          ? `bulk.status.READY_${r.fulfilment}`
                          : `bulk.status.${r.status}`,
                      )}
                    />
                  ),
                },
                {
                  key: 'n',
                  header: t('broker.bulk.next'),
                  render: (r) =>
                    NEXT[r.status] ? <strong>{t(`broker.bulk.nextAction.${NEXT[r.status]}`)}</strong> : '-',
                  hideOnMobile: true,
                },
              ]}
            />
            <Pager page={page} total={d.meta?.total ?? 0} limit={15} onPage={setPage} />
          </>
        )}
      </Async>
    </>
  );
}
