import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Async } from '@/components/feedback';
import { Button, Card, LinkButton, Modal, Notice, PageHeader, StatusBadge, Timeline } from '@/components/ui';
import { DL } from '@/components/data';
import { Explain } from '@/components/explain';
import { SpeakButton } from '@/voice/components';
import { useAct, useGet } from '@/lib/hooks';
import { api } from '@/lib/api';
import { date, dateTime, kgRange, money, moneyRange } from '@/lib/format';
import { TextField } from '@/components/forms';
import { useMaterialName } from './shared';
import { VerifiedCard } from './VerifiedCard';
import s from './seller.module.scss';

export default function ListingDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const q = useGet<any>(`/listings/${id}`);
  const name = useMaterialName();
  const [cancel, setCancel] = useState(false);
  const [pickup, setPickup] = useState(false);
  const [when, setWhen] = useState(new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10));
  const doCancel = useAct(() => api.post(`/listings/${id}/cancel`), {
    success: 'seller.cancelled',
    onSuccess: () => setCancel(false),
  });
  const doPickup = useAct(
    () => api.post(`/listings/${id}/request-pickup`, { date: new Date(when).toISOString() }),
    { success: 'seller.pickupRequested', onSuccess: () => setPickup(false) },
  );
  return (
    <Async q={q}>
      {(l) => {
        const hasPickup = l.pickup && !['CANCELLED', 'REJECTED'].includes(l.pickup.status);
        const canCancel = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PICKUP_SCHEDULED'].includes(
          l.status,
        );
        const canPickup = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED'].includes(l.status) && !hasPickup;
        const sentence = t('seller.listingSummary', {
          material: name(l.category),
          qty: kgRange(l.estimatedKg?.min, l.estimatedKg?.max),
          status: t(`status.${l.status}`),
        });
        return (
          <>
            <PageHeader
              title={`${name(l.category)} · ${l.code}`}
              intro={sentence}
              actions={<StatusBadge status={l.status} />}
              speak={false}
            />
            <div className={s.actionsRow}>
              <SpeakButton text={sentence} />
            </div>
            {l.status === 'REJECTED' && (
              <Notice tone="bad">
                <strong>{t('seller.rejected')}</strong> {l.rejectionReason}
              </Notice>
            )}
            <Card>
              <DL
                items={[
                  [t('wizard.qty'), kgRange(l.estimatedKg?.min, l.estimatedKg?.max)],
                  [
                    t('seller.estEarnings'),
                    l.estimatedValuePaise?.min
                      ? moneyRange(l.estimatedValuePaise.min, l.estimatedValuePaise.max)
                      : '-',
                  ],
                  [
                    t('seller.agreedRate'),
                    l.lockedRatePaisePerKg != null
                      ? `${money(l.lockedRatePaisePerKg, { maximumFractionDigits: 2 })} ${t('units.perKg')}`
                      : t('seller.rateNotLocked'),
                  ],
                  [
                    t('wizard.district'),
                    `${l.address?.village ? l.address.village + ', ' : ''}${l.district}`,
                  ],
                  [t('wizard.pickupDate'), date(l.preferredPickupDate)],
                  [t('seller.created'), dateTime(l.createdAt)],
                ]}
              />
              {l.lockedRatePaisePerKg == null && <p className={s.hint}>{t('seller.rateHint')}</p>}
            </Card>
            {l.verification?.netKg != null && <VerifiedCard l={l} />}
            {l.payment && (
              <Notice tone="good">
                {t('seller.paidOn', {
                  amount: money(l.payment.amountPaise),
                  date: date(l.payment.paidAt),
                  method: t(`seller.method.${l.payment.method}`),
                })}{' '}
                <Link to="/seller/payments">{t('seller.seePayments')}</Link>
              </Notice>
            )}
            <h2>{t('seller.statusHistory')}</h2>
            <Card>
              <Timeline
                items={(l.history ?? []).map((h: any, i: number, a: any[]) => ({
                  key: `${h.status}${i}`,
                  label: t(`status.${h.status}`),
                  state: i === a.length - 1 ? 'current' : 'done',
                  meta: dateTime(h.at),
                }))}
              />
            </Card>
            <div className={s.actions}>
              {l.pickup && (
                <LinkButton to={`/seller/pickups/${l.pickup._id}`} size="lg">
                  {t('seller.trackPickup')}
                </LinkButton>
              )}
              {l.status === 'DRAFT' && (
                <LinkButton to={`/seller/listings/new?draft=${l._id}`} size="lg">
                  {t('seller.continueDraft')}
                </LinkButton>
              )}
              {canPickup && (
                <Explain id="requestPickup">
                  <Button size="lg" variant="gold" onClick={() => setPickup(true)}>
                    {t('seller.requestPickup')}
                  </Button>
                </Explain>
              )}
              {canCancel && (
                <Button variant="danger" onClick={() => setCancel(true)}>
                  {t('seller.cancelListing')}
                </Button>
              )}
            </div>
            <Modal
              open={cancel}
              onClose={() => setCancel(false)}
              title={t('seller.cancelListing')}
              footer={
                <>
                  <Button variant="secondary" onClick={() => setCancel(false)}>
                    {t('common.no')}
                  </Button>
                  <Button variant="danger" loading={doCancel.isPending} onClick={() => doCancel.mutate()}>
                    {t('seller.cancelYes')}
                  </Button>
                </>
              }
            >
              <p>{t('explain.cancelListing.what')}</p>
              <p>
                <strong>{t('explain.cancelListing.reversible')}</strong>
              </p>
            </Modal>
            <Modal
              open={pickup}
              onClose={() => setPickup(false)}
              title={t('seller.requestPickup')}
              footer={
                <>
                  <Button variant="secondary" onClick={() => setPickup(false)}>
                    {t('common.cancel')}
                  </Button>
                  <Button loading={doPickup.isPending} onClick={() => doPickup.mutate()}>
                    {t('seller.requestPickup')}
                  </Button>
                </>
              }
            >
              <TextField
                label={t('wizard.pickupDate')}
                type="date"
                value={when}
                min={new Date(Date.now() + 86400_000).toISOString().slice(0, 10)}
                onChange={(e) => setWhen(e.target.value)}
              />
              <p className={s.hint}>{t('explain.requestPickup.next')}</p>
            </Modal>
          </>
        );
      }}
    </Async>
  );
}
