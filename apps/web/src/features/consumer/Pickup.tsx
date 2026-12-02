import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Async } from '@/components/feedback';
import { Notice, PageHeader, StatusBadge } from '@/components/ui';
import { orderStatusLabel } from './shared';
import { DataTable } from '@/components/data';
import { useGet } from '@/lib/hooks';
import { date, money, weight } from '@/lib/format';

/** Self-pickup and delivery schedule for the buyer's orders + the hubs/collection centres where material can be collected. */
export default function Pickup() {
  const { t } = useTranslation();
  const orders = useGet<any[]>(
    '/orders?limit=50&status=INVENTORY_RESERVED,READY,PICKUP_SCHEDULED,DISPATCHED',
  );
  return (
    <>
      <PageHeader title={t('pickup.title')} intro={t('pickup.intro')} />
      <h2>{t('pickup.upcoming')}</h2>
      <Async q={orders} empty={(d) => !d.length}>
        {(rows) => (
          <DataTable
            caption={t('pickup.upcoming')}
            rows={rows}
            columns={[
              {
                key: 'c',
                header: t('orders.order'),
                render: (r) => <Link to={`/consumer/orders/${r._id}`}>{r.code}</Link>,
              },
              {
                key: 'f',
                header: t('checkout.fulfilment'),
                render: (r) => t(`checkout.mode.${r.fulfilment}`),
              },
              {
                key: 'd',
                header: t('checkout.date'),
                render: (r) => `${date(r.preferredDate)} · ${t(`checkout.slots.${r.timeSlot}`)}`,
              },
              {
                key: 'q',
                header: t('cart.qty'),
                render: (r) => weight(r.items.reduce((x: number, i: any) => x + i.quantityKg, 0)),
                hideOnMobile: true,
              },
              {
                key: 's',
                header: t('seller.statusCol'),
                render: (r) => <StatusBadge status={r.status} label={orderStatusLabel(t, r)} />,
              },
              {
                key: 'p',
                header: t('bulk.pickupPoint'),
                render: (r) => r.pickupPoint ?? (r.fulfilment === 'DELIVERY' ? t('bulk.mode.DELIVERY') : '-'),
              },
              {
                key: 't',
                header: t('checkout.total'),
                render: (r) => (r.pricing ? money(r.pricing.totalPaise) : '-'),
                align: 'end',
                hideOnMobile: true,
              },
            ]}
          />
        )}
      </Async>
      {/* Pickup points are given per order by BioSnap; where stock is held is not shown to buyers. */}
      <Notice tone="info">{t('bulk.pickupNote')}</Notice>
    </>
  );
}
