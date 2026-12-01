import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ORDER_STATUSES } from '@biosnap/shared';
import { Async } from '@/components/feedback';
import { Button, Modal, PageHeader, StatusBadge } from '@/components/ui';
import { DataTable, DL, Pager } from '@/components/data';
import { SelectField, TextField, TextAreaField } from '@/components/forms';
import { useAct, useGet, useList } from '@/lib/hooks';
import { api } from '@/lib/api';
import { date, money, weight } from '@/lib/format';
import s from './broker.module.scss';

/** The next status button(s) for an order, given its fulfilment option. */
function nextActions(o: any): { to: string; key: string; danger?: boolean }[] {
  switch (o.status) {
    case 'PLACED':
      return [
        { to: 'CONFIRMED', key: 'confirmReserve' },
        { to: 'REJECTED', key: 'reject', danger: true },
      ];
    case 'INVENTORY_RESERVED':
      return [
        { to: 'READY', key: 'markReady' },
        { to: 'CANCELLED', key: 'cancel', danger: true },
      ];
    case 'READY':
      return [
        {
          to: o.fulfilment === 'DELIVERY' ? 'DISPATCHED' : 'PICKUP_SCHEDULED',
          key: o.fulfilment === 'DELIVERY' ? 'dispatch' : 'schedulePickup',
        },
        { to: 'CANCELLED', key: 'cancel', danger: true },
      ];
    case 'PICKUP_SCHEDULED':
    case 'DISPATCHED':
      return [{ to: 'COMPLETED', key: 'complete' }];
    default:
      return [];
  }
}

export default function Orders() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'orders' | 'quotes'>('orders');
  return (
    <>
      <PageHeader title={t('broker.nav.orders')} intro={t('broker.ordersIntro')} speak={false} />
      <div className={s.tabs} role="tablist">
        {(['orders', 'quotes'] as const).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            className={tab === k ? s.on : ''}
            onClick={() => setTab(k)}
          >
            {t(`broker.tab.${k}`)}
          </button>
        ))}
      </div>
      {tab === 'orders' ? <OrdersTable /> : <QuotesTable />}
    </>
  );
}

function OrdersTable() {
  const { t } = useTranslation();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<any>(null);
  const q = useList<any>(`/orders?limit=15&page=${page}${status ? `&status=${status}` : ''}`);
  const adv = useAct((v: { id: string; to: string }) => api.post(`/orders/${v.id}/advance`, { to: v.to }), {
    success: 'common.saved',
  });
  return (
    <>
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
          {ORDER_STATUSES.map((x) => (
            <option key={x} value={x}>
              {t(`orderFlow.${x}`, { defaultValue: x })}
            </option>
          ))}
        </SelectField>
      </div>
      <Async q={q} empty={(d) => !d.data.length}>
        {(d) => (
          <>
            <DataTable
              caption={t('broker.nav.orders')}
              rows={d.data}
              onRowClick={setSel}
              columns={[
                { key: 'c', header: t('orders.order'), render: (r) => r.code },
                {
                  key: 'b',
                  header: t('broker.buyer'),
                  render: (r) => r.company?.name ?? r.buyer?.name,
                  hideOnMobile: true,
                },
                {
                  key: 'i',
                  header: t('cart.product'),
                  render: (r) => `${r.items[0]?.name}${r.items.length > 1 ? ` +${r.items.length - 1}` : ''}`,
                },
                {
                  key: 'q',
                  header: t('cart.qty'),
                  render: (r) =>
                    weight(
                      r.items.reduce((x: number, i: any) => x + i.quantityKg, 0),
                      'kg',
                    ),
                  align: 'end',
                },
                {
                  key: 'f',
                  header: t('checkout.fulfilment'),
                  render: (r) => t(`checkout.mode.${r.fulfilment}`),
                  hideOnMobile: true,
                },
                {
                  key: 'd',
                  header: t('checkout.date'),
                  render: (r) => date(r.preferredDate),
                  hideOnMobile: true,
                },
                {
                  key: 't',
                  header: t('checkout.total'),
                  render: (r) => money(r.pricing.totalPaise),
                  align: 'end',
                },
                {
                  key: 's',
                  header: t('seller.statusCol'),
                  render: (r) => (
                    <StatusBadge
                      status={r.status}
                      label={t(`orderFlow.${r.status}`, { defaultValue: r.status })}
                    />
                  ),
                },
                {
                  key: 'a',
                  header: '',
                  render: (r) => (
                    <div className={s.rowActions} onClick={(e) => e.stopPropagation()}>
                      {nextActions(r).map((a) => (
                        <Button
                          key={a.to}
                          variant={a.danger ? 'danger' : 'primary'}
                          onClick={() => adv.mutate({ id: r._id, to: a.to })}
                        >
                          {t(`broker.orderAct.${a.key}`)}
                        </Button>
                      ))}
                    </div>
                  ),
                },
              ]}
            />
            <Pager page={page} total={d.meta?.total ?? 0} limit={15} onPage={setPage} />
          </>
        )}
      </Async>
      <OrderModal o={sel} onClose={() => setSel(null)} />
    </>
  );
}

