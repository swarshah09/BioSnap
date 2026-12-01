import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Async } from '@/components/feedback';
import { LinkButton, PageHeader, StatusBadge } from '@/components/ui';
import { DataTable } from '@/components/data';
import { useGet } from '@/lib/hooks';
import { date, money } from '@/lib/format';

export default function Orders() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const q = useGet<any[]>('/orders?limit=50');
  return (
    <>
      <PageHeader
        title={t('orders.title')}
        intro={t('orders.intro')}
        actions={<LinkButton to="/consumer/marketplace">{t('nav.marketplace')}</LinkButton>}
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
                key: 'f',
                header: t('checkout.fulfilment'),
                render: (r) => t(`checkout.mode.${r.fulfilment}`),
                hideOnMobile: true,
              },
              { key: 'd', header: t('seller.date'), render: (r) => date(r.createdAt) },
              { key: 's', header: t('seller.statusCol'), render: (r) => <StatusBadge status={r.status} /> },
              {
                key: 't',
                header: t('checkout.total'),
                render: (r) => <strong>{money(r.pricing.totalPaise)}</strong>,
                align: 'end',
              },
            ]}
          />
        )}
      </Async>
    </>
  );
}
