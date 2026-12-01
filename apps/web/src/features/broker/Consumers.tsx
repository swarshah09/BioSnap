import { useTranslation } from 'react-i18next';
import { Async } from '@/components/feedback';
import { Button, PageHeader, StatusBadge } from '@/components/ui';
import { DataTable } from '@/components/data';
import { useAct, useGet } from '@/lib/hooks';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import s from './broker.module.scss';

export default function Consumers() {
  const { t } = useTranslation();
  const q = useGet<any[]>('/users/consumers');
  const upd = useAct((v: { id: string; body: any }) => api.patch(`/users/accounts/${v.id}`, v.body), {
    success: 'common.saved',
  });
  return (
    <>
      <PageHeader title={t('broker.nav.consumers')} intro={t('broker.consumersIntro')} speak={false} />
      <Async q={q} empty={(d) => !d.length}>
        {(rows) => (
          <DataTable
            caption={t('broker.nav.consumers')}
            rows={rows.map((r) => ({ ...r, _id: r.id }))}
            columns={[
              { key: 'c', header: t('auth.company'), render: (r) => r.profile?.companyName ?? r.name },
              {
                key: 'i',
                header: t('broker.industry'),
                render: (r) => r.profile?.industry ?? '-',
                hideOnMobile: true,
              },
              {
                key: 'd',
                header: t('wizard.district'),
                render: (r) => r.profile?.district ?? '-',
                hideOnMobile: true,
              },
              { key: 's', header: t('seller.statusCol'), render: (r) => <StatusBadge status={r.status} /> },
              { key: 'o', header: t('broker.ordersCount'), render: (r) => r.stats.orders, align: 'end' },
              {
                key: 'v',
                header: t('broker.completedValue'),
                render: (r) => money(r.stats.valuePaise),
                align: 'end',
              },
              {
                key: 'a',
                header: '',
                render: (r) => (
                  <div className={s.rowActions}>
                    <Button
                      variant={r.status === 'ACTIVE' ? 'danger' : 'secondary'}
                      onClick={() =>
                        upd.mutate({
                          id: r.id,
                          body: { status: r.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' },
                        })
                      }
                    >
                      {r.status === 'ACTIVE' ? t('broker.suspend') : t('broker.activate')}
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </Async>
    </>
  );
}