function OrderModal({ o, onClose }: { o: any; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Modal open={!!o} onClose={onClose} title={o ? `${t('orders.order')} ${o.code}` : ''}>
      {o && (
        <DL
          items={[
            [t('broker.buyer'), `${o.company?.name} (${o.buyer?.name})`],
            [t('checkout.fulfilment'), t(`checkout.mode.${o.fulfilment}`)],
            [t('wizard.district'), o.location?.district],
            [t('checkout.date'), `${date(o.preferredDate)} · ${t(`checkout.slots.${o.timeSlot}`)}`],
            [t('checkout.vehicle'), o.vehicleInfo ?? '-'],
            [t('checkout.contact'), `${o.contact?.name} · ${o.contact?.phone}`],
            [t('checkout.instructions'), o.instructions ?? '-'],
            [t('checkout.subtotal'), money(o.pricing.subtotalPaise)],
            [t('checkout.transport'), money(o.pricing.transportPaise)],
            [t('checkout.tax', { pct: 5 }), money(o.pricing.taxPaise)],
            [t('checkout.total'), money(o.pricing.totalPaise)],
            [t('broker.cogs'), o.cogsPaise ? money(o.cogsPaise) : '-'],
          ]}
        />
      )}
    </Modal>
  );
}

function QuotesTable() {
  const { t } = useTranslation();
  const q = useGet<any[]>('/quotations');
  const [sel, setSel] = useState<any>(null);
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const quote = useAct(
    () =>
      api.post(`/quotations/${sel._id}/quote`, {
        pricePerTonnePaise: Math.round(Number(price) * 100),
        note: note || undefined,
      }),
    {
      success: 'common.saved',
      onSuccess: () => {
        setSel(null);
        setPrice('');
        setNote('');
      },
    },
  );
  const rej = useAct((id: string) => api.post(`/quotations/${id}/respond`, { to: 'REJECTED' }), {
    success: 'common.saved',
  });
  return (
    <>
      <Async q={q} empty={(d) => !d.length}>
        {(rows) => (
          <DataTable
            caption={t('broker.tab.quotes')}
            rows={rows}
            columns={[
              { key: 'c', header: t('quote.ref'), render: (r) => r.code },
              { key: 'b', header: t('broker.buyer'), render: (r) => r.buyer?.name },
              { key: 't', header: t('quote.type'), render: (r) => t(`quote.types.${r.type}`) },
              {
                key: 'p',
                header: t('cart.product'),
                render: (r) => r.product?.name ?? (r.category ? t(`biomass.${r.category}`) : '-'),
                hideOnMobile: true,
              },
              {
                key: 'q',
                header: t('cart.qty'),
                render: (r) => `${weight(r.quantityKg)} · ${t(`quote.freq.${r.frequency}`)}`,
              },
              {
                key: 'g',
                header: t('quote.target'),
                render: (r) => (r.targetPricePerTonnePaise ? `${money(r.targetPricePerTonnePaise)}/t` : '-'),
                hideOnMobile: true,
              },
              { key: 's', header: t('seller.statusCol'), render: (r) => <StatusBadge status={r.status} /> },
              {
                key: 'a',
                header: '',
                render: (r) =>
                  r.status === 'REQUESTED' ? (
                    <div className={s.rowActions}>
                      <Button onClick={() => setSel(r)}>{t('broker.sendQuote')}</Button>
                      <Button variant="danger" onClick={() => rej.mutate(r._id)}>
                        {t('broker.reject')}
                      </Button>
                    </div>
                  ) : r.quotedPricePerTonnePaise ? (
                    `${money(r.quotedPricePerTonnePaise)}/t`
                  ) : null,
              },
            ]}
          />
        )}
      </Async>
      <Modal
        open={!!sel}
        onClose={() => setSel(null)}
        title={t('broker.sendQuote')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSel(null)}>
              {t('common.cancel')}
            </Button>
            <Button disabled={!(Number(price) > 0)} loading={quote.isPending} onClick={() => quote.mutate()}>
              {t('broker.sendQuote')}
            </Button>
          </>
        }
      >
        {sel && (
          <p>
            {sel.code} · {weight(sel.quantityKg)} · {sel.deliveryLocation ?? '-'}
          </p>
        )}
        <TextField
          label={t('quote.offerPrice')}
          type="number"
          min="0"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
        <TextAreaField label={t('broker.notes')} value={note} onChange={(e) => setNote(e.target.value)} />
      </Modal>
    </>
  );
}
