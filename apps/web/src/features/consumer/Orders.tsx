import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Async } from '@/components/feedback';
import { LinkButton, PageHeader, StatusBadge } from '@/components/ui';
import { DataTable } from '@/components/data';
import { useGet } from '@/lib/hooks';
import { date, money, weight } from '@/lib/format';
import { useFeature } from '@/lib/features';
import { orderStatusLabel } from './shared';

export default function Orders() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const q = useGet<any[]>('/orders?limit=50');
  const marketplace = useFeature('listingMarketplace');
  return (
    <>
      <PageHeader
        title={t('orders.title')}
        intro={t('bulk.list.intro')}
        actions={
          <LinkButton to={marketplace ? '/consumer/marketplace' : '/consumer/orders/new'}>
            {t(marketplace ? 'nav.marketplace' : 'nav.placeOrder')}
          </LinkButton>
        }
      />
      <Async q={q} empty={(d) => !d.length}>
        {(rows) => (
          <DataTable
            caption={t('orders.title')}
            rows={rows}
            onRowClick={(r) => nav(`/consumer/orders/${r._id}`)}
            columns={[
              {
                key: 'c',
                header: t('orders.order'),
                render: (r) => <Link to={`/consumer/orders/${r._id}`}>{r.code}</Link>,
              },
              {
                key: 'i',
                header: t('cart.product'),
                render: (r) => r.items.map((i: any) => i.name).join(', '),
                hideOnMobile: true,
              },
              {
                key: 'k',
                header: t('cart.qty'),
                render: (r) => weight(r.items.reduce((x: number, i: any) => x + i.quantityKg, 0)),
                hideOnMobile: true,
              },
              {
                key: 'f',
                header: t('checkout.fulfilment'),
                render: (r) => t(`checkout.mode.${r.fulfilment}`),
                hideOnMobile: true,
              },
              { key: 'd', header: t('seller.date'), render: (r) => date(r.createdAt) },
              {
                key: 's',
                header: t('seller.statusCol'),
                render: (r) => <StatusBadge status={r.status} label={orderStatusLabel(t, r)} />,
              },
              {
                key: 't',
                header: t('checkout.total'),
                render: (r) =>
                  r.pricing ? <strong>{money(r.pricing.totalPaise)}</strong> : t('bulk.pricePending'),
                align: 'end',
              },
            ]}
          />
        )}
      </Async>
    </>
  );
}
