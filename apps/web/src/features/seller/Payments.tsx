import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Async } from '@/components/feedback';
import { Notice, PageHeader, StatusBadge } from '@/components/ui';
import { DataTable } from '@/components/data';
import { useGet } from '@/lib/hooks';
import { date, money } from '@/lib/format';
import { useMaterialName } from './shared';

export default function Payments() {
  const { t } = useTranslation();
  const q = useGet<any[]>('/payments?limit=50');
  const me = useGet<any>('/users/me');
  const name = useMaterialName();
  return (
    <>
      <PageHeader
        title={t('seller.payments')}
        intro={t('seller.paymentsIntro')}
        introKey="seller.paymentsIntro"
      />
      <Notice tone="warn">{t('seller.simulated')}</Notice>
      {me.data?.profile && (
        <p>
          {t('seller.preferredMethod')}:{' '}
          <strong>{t(`seller.method.${me.data.profile.preferredPayment}`)}</strong> ·{' '}
          <Link to="/seller/profile">{t('common.edit')}</Link>
        </p>
      )}
      <Async q={q} empty={(d) => !d.length}>
        {(rows) => (
          <DataTable
            caption={t('seller.payments')}
            rows={rows}
            columns={[
              { key: 'd', header: t('seller.date'), render: (r) => date(r.paidAt ?? r.createdAt) },
              {
                key: 'l',
                header: t('wizard.material'),
                render: (r) => (
                  <Link to={`/seller/listings/${r.listing?._id}`}>
                    {name(r.listing?.category)} · {r.listing?.code}
                  </Link>
                ),
              },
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
              { key: 's', header: t('seller.statusCol'), render: (r) => <StatusBadge status={r.status} /> },
              {
                key: 'a',
                header: t('seller.amount'),
                render: (r) => <strong>{money(r.amountPaise)}</strong>,
                align: 'end',
              },
            ]}
          />
        )}
      </Async>
    </>
  );
}
