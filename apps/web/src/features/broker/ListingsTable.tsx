import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BIOMASS_SLUGS, LISTING_STATUSES } from '@biosnap/shared';
import { Async } from '@/components/feedback';
import { Button, Modal, Notice, StatusBadge } from '@/components/ui';
import { DataTable, DL, Pager } from '@/components/data';
import { SelectField, TextAreaField } from '@/components/forms';
import { useAct, useGet } from '@/lib/hooks';
import { api } from '@/lib/api';
import { date, kgRange, money, moneyRange, weight } from '@/lib/format';
import { ConfirmAction } from './shared';
import s from './broker.module.scss';

const DISTRICTS = ['Banswara', 'Udaipur', 'Jodhpur', 'Kota', 'Jaipur', 'Chittorgarh', 'Bhilwara', 'Ajmer'];

/** Listings table for brokers. `queue` mode = the procurement approval queue (submitted / under review only). */
export function ListingsTable({ queue = false }: { queue?: boolean }) {
  const { t } = useTranslation();
  const [sp, setSp] = useSearchParams();
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<any>(null);
  const [reject, setReject] = useState<any>(null);
  const [reason, setReason] = useState('');
  const status = queue ? 'SUBMITTED,UNDER_REVIEW' : (sp.get('status') ?? '');
  const district = sp.get('district') ?? '';
  const category = sp.get('category') ?? '';
  const url = `/listings?limit=15&page=${page}${status ? `&status=${status}` : ''}${district ? `&district=${district}` : ''}${category ? `&category=${category}` : ''}`;
  const res = useListings(url);
  const act = useAct(
    (v: { id: string; verb: string; body?: any }) => api.post(`/listings/${v.id}/${v.verb}`, v.body),
    { success: 'common.saved' },
  );
  const setF = (k: string, v: string) => {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v);
    else n.delete(k);
    setSp(n, { replace: true });
    setPage(1);
  };
  return (
    <>
      {!queue && (
        <div className={s.toolbar}>
          <SelectField
            label={t('seller.statusCol')}
            value={status}
            onChange={(e) => setF('status', e.target.value)}
          >
            <option value="">{t('market.all')}</option>
            {LISTING_STATUSES.map((x) => (
              <option key={x} value={x}>
                {t(`status.${x}`)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label={t('wizard.district')}
            value={district}
            onChange={(e) => setF('district', e.target.value)}
          >
            <option value="">{t('market.all')}</option>
            {DISTRICTS.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </SelectField>
          <SelectField
            label={t('wizard.material')}
            value={category}
            onChange={(e) => setF('category', e.target.value)}
          >
            <option value="">{t('market.all')}</option>
            {BIOMASS_SLUGS.map((x) => (
              <option key={x} value={x}>
                {t(`biomass.${x}`)}
              </option>
            ))}
          </SelectField>
        </div>
      )}
      <Async q={res} empty={(d) => !d.data.length}>
        {(d) => (
          <>
            <DataTable
              caption={t('broker.nav.listings')}
              rows={d.data}
              onRowClick={setSel}
              columns={[
                { key: 'c', header: t('quote.ref'), render: (r) => r.code },
                { key: 's', header: t('broker.nav.sellers'), render: (r) => r.seller?.name },
                { key: 'm', header: t('wizard.material'), render: (r) => t(`biomass.${r.category}`) },
                {
                  key: 'q',
                  header: t('cart.qty'),
                  render: (r) =>
                    r.verification?.netKg != null ? (
                      <strong>{weight(r.verification.netKg, 'kg')}</strong>
                    ) : (
                      kgRange(r.estimatedKg?.min, r.estimatedKg?.max)
                    ),
                  align: 'end',
                },
                {
                  key: 'v',
                  header: t('seller.estEarnings'),
                  render: (r) =>
                    r.verification?.finalPayoutPaise != null
                      ? money(r.verification.finalPayoutPaise)
                      : moneyRange(r.estimatedValuePaise?.min, r.estimatedValuePaise?.max),
                  align: 'end',
                  hideOnMobile: true,
                },
                { key: 'd', header: t('wizard.district'), render: (r) => r.district, hideOnMobile: true },
                { key: 't', header: t('seller.statusCol'), render: (r) => <StatusBadge status={r.status} /> },
                {
                  key: 'a',
                  header: '',
                  render: (r) => (
                    <div className={s.rowActions} onClick={(e) => e.stopPropagation()}>
                      {['SUBMITTED'].includes(r.status) && (
                        <Button variant="secondary" onClick={() => act.mutate({ id: r._id, verb: 'review' })}>
                          {t('broker.review')}
                        </Button>
                      )}
                      {['SUBMITTED', 'UNDER_REVIEW'].includes(r.status) && (
                        <Button onClick={() => act.mutate({ id: r._id, verb: 'approve' })}>
                          {t('broker.approve')}
                        </Button>
                      )}
                      {['SUBMITTED', 'UNDER_REVIEW'].includes(r.status) && (
                        <Button variant="danger" onClick={() => setReject(r)}>
                          {t('broker.reject')}
                        </Button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
            <Pager page={page} total={d.meta?.total ?? 0} limit={15} onPage={setPage} />
          </>
        )}
      </Async>
      <ListingModal l={sel} onClose={() => setSel(null)} />
      <ConfirmAction
        open={!!reject}
        onClose={() => {
          setReject(null);
          setReason('');
        }}
        title={t('broker.reject')}
        confirmLabel={t('broker.reject')}
        danger
        run={() => api.post(`/listings/${reject._id}/reject`, { reason })}
        body={
          <>
            <p>{t('broker.rejectWhy')}</p>
            <TextAreaField
              label={t('broker.reason')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </>
        }
      />
    </>
  );
}

import { useQuery } from '@tanstack/react-query';
function useListings(url: string) {
  return useQuery({ queryKey: [url, 'list'], queryFn: () => api.list<any>(url) });
}

function ListingModal({ l, onClose }: { l: any; onClose: () => void }) {
  const { t } = useTranslation();
  const full = useGet<any>(l ? `/listings/${l._id}` : null);
  const d = full.data;
  return (
    <Modal open={!!l} onClose={onClose} title={l ? `${l.code} · ${t(`biomass.${l.category}`)}` : ''}>
      {d && (
        <>
          <StatusBadge status={d.status} />
          <DL
            items={[
              [t('broker.nav.sellers'), l.seller?.name],
              [t('wizard.district'), d.district],
              [t('wizard.qty'), kgRange(d.estimatedKg?.min, d.estimatedKg?.max)],
              [t('seller.estEarnings'), moneyRange(d.estimatedValuePaise?.min, d.estimatedValuePaise?.max)],
              [
                t('seller.agreedRate'),
                d.lockedRatePaisePerKg != null
                  ? money(d.lockedRatePaisePerKg, { maximumFractionDigits: 2 }) + '/kg'
                  : t('seller.rateNotLocked'),
              ],
              [t('wizard.pickupDate'), date(d.preferredPickupDate)],
            ]}
          />
          {d.verification?.netKg != null && (
            <>
              <h3>{t('seller.verifiedTitle')}</h3>
              <DL
                items={[
                  [t('seller.netWeight'), weight(d.verification.netKg, 'kg')],
                  [t('seller.grade'), d.verification.grade],
                  [t('seller.netPayment'), money(d.verification.finalPayoutPaise)],
                  [
                    t('broker.estVsActual'),
                    d.estimationDelta
                      ? `${d.estimationDelta.differencePct}% (${d.estimationDelta.differenceKg} kg)`
                      : '-',
                  ],
                ]}
              />
            </>
          )}
          {d.rejectionReason && <Notice tone="bad">{d.rejectionReason}</Notice>}
        </>
      )}
    </Modal>
  );
}
