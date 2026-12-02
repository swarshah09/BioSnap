import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { BULK_BUYER_CANCELLABLE, BULK_ORDER_STAGES } from '@biosnap/shared';
import { Button, Card, Modal, Notice, PageHeader, StatusBadge, Timeline } from '@/components/ui';
import { DL } from '@/components/data';
import { TextAreaField } from '@/components/forms';
import { SpeakButton } from '@/voice/components';
import { useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { date, dateTime, money, weight } from '@/lib/format';
import { orderStatusLabel, useMat } from './shared';
import s from './consumer.module.scss';

/**
 * Buyer's view of a demand-driven bulk order: request summary, lifecycle tracker and the quotation to review.
 * The server sends only what a buyer may see (no listings, suppliers, stock lots or costs).
 */
export default function BulkOrderView({ o }: { o: any }) {
  const { t } = useTranslation();
  const mat = useMat();
  const [dlg, setDlg] = useState<'revise' | 'cancel' | null>(null);
  const [note, setNote] = useState('');
  const respond = useAct(
    (v: { action: string; note?: string }) => api.post(`/bulk-orders/${o._id}/respond`, v),
    {
      success: 'bulk.updated',
      onSuccess: () => setDlg(null),
    },
  );
  const cancel = useAct(() => api.post(`/bulk-orders/${o._id}/cancel`, {}), {
    success: 'orders.cancelled',
    onSuccess: () => setDlg(null),
  });
  const item = o.items[0];
  const closed = ['CANCELLED', 'REJECTED'].includes(o.status);
  const when = (st: string) => o.history?.find((h: any) => h.status === st)?.at;
  // SOURCING is shown only if the order went through it.
  const stages = BULK_ORDER_STAGES.filter(
    (st) => st !== 'SOURCING' || o.status === 'SOURCING' || when('SOURCING'),
  );
  const idx = stages.indexOf(o.status);
  const timeline = stages.map((st, i) => ({
    key: st,
    label: orderStatusLabel(t, { ...o, status: st }),
    state: (o.status === 'COMPLETED' || (idx >= 0 && i < idx) ? 'done' : i === idx ? 'current' : 'todo') as
      'done' | 'current' | 'todo',
    meta: when(st) ? dateTime(when(st)) : undefined,
  }));
  const msgKey = o.status === 'READY' ? `READY_${o.fulfilment}` : o.status;
  const message = t(`bulk.msg.${msgKey}`, {
    point: o.pickupPoint ?? '',
    date: o.expectedReadyDate ? date(o.expectedReadyDate) : '',
  });
  const q = o.quotation;
  return (
    <>
      <PageHeader
        title={`${t('orders.order')} ${o.code}`}
        speak={false}
        actions={<StatusBadge status={o.status} label={orderStatusLabel(t, o)} />}
      />
      <Card className={s.statusMsg}>
        <p>{message}</p>
        <SpeakButton text={message} />
      </Card>
      {o.decisionNote && closed && <Notice tone="bad">{o.decisionNote}</Notice>}
      {o.expectedReadyDate && ['QUOTED', 'CONFIRMED', 'SOURCING'].includes(o.status) && (
        <Notice tone="info">{t('bulk.expected', { date: date(o.expectedReadyDate) })}</Notice>
      )}

      {o.status === 'QUOTED' && q && (
        <Card className={s.quoteCard}>
          <h2>{t('bulk.quote.title')}</h2>
          <p className={s.bigPrice}>
            {money(o.pricing.totalPaise)} <small>{t('bulk.quote.total')}</small>
          </p>
          {q.expired ? (
            <Notice tone="warn">{t('bulk.quote.expired')}</Notice>
          ) : (
            <p className={s.hint}>{t('bulk.quote.valid', { date: date(q.validUntil) })}</p>
          )}
          {q.note && (
            <p>
              <strong>{t('bulk.quote.note')}:</strong> {q.note}
            </p>
          )}
          <div className={s.btnRow}>
            {!q.expired && (
              <Button
                size="lg"
                loading={respond.isPending}
                onClick={() => respond.mutate({ action: 'ACCEPT' })}
              >
                {t('bulk.quote.accept')}
              </Button>
            )}
            <Button variant="secondary" onClick={() => setDlg('revise')}>
              {t('bulk.quote.revise')}
            </Button>
            <Button variant="danger" onClick={() => respond.mutate({ action: 'DECLINE' })}>
              {t('bulk.quote.decline')}
            </Button>
          </div>
        </Card>
      )}

      {!closed && (
        <Card>
          <h2>{t('orders.tracking')}</h2>
          <Timeline items={timeline} />
        </Card>
      )}
      <div className={s.two}>
        <Card>
          <h2>{t('bulk.requested')}</h2>
          <DL
            items={[
              [t('bulk.material'), mat(item.category)],
              [t('bulk.grade'), item.grade],
              [t('bulk.qty'), weight(item.quantityKg)],
              [t('bulk.date'), date(o.preferredDate)],
              [t('checkout.fulfilment'), t(`bulk.mode.${o.fulfilment}`)],
              [
                o.fulfilment === 'SELF_PICKUP' ? t('bulk.districtPickup') : t('bulk.districtDelivery'),
                o.location?.district,
              ],
              ...(o.pickupPoint ? [[t('bulk.pickupPoint'), o.pickupPoint] as [string, string]] : []),
              [t('checkout.company'), o.company?.name],
              [t('checkout.contact'), `${o.contact?.name} · ${o.contact?.phone}`],
              ...(o.instructions ? [[t('bulk.notes'), o.instructions] as [string, string]] : []),
            ]}
          />
        </Card>
        <Card>
          <h2>{t('bulk.pricing')}</h2>
          {o.pricing ? (
            <DL
              items={[
                [t('market.pricePerTonne'), money(item.pricePerTonnePaise)],
                [t('checkout.subtotal'), money(o.pricing.subtotalPaise)],
                [
                  t('checkout.transport'),
                  o.fulfilment === 'DELIVERY' ? money(o.pricing.transportPaise) : t('checkout.selfFree'),
                ],
                [t('checkout.handling'), money(o.pricing.additionalPaise)],
                [t('checkout.tax', { pct: 5 }), money(o.pricing.taxPaise)],
                [t('checkout.total'), <strong key="t">{money(o.pricing.totalPaise)}</strong>],
                ...(o.status === 'COMPLETED'
                  ? [
                      [
                        t('orders.payment'),
                        `${t(`status.${o.paymentStatus}`)} (${t('orders.simulated')})`,
                      ] as [string, string],
                    ]
                  : []),
              ]}
            />
          ) : (
            <p>{t('bulk.pricePending')}</p>
          )}
          <p className={s.hint}>{t('bulk.privacy')}</p>
        </Card>
      </div>
      <div className={s.btnRow}>
        {o.invoiceNo && (
          <a className={s.dl} href={`/api/v1/orders/${o._id}/invoice`} download>
            <Download size={18} aria-hidden /> {t('orders.invoice')} {o.invoiceNo}
          </a>
        )}
        {(BULK_BUYER_CANCELLABLE as readonly string[]).includes(o.status) && (
          <Button variant="danger" onClick={() => setDlg('cancel')}>
            {t('orders.cancel')}
          </Button>
        )}
      </div>
      <Modal
        open={dlg === 'revise'}
        onClose={() => setDlg(null)}
        title={t('bulk.quote.revise')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDlg(null)}>
              {t('common.cancel')}
            </Button>
            <Button loading={respond.isPending} onClick={() => respond.mutate({ action: 'REVISE', note })}>
              {t('bulk.quote.reviseSend')}
            </Button>
          </>
        }
      >
        <TextAreaField
          label={t('bulk.quote.reviseWhat')}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Modal>
      <Modal
        open={dlg === 'cancel'}
        onClose={() => setDlg(null)}
        title={t('orders.cancel')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDlg(null)}>
              {t('common.no')}
            </Button>
            <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate()}>
              {t('seller.cancelYes')}
            </Button>
          </>
        }
      >
        <p>{t('explain.cancelOrder.what')}</p>
      </Modal>
    </>
  );
}
