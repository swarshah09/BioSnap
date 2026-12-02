import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { Async } from '@/components/feedback';
import { Button, Card, Modal, Notice, PageHeader, StatusBadge, Timeline } from '@/components/ui';
import { DL } from '@/components/data';
import { Explain } from '@/components/explain';
import { useAct, useGet } from '@/lib/hooks';
import { api } from '@/lib/api';
import { date, dateTime, money, weight } from '@/lib/format';
import { orderFlow } from './shared';
import BulkOrderView from './BulkOrderView';
import s from './consumer.module.scss';

export default function OrderDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const q = useGet<any>(`/orders/${id}`);
  const [cancel, setCancel] = useState(false);
  const ca = useAct(() => api.post(`/orders/${id}/cancel`), {
    success: 'orders.cancelled',
    onSuccess: () => setCancel(false),
  });
  return (
    <Async q={q}>
      {(o) => {
        if (o.flow === 'BULK_REQUEST') return <BulkOrderView o={o} />;
        const flow = orderFlow(o.fulfilment);
        const closed = ['CANCELLED', 'REJECTED'].includes(o.status);
        const idx = flow.indexOf(o.status);
        const when = (st: string) => o.history?.find((h: any) => h.status === st)?.at;
        const items = flow.map((st, i) => ({
          key: st,
          label: t(`orderFlow.${st}`),
          state: (o.status === 'COMPLETED' || i < idx ? 'done' : i === idx ? 'current' : 'todo') as
            'done' | 'current' | 'todo',
          meta: when(st) ? dateTime(when(st)) : undefined,
        }));
        const canCancel = ['PLACED', 'INVENTORY_RESERVED', 'READY'].includes(o.status);
        return (
          <>
            <PageHeader
              title={`${t('orders.order')} ${o.code}`}
              actions={<StatusBadge status={o.status} />}
            />
            {closed && <Notice tone="bad">{t(`orders.closed.${o.status}`)}</Notice>}
            {!closed && (
              <Card>
                <h2>{t('orders.tracking')}</h2>
                <Timeline items={items} />
              </Card>
            )}
            <div className={s.two}>
              <Card>
                <h2>{t('orders.items')}</h2>
                <DL
                  items={o.items.map((i: any) => [
                    `${i.name}`,
                    `${weight(i.quantityKg)} × ${money(i.pricePerTonnePaise)}/t = ${money(i.subtotalPaise)}`,
                  ])}
                />
                <h2 style={{ marginTop: 16 }}>{t('checkout.summary')}</h2>
                <DL
                  items={[
                    [t('checkout.subtotal'), money(o.pricing.subtotalPaise)],
                    [t('checkout.transport'), money(o.pricing.transportPaise)],
                    [t('checkout.handling'), money(o.pricing.additionalPaise)],
                    [t('checkout.tax', { pct: 5 }), money(o.pricing.taxPaise)],
                    [t('checkout.total'), <strong key="t">{money(o.pricing.totalPaise)}</strong>],
                    [t('orders.payment'), `${t(`status.${o.paymentStatus}`)} (${t('orders.simulated')})`],
                  ]}
                />
              </Card>
              <Card>
                <h2>{t('orders.fulfilment')}</h2>
                <DL
                  items={[
                    [t('checkout.fulfilment'), t(`checkout.mode.${o.fulfilment}`)],
                    [t('checkout.company'), o.company?.name],
                    [
                      o.fulfilment === 'SELF_PICKUP' ? t('checkout.collectFrom') : t('checkout.district'),
                      o.location?.district,
                    ],
                    [t('checkout.date'), date(o.preferredDate)],
                    [t('checkout.slot'), t(`checkout.slots.${o.timeSlot}`)],
                    [t('checkout.contact'), `${o.contact?.name} · ${o.contact?.phone}`],
                    ...(o.vehicleInfo ? [[t('checkout.vehicle'), o.vehicleInfo] as [string, string]] : []),
                    ...(o.instructions
                      ? [[t('checkout.instructions'), o.instructions] as [string, string]]
                      : []),
                  ]}
                />
              </Card>
            </div>
            <div className={s.btnRow}>
              {o.invoiceNo && (
                <a className={s.dl} href={`/api/v1/orders/${o._id}/invoice`} download>
                  <Download size={18} aria-hidden /> {t('orders.invoice')} {o.invoiceNo}
                </a>
              )}
              {canCancel && (
                <Explain id="cancelOrder">
                  <Button variant="danger" onClick={() => setCancel(true)}>
                    {t('orders.cancel')}
                  </Button>
                </Explain>
              )}
            </div>
            <p className={s.hint}>{t('orders.invoiceDemo')}</p>
            <Modal
              open={cancel}
              onClose={() => setCancel(false)}
              title={t('orders.cancel')}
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
              <p>{t('explain.cancelOrder.what')}</p>
            </Modal>
          </>
        );
      }}
    </Async>
  );
}
