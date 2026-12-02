import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Boxes, Mail, ReceiptText, Repeat } from 'lucide-react';
import { Async } from '@/components/feedback';
import { LinkButton, PageHeader, StatusBadge } from '@/components/ui';
import { DataTable, Grid, StatCard } from '@/components/data';
import { useAuth } from '@/lib/auth';
import { useGet } from '@/lib/hooks';
import { orderStatusLabel } from './shared';
import { date, money, weight } from '@/lib/format';

export default function Dashboard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const orders = useGet<any[]>('/orders?limit=50');
  const quotes = useGet<any[]>('/quotations');
  return (
    <>
      <PageHeader
        title={t('consumer.greeting', { name: user?.name })}
        intro={t('consumer.intro')}
        introKey="consumer.intro"
        actions={
          <LinkButton to="/consumer/orders/new" icon={<Boxes size={18} aria-hidden />}>
            {t('nav.placeOrder')}
          </LinkButton>
        }
      />
      <Async q={orders}>
        {(rows) => {
          const open = rows.filter((o) => !['COMPLETED', 'CANCELLED', 'REJECTED'].includes(o.status));
          const done = rows.filter((o) => o.status === 'COMPLETED');
          return (
            <>
              <Grid min={210} dense>
                <StatCard
                  icon={<Boxes size={20} aria-hidden />}
                  label={t('consumer.activeOrders')}
                  value={open.length}
                />
                <StatCard
                  icon={<ReceiptText size={20} aria-hidden />}
                  label={t('consumer.completed')}
                  value={done.length}
                />
                <StatCard
                  tone="green"
                  label={t('consumer.purchased')}
                  value={weight(
                    done.reduce((s, o) => s + o.items.reduce((x: number, i: any) => x + i.quantityKg, 0), 0),
                  )}
                />
                <StatCard
                  tone="gold"
                  label={t('consumer.spend')}
                  value={money(done.reduce((s, o) => s + (o.pricing?.totalPaise ?? 0), 0))}
                />
              </Grid>
              <h2>{t('consumer.recentOrders')}</h2>
              <DataTable
                caption={t('consumer.recentOrders')}
                rows={rows.slice(0, 5)}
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
                    key: 'd',
                    header: t('seller.date'),
                    render: (r) => date(r.createdAt),
                    hideOnMobile: true,
                  },
                  {
                    key: 's',
                    header: t('seller.statusCol'),
                    render: (r) => <StatusBadge status={r.status} label={orderStatusLabel(t, r)} />,
                  },
                  {
                    key: 't',
                    header: t('checkout.total'),
                    render: (r) => (r.pricing ? money(r.pricing.totalPaise) : t('bulk.pricePending')),
                    align: 'end',
                  },
                ]}
              />
            </>
          );
        }}
      </Async>
      <h2 style={{ marginTop: 28 }}>
        <Mail size={20} aria-hidden /> {t('quote.title')}
      </h2>
      <Async q={quotes}>
        {(rows) => (
          <p>
            {t('consumer.quotesOpen', {
              count: rows.filter((q) => ['REQUESTED', 'QUOTED'].includes(q.status)).length,
            })}{' '}
            <Link to="/consumer/quotations">{t('consumer.viewAll')}</Link> ·{' '}
            <Link to="/consumer/requirements">
              <Repeat size={14} aria-hidden /> {t('nav.requirements')}
            </Link>
          </p>
        )}
      </Async>
    </>
  );
}
