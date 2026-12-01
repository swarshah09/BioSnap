import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { Async } from '@/components/feedback';
import { Notice, PageHeader, StatusBadge } from '@/components/ui';
import { DataTable } from '@/components/data';
import { useGet } from '@/lib/hooks';
import { date, money } from '@/lib/format';

export default function Invoices() {
  const { t } = useTranslation();
  const q = useGet<any[]>('/orders?limit=100');
  return (
    <>
      <PageHeader title={t('invoices.title')} intro={t('invoices.intro')} />
      <Notice tone="warn">{t('orders.invoiceDemo')}</Notice>
      <Async q={q} empty={(d) => !d.filter((o) => o.invoiceNo).length}>
        {(rows) => (
          <DataTable
            caption={t('invoices.title')}
            rows={rows.filter((o) => o.invoiceNo)}
            columns={[
              { key: 'i', header: t('invoices.number'), render: (r) => r.invoiceNo },
              { key: 'o', header: t('orders.order'), render: (r) => r.code, hideOnMobile: true },
              { key: 'd', header: t('seller.date'), render: (r) => date(r.createdAt) },
              { key: 's', header: t('seller.statusCol'), render: (r) => <StatusBadge status={r.status} /> },
              {
                key: 't',
                header: t('checkout.total'),
                render: (r) => <strong>{money(r.pricing.totalPaise)}</strong>,
                align: 'end',
              },
              {
                key: 'x',
                header: '',
                render: (r) => (
                  <a
                    href={`/api/v1/orders/${r._id}/invoice`}
                    download
                    aria-label={`${t('invoices.download')} ${r.invoiceNo}`}
                  >
                    <Download size={18} aria-hidden /> {t('invoices.download')}
                  </a>
                ),
              },
            ]}
          />
        )}
      </Async>
    </>
  );
}
