import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CalendarClock, Phone, Truck } from 'lucide-react';
import { PICKUP_SELLER_CANCELLABLE } from '@biosnap/shared';
import { Async } from '@/components/feedback';
import { Button, Card, Modal, Notice, PageHeader, StatusBadge, Timeline } from '@/components/ui';
import { DL } from '@/components/data';
import { Explain } from '@/components/explain';
import { TextField } from '@/components/forms';
import { SpeakButton } from '@/voice/components';
import { useAct, useGet } from '@/lib/hooks';
import { api } from '@/lib/api';
import { date, dateTime, kgRange } from '@/lib/format';
import { useMaterialName } from './shared';
import { VerifiedCard } from './VerifiedCard';
import s from './seller.module.scss';

const FLOW = [
  'REQUESTED',
  'UNDER_REVIEW',
  'CONFIRMED',
  'VEHICLE_ASSIGNED',
  'ON_THE_WAY',
  'COLLECTED',
  'WEIGHT_VERIFIED',
  'COMPLETED',
] as const;

export default function PickupDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const q = useGet<any>(`/pickups/${id}`);
  const name = useMaterialName();
  const [resched, setResched] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [when, setWhen] = useState(new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10));
  const re = useAct(() => api.post(`/pickups/${id}/reschedule`, { date: new Date(when).toISOString() }), {
    success: 'seller.rescheduled',
    onSuccess: () => setResched(false),
  });
  const ca = useAct(() => api.post(`/pickups/${id}/cancel`), {
    success: 'seller.pickupCancelled',
    onSuccess: () => setCancel(false),
  });
  return (
    <Async q={q}>
      {(p) => {
        const closed = ['CANCELLED', 'REJECTED'].includes(p.status);
        const idx = closed ? -1 : FLOW.indexOf(p.status);
        const hist = (st: string) => p.history?.find((h: any) => h.status === st)?.at;
        const items = FLOW.map((st, i) => ({
          key: st,
          label: t(`pickupFlow.${st}`),
          state: (idx === FLOW.length - 1 || i < idx ? 'done' : i === idx ? 'current' : 'todo') as
            'done' | 'current' | 'todo',
          meta: hist(st) ? dateTime(hist(st)) : undefined,
        }));
        const canChange = PICKUP_SELLER_CANCELLABLE.includes(p.status);
        const say = t('seller.pickupSpeech', {
          status: t(`pickupFlow.${p.status}`, { defaultValue: t(`status.${p.status}`) }),
          date: date(p.scheduledDate ?? p.requestedDate),
        });
        return (
          <>
            <PageHeader
              title={`${name(p.listing?.category)} · ${p.listing?.code}`}
              speak={false}
              actions={<StatusBadge status={p.status} />}
            />
            <div className={s.actionsRow}>
              <SpeakButton text={say} /> <span>{say}</span>
            </div>
            {closed && <Notice tone="bad">{t(`seller.pickupClosed.${p.status}`)}</Notice>}
            <Card>
              <h2>{t('seller.pickupProgress')}</h2>
              <Timeline items={items} />
            </Card>
            <Card>
              <DL
                items={[
                  [t('wizard.qty'), kgRange(p.listing?.estimatedKg?.min, p.listing?.estimatedKg?.max)],
                  [t('seller.scheduled'), date(p.scheduledDate ?? p.requestedDate)],
                  [t('wizard.district'), p.address?.district ?? '-'],
                ]}
              />
            </Card>
            {p.vehicle && (
              <Card>
                <h2>
                  <Truck size={20} aria-hidden /> {t('seller.vehicleInfo')}
                </h2>
                <DL
                  items={[
                    [t('seller.vehicle'), `${p.vehicle.type} · ${p.vehicle.regNo}`],
                    [t('seller.driver'), p.collector?.name ?? p.vehicle.driver?.name],
                    [
                      t('seller.phone'),
                      <span key="p">
                        <Phone size={14} aria-hidden /> {p.collector?.phone ?? p.vehicle.driver?.phone}
                      </span>,
                    ],
                  ]}
                />
                <p className={s.hint}>{t('seller.demoDriver')}</p>
              </Card>
            )}
            {p.listing?.verification?.netKg != null && (
              <VerifiedCard l={{ ...p.listing, estimationDelta: p.estimationDelta }} />
            )}
            <div className={s.actions}>
              {canChange && (
                <Explain id="reschedule">
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={() => setResched(true)}
                    icon={<CalendarClock size={20} aria-hidden />}
                  >
                    {t('seller.reschedule')}
                  </Button>
                </Explain>
              )}
              {canChange && (
                <Button variant="danger" onClick={() => setCancel(true)}>
                  {t('seller.cancelPickup')}
                </Button>
              )}
              {!canChange && !closed && p.status !== 'COMPLETED' && (
                <Notice tone="info">{t('seller.pickupLocked')}</Notice>
              )}
              <Link to={`/seller/listings/${p.listing?._id}`}>{t('seller.viewListing')}</Link>
            </div>
            <Modal
              open={resched}
              onClose={() => setResched(false)}
              title={t('seller.reschedule')}
              footer={
                <>
                  <Button variant="secondary" onClick={() => setResched(false)}>
                    {t('common.cancel')}
                  </Button>
                  <Button loading={re.isPending} onClick={() => re.mutate()}>
                    {t('common.save')}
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
              <p className={s.hint}>{t('explain.reschedule.next')}</p>
            </Modal>
            <Modal
              open={cancel}
              onClose={() => setCancel(false)}
              title={t('seller.cancelPickup')}
              footer={
                <>
                  <Button variant="secondary" onClick={() => setCancel(false)}>
                    {t('common.no')}
                  </Button>
                  <Button variant="danger" loading={ca.isPending} onClick={() => ca.mutate()}>
                    {t('seller.cancelYes')}
                  </Button>
                </>
              }
            >
              <p>{t('explain.cancelPickup.what')}</p>
            </Modal>
          </>
        );
      }}
    </Async>
  );
}
