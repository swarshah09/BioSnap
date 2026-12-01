import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PICKUP_STATUSES } from '@biosnap/shared';
import { Async } from '@/components/feedback';
import { PageHeader, StatusBadge } from '@/components/ui';
import { DataTable, Pager } from '@/components/data';
import { SelectField } from '@/components/forms';
import { useList } from '@/lib/hooks';
import { date, kgRange, money } from '@/lib/format';
import { PickupActions } from './PickupActions';
import s from './broker.module.scss';

export default function Pickups() {
  const { t } = useTranslation();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const q = useList<any>(`/pickups?limit=15&page=${page}${status ? `&status=${status}` : ''}`);
  return (
    <>
      <PageHeader title={t('broker.nav.pickups')} intro={t('broker.pickupsIntro')} speak={false} />
      <div className={s.toolbar}>
        <SelectField
          label={t('seller.statusCol')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">{t('market.all')}</option>
          {PICKUP_STATUSES.map((x) => (
            <option key={x} value={x}>
              {t(`pickupFlow.${x}`)}
            </option>
          ))}
        </SelectField>
      </div>
      <Async q={q} empty={(d) => !d.data.length}>
        {(d) => (
          <>
            <DataTable
              caption={t('broker.nav.pickups')}
              rows={d.data}
              columns={[
                {
                  key: 'c',
                  header: t('quote.ref'),
                  render: (r) => (
                    <>
                      <strong>{r.listing?.code}</strong>
                      <br />
                      <small>{r.seller?.name}</small>
                    </>
                  ),
                },
                {
                  key: 'm',
                  header: t('wizard.material'),
                  render: (r) => (
                    <>
                      {t(`biomass.${r.listing?.category}`)}
                      <br />
                      <small>{r.district}</small>
                    </>
                  ),
                },
                {
                  key: 'e',
                  header: t('broker.aiEstimate'),
                  render: (r) =>
                    r.listing?.verification?.netKg != null ? (
                      <strong>{r.listing.verification.netKg} kg</strong>
                    ) : (
                      kgRange(r.listing?.estimatedKg?.min, r.listing?.estimatedKg?.max)
                    ),
                  align: 'end',
                },
                {
                  key: 'v',
                  header: t('seller.vehicle'),
                  render: (r) => (
                    <>
                      {r.vehicle?.regNo ?? '-'}
                      <br />
                      <small>
                        {date(r.scheduledDate ?? r.requestedDate)}
                        {r.transportCostPaise ? ` · ${money(r.transportCostPaise)}` : ''}
                      </small>
                    </>
                  ),
                  hideOnMobile: true,
                },
                {
                  key: 't',
                  header: t('seller.statusCol'),
                  render: (r) => (
                    <StatusBadge
                      status={r.status}
                      label={t(`pickupFlow.${r.status}`, { defaultValue: r.status })}
                    />
                  ),
                },
                { key: 'a', header: '', render: (r) => <PickupActions p={r} /> },
              ]}
            />
            <Pager page={page} total={d.meta?.total ?? 0} limit={15} onPage={setPage} />
          </>
        )}
      </Async>
    </>
  );
}
