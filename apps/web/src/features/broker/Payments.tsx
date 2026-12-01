import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Async } from '@/components/feedback';
import { Button, Notice, PageHeader, StatusBadge } from '@/components/ui';
import { DataTable } from '@/components/data';
import { useGet, useList } from '@/lib/hooks';
import { date, money, weight } from '@/lib/format';
import { PayModal } from './PayModal';

export default function Payments() {
  const { t } = useTranslation();
  const due = useGet<any[]>('/payments/due');
  const hist = useList<any>('/payments?limit=50');
  const [pay, setPay] = useState<any>(null);
  return (
    <>
      <PageHeader title={t('broker.nav.payments')} intro={t('broker.paymentsIntro')} speak={false} />
      <Notice tone="warn">{t('seller.simulated')}</Notice>
      <h2>{t('broker.dueTitle')}</h2>
      <Async q={due} empty={(d) => !d.length}>
        {(rows) => (
          <DataTable
            caption={t('broker.dueTitle')}
            rows={rows}
            columns={[
              { key: 'c', header: t('quote.ref'), render: (r) => r.code },
              { key: 's', header: t('broker.nav.sellers'), render: (r) => r.seller?.name },
              {
                key: 'w',
                header: t('seller.netWeight'),
                render: (r) => weight(r.verification?.netKg, 'kg'),
                align: 'end',
              },
              {
                key: 'a',
                header: t('seller.amount'),
                render: (r) => <strong>{money(r.verification?.finalPayoutPaise)}</strong>,
                align: 'end',
              },
              {
                key: 'b',
                header: '',
                render: (r) => (
                  <Button variant="gold" onClick={() => setPay(r)}>
                    {t('broker.recordPayment')}
                  </Button>
                ),
              },
            ]}
          />
        )}
      </Async>
      <h2 style={{ marginTop: 28 }}>{t('broker.paidTitle')}</h2>
      <Async q={hist} empty={(d) => !d.data.length}>
        {(d) => (
          <DataTable
            caption={t('broker.paidTitle')}
            rows={d.data}
            columns={[
              { key: 'd', header: t('seller.date'), render: (r) => date(r.paidAt ?? r.createdAt) },
              { key: 's', header: t('broker.nav.sellers'), render: (r) => r.seller?.name },
              { key: 'l', header: t('quote.ref'), render: (r) => r.listing?.code, hideOnMobile: true },
              {
                key: 'm',
                header: t('seller.methodCol'),
                render: (r) => t(`seller.method.${r.method}`),
                hideOnMobile: true,
              },
              {
                key: 'r',
                header: t('seller.reference'),
                render: (r) => <code>{r.reference}</code>,
                hideOnMobile: true,
              },
              { key: 't', header: t('seller.statusCol'), render: (r) => <StatusBadge status={r.status} /> },
              { key: 'a', header: t('seller.amount'), render: (r) => money(r.amountPaise), align: 'end' },
            ]}
          />
        )}
      </Async>
      {pay && <PayModal listing={pay} onClose={() => setPay(null)} />}
    </>
  );
}
