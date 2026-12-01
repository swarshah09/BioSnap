import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Async } from '@/components/feedback';
import { Card, Notice, PageHeader, StatusBadge } from '@/components/ui';
import { DataTable } from '@/components/data';
import { useGet } from '@/lib/hooks';
import { date, money, weight } from '@/lib/format';

/** Self-pickup and delivery schedule for the buyer's orders + the hubs/collection centres where material can be collected. */
export default function Pickup() {
  const { t } = useTranslation();
  const orders = useGet<any[]>(
    '/orders?limit=50&status=INVENTORY_RESERVED,READY,PICKUP_SCHEDULED,DISPATCHED',
  );
  const hubs = useGet<any[]>('/hubs');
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
              { key: 's', header: t('seller.statusCol'), render: (r) => <StatusBadge status={r.status} /> },
              {
                key: 't',
                header: t('checkout.total'),
                render: (r) => money(r.pricing.totalPaise),
                align: 'end',
                hideOnMobile: true,
              },
            ]}
          />
        )}
      </Async>
      <h2 style={{ marginTop: 28 }}>{t('pickup.points')}</h2>
      <Notice tone="info">{t('pickup.pointsNote')}</Notice>
      <Async q={hubs}>
        {(rows) => (
          <div
            style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))' }}
          >
            {rows.map((h) => (
              <Card key={h._id}>
                <h3>{h.name}</h3>
                <p>
                  {h.district}, {h.state}
                </p>
                <p>{t(`broker.hubKind.${h.kind}`)}</p>
              </Card>
            ))}
          </div>
        )}
      </Async>
    </>
  );
}
