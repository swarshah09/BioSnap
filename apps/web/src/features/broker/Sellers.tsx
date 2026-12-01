import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Async } from '@/components/feedback';
import { Button, Modal, PageHeader, StatusBadge } from '@/components/ui';
import { DataTable, DL, Pager } from '@/components/data';
import { TextField } from '@/components/forms';
import { useAct, useGet } from '@/lib/hooks';
import { api } from '@/lib/api';
import { date, money } from '@/lib/format';
import s from './broker.module.scss';

export default function Sellers() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => {
    const h = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(h);
  }, [search]);
  const q = useQuery({
    queryKey: ['sellers', debounced, page],
    queryFn: () =>
      api.list<any>(`/users/sellers?limit=15&page=${page}&search=${encodeURIComponent(debounced)}`),
  });
  const upd = useAct((v: { id: string; body: any }) => api.patch(`/users/accounts/${v.id}`, v.body), {
    success: 'common.saved',
  });
  const detail = useGet<any>(sel ? `/users/sellers/${sel}` : null);
  return (
    <>
      <PageHeader title={t('broker.nav.sellers')} intro={t('broker.sellersIntro')} speak={false} />
      <div className={s.toolbar}>
        <TextField
          label={t('market.search')}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <Async q={q} empty={(d) => !d.data.length}>
        {(d) => (
          <>
            <DataTable
              caption={t('broker.nav.sellers')}
              rows={d.data}
              onRowClick={(r) => setSel(r.id)}
              columns={[
                { key: 'n', header: t('auth.name'), render: (r) => r.name },
                {
                  key: 'd',
                  header: t('wizard.district'),
                  render: (r) => r.profile?.district ?? '-',
                  hideOnMobile: true,
                },
                {
                  key: 'v',
                  header: t('broker.verification'),
                  render: (r) => <StatusBadge status={r.profile?.verification ?? 'PENDING'} />,
                },
                { key: 's', header: t('seller.statusCol'), render: (r) => <StatusBadge status={r.status} /> },
                {
                  key: 'l',
                  header: t('broker.listingsCount'),
                  render: (r) => r.stats.listings,
                  align: 'end',
                  hideOnMobile: true,
                },
                {
                  key: 'e',
                  header: t('seller.totalEarned'),
                  render: (r) => money(r.stats.earnedPaise),
                  align: 'end',
                },
                {
                  key: 'a',
                  header: '',
                  render: (r) => (
                    <div className={s.rowActions} onClick={(e) => e.stopPropagation()}>
                      {r.profile?.verification !== 'VERIFIED' && (
                        <Button
                          variant="secondary"
                          onClick={() => upd.mutate({ id: r.id, body: { verification: 'VERIFIED' } })}
                        >
                          {t('broker.verify')}
                        </Button>
                      )}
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
            <Pager page={page} total={d.meta?.total ?? 0} limit={15} onPage={setPage} />
          </>
        )}
      </Async>
      <Modal open={!!sel} onClose={() => setSel(null)} title={detail.data?.user?.name ?? ''}>
        {detail.data && (
          <>
            <DL
              items={[
                [t('auth.email'), detail.data.user.email],
                [t('auth.phone'), detail.data.user.phone ?? '-'],
                [t('seller.language'), detail.data.user.language],
                [t('wizard.district'), detail.data.profile?.district ?? '-'],
                [t('seller.preferredMethod'), detail.data.profile?.preferredPayment],
              ]}
            />
            <h3>{t('broker.nav.listings')}</h3>
            <ul>
              {detail.data.listings.map((l: any) => (
                <li key={l._id}>
                  {l.code} · {t(`biomass.${l.category}`)} · <StatusBadge status={l.status} />
                </li>
              ))}
            </ul>
            <h3>{t('seller.payments')}</h3>
            <ul>
              {detail.data.payments.map((p: any) => (
                <li key={p._id}>
                  {date(p.paidAt ?? p.createdAt)} · {money(p.amountPaise)} · {p.method}
                </li>
              ))}
            </ul>
          </>
        )}
      </Modal>
    </>
  );
}
