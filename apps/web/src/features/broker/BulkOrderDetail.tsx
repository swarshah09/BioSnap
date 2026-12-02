import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BULK_ORDER_STAGES } from '@biosnap/shared';
import { Async } from '@/components/feedback';
import { Button, Card, Modal, Notice, PageHeader, Pill, StatusBadge, Timeline } from '@/components/ui';
import { DataTable, DL, Grid, StatCard } from '@/components/data';
import { SelectField, TextAreaField, TextField } from '@/components/forms';
import { useAct, useGet } from '@/lib/hooks';
import { api } from '@/lib/api';
import { date, dateTime, money, weight } from '@/lib/format';
import s from './broker.module.scss';

const label = (t: any, o: any) =>
  t(o.status === 'READY' ? `bulk.status.READY_${o.fulfilment}` : `bulk.status.${o.status}`);

/** One bulk order from the broker's side: stock check, quotation, allocation from several lots, sourcing, fulfilment. */
export default function BulkOrderDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const q = useGet<any>(`/bulk-orders/${id}`);
  return (
    <Async q={q}>
      {(o) => (
        <>
          <PageHeader
            title={`${t('orders.order')} ${o.code}`}
            speak={false}
            actions={<StatusBadge status={o.status} label={label(t, o)} />}
          />
          <Notice tone="info">{t('broker.bulk.internal')}</Notice>
          <Body o={o} />
        </>
      )}
    </Async>
  );
}

function Body({ o }: { o: any }) {
  const { t } = useTranslation();
  const open = !['COMPLETED', 'CANCELLED', 'REJECTED'].includes(o.status);
  const av = useGet<any>(open ? `/bulk-orders/${o._id}/availability` : null);
  const hubs = useGet<any[]>('/hubs');
  const act = useAct(
    (v: { step: string; body?: object }) => api.post(`/bulk-orders/${o._id}/${v.step}`, v.body ?? {}),
    {
      success: 'common.saved',
    },
  );
  const [price, setPrice] = useState('');
  const [days, setDays] = useState('7');
  const [promised, setPromised] = useState('');
  const [qNote, setQNote] = useState('');
  const [plan, setPlan] = useState(o.sourcing?.plan ?? '');
  const [expected, setExpected] = useState(
    o.sourcing?.expectedBy ? String(o.sourcing.expectedBy).slice(0, 10) : '',
  );
  const [manual, setManual] = useState<Record<string, string>>({});
  const [pickupHub, setPickupHub] = useState('');
  const [dlg, setDlg] = useState<'cancel' | 'reject' | null>(null);
  const [reason, setReason] = useState('');
  const item = o.items[0];
  const allocated = (o.allocations ?? []).reduce((x: number, a: any) => x + a.kg, 0);
  const full = allocated + 0.001 >= item.quantityKg;
  const shortfall = Math.max(0, Math.round(item.quantityKg - allocated));
  const busy = act.isPending;
  const when = (st: string) => o.history?.find((h: any) => h.status === st)?.at;
  const stages = BULK_ORDER_STAGES.filter(
    (st) => st !== 'SOURCING' || o.status === 'SOURCING' || when('SOURCING'),
  );
  const idx = stages.indexOf(o.status);
  const timeline = stages.map((st, i) => ({
    key: st,
    label: label(t, { ...o, status: st }),
    state: (o.status === 'COMPLETED' || (idx >= 0 && i < idx) ? 'done' : i === idx ? 'current' : 'todo') as
      'done' | 'current' | 'todo',
    meta: when(st) ? dateTime(when(st)) : undefined,
  }));
  const manualList = Object.entries(manual)
    .filter(([, v]) => Number(v) > 0)
    .map(([inventoryItemId, v]) => ({ inventoryItemId, kg: Number(v) }));

  return (
    <>
      <Card>
        <h2>{t('bulk.requested')}</h2>
        <DL
          items={[
            [t('broker.bulk.buyer'), `${o.company?.name ?? ''} (${o.buyer?.name ?? ''})`],
            [t('checkout.contact'), `${o.contact?.name} · ${o.contact?.phone}`],
            [
              t('bulk.material'),
              `${t(`biomass.${item.category}`)} · ${t('bulk.gradeOption', { grade: item.grade })}`,
            ],
            [t('bulk.qty'), <strong key="q">{weight(item.quantityKg)}</strong>],
            [t('bulk.date'), date(o.preferredDate)],
            [t('checkout.fulfilment'), t(`bulk.mode.${o.fulfilment}`)],
            [
              o.fulfilment === 'SELF_PICKUP' ? t('bulk.districtPickup') : t('bulk.districtDelivery'),
              `${o.location?.district}${o.location?.line1 ? `, ${o.location.line1}` : ''}`,
            ],
            ...(o.instructions ? [[t('bulk.notes'), o.instructions] as [string, string]] : []),
            ...(o.quotation?.buyerNote
              ? [[t('broker.bulk.revisionAsk'), o.quotation.buyerNote] as [string, string]]
              : []),
          ]}
        />
      </Card>

      {open && (
        <Async q={av}>
          {(a) => (
            <Card>
              <h2>{t('broker.bulk.stockCheck')}</h2>
              <Grid min={170} dense>
                <StatCard label={t('broker.bulk.requestedKg')} value={weight(a.requestedKg)} />
                <StatCard label={t('broker.bulk.allocatedKg')} value={weight(a.allocatedKg)} />
                <StatCard
                  tone="green"
                  label={t('broker.bulk.freeKg')}
                  value={weight(a.freeKg)}
                  hint={t('broker.bulk.freeHint')}
                />
                <StatCard
                  tone={a.shortfallKg ? 'gold' : undefined}
                  label={t('broker.bulk.shortfallKg')}
                  value={weight(a.shortfallKg)}
                />
              </Grid>
              {a.shortfallKg > 0 && (
                <Notice tone="warn">
                  {t('broker.bulk.shortNotice', { kg: weight(a.shortfallKg) })}
                  {a.otherGrades.length > 0 &&
                    ` ${t('broker.bulk.otherGrades', { list: a.otherGrades.map((g: any) => `${g.grade}: ${weight(g.availableKg)}`).join(', ') })}`}
                  {a.competingDemandKg > 0 &&
                    ` ${t('broker.bulk.competing', { kg: weight(a.competingDemandKg) })}`}
                </Notice>
              )}
              <DataTable<any>
                caption={t('broker.bulk.lots')}
                rows={a.lots}
                columns={[
                  { key: 'h', header: t('broker.hub'), render: (r) => r.hub?.name },
                  {
                    key: 'a',
                    header: t('broker.inv.available'),
                    render: (r) => weight(r.availableKg, 'kg'),
                    align: 'end',
                  },
                  {
                    key: 'c',
                    header: t('broker.inv.avgCost'),
                    render: (r) => `${money(r.avgCostPaisePerKg, { maximumFractionDigits: 2 })}/kg`,
                    align: 'end',
                    hideOnMobile: true,
                  },
                  {
                    key: 's',
                    header: t('broker.bulk.sources'),
                    hideOnMobile: true,
                    render: (r) =>
                      r.sources.length
                        ? r.sources
                            .map((x: any) => `${x.seller} (${x.listingCode}: ${weight(x.netKg, 'kg')})`)
                            .join('; ')
                        : '-',
                  },
                  {
                    key: 'm',
                    header: t('broker.bulk.mine'),
                    render: (r) =>
                      r.allocatedToThisOrderKg ? (
                        <Pill tone="good">{weight(r.allocatedToThisOrderKg, 'kg')}</Pill>
                      ) : (
                        '-'
                      ),
                    align: 'end',
                  },
                  ...(['CONFIRMED', 'SOURCING'].includes(o.status)
                    ? [
                        {
                          key: 'x',
                          header: t('broker.bulk.allocateKg'),
                          render: (r: any) => (
                            <input
                              aria-label={`${t('broker.bulk.allocateKg')} ${r.hub?.name}`}
                              type="number"
                              min={0}
                              max={r.availableKg}
                              style={{ width: 96, minHeight: 40, padding: 6 }}
                              value={manual[r._id] ?? ''}
                              onChange={(e) => setManual({ ...manual, [r._id]: e.target.value })}
                            />
                          ),
                        },
                      ]
                    : []),
                ]}
              />
              {a.incoming.length > 0 && (
                <>
                  <h3>{t('broker.bulk.incoming')}</h3>
                  <p className={s.note}>{t('broker.bulk.incomingNote')}</p>
                  <DataTable<any>
                    caption={t('broker.bulk.incoming')}
                    rows={a.incoming.map((x: any) => ({ ...x, _id: x.listingId }))}
                    columns={[
                      { key: 'c', header: t('orders.order'), render: (r) => r.code },
                      { key: 'f', header: t('broker.bulk.farmer'), render: (r) => r.seller },
                      {
                        key: 'd',
                        header: t('wizard.district'),
                        render: (r) => r.district,
                        hideOnMobile: true,
                      },
                      {
                        key: 'k',
                        header: t('cart.qty'),
                        render: (r) =>
                          `${weight(r.estimatedKg?.min, 'kg')} – ${weight(r.estimatedKg?.max, 'kg')}`,
                        align: 'end',
                      },
                      {
                        key: 's',
                        header: t('seller.statusCol'),
                        render: (r) => <StatusBadge status={r.status} />,
                      },
                    ]}
                  />
                </>
              )}
            </Card>
          )}
        </Async>
      )}

      {/* ---- workflow actions, one panel per stage */}
      <Card>
        <h2>{t('broker.bulk.workflow')}</h2>
        {o.status === 'REQUESTED' && (
          <div className={s.rowActions}>
            <Button loading={busy} onClick={() => act.mutate({ step: 'review' })}>
              {t('broker.bulk.startReview')}
            </Button>
            <Button variant="danger" onClick={() => setDlg('reject')}>
              {t('broker.bulk.reject')}
            </Button>
          </div>
        )}
        {o.status === 'UNDER_REVIEW' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              act.mutate({
                step: 'quote',
                body: {
                  pricePerTonnePaise: Math.round(Number(price) * 100),
                  validDays: Number(days),
                  note: qNote || undefined,
                  promisedDate: promised || undefined,
                },
              });
            }}
          >
            <p>{t('broker.bulk.quoteIntro')}</p>
            <div className={s.form2}>
              <TextField
                label={t('broker.bulk.pricePerTonne')}
                type="number"
                step="0.01"
                min="1"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                hint={
                  av.data?.lots?.length
                    ? t('broker.bulk.costHint', { cost: money(av.data.lots[0].avgCostPaisePerKg * 1000) })
                    : undefined
                }
              />
              <TextField
                label={t('broker.bulk.validDays')}
                type="number"
                min="1"
                max="60"
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
              <TextField
                label={t('broker.bulk.promised')}
                type="date"
                value={promised}
                onChange={(e) => setPromised(e.target.value)}
              />
            </div>
            <TextAreaField
              label={t('broker.bulk.quoteNote')}
              hint={t('broker.bulk.quoteNoteHint')}
              value={qNote}
              onChange={(e) => setQNote(e.target.value)}
            />
            <div className={s.rowActions}>
              <Button type="submit" loading={busy}>
                {t('broker.bulk.sendQuote')}
              </Button>
              <Button variant="danger" onClick={() => setDlg('reject')}>
                {t('broker.bulk.reject')}
              </Button>
            </div>
          </form>
        )}
        {o.status === 'QUOTED' && (
          <>
            <DL
              items={[
                [t('market.pricePerTonne'), money(o.quotation.pricePerTonnePaise)],
                [t('checkout.total'), <strong key="t">{money(o.pricing.totalPaise)}</strong>],
                [t('bulk.quote.valid', { date: date(o.quotation.validUntil) }), ''],
              ]}
            />
            <p>{t('broker.bulk.waitBuyer')}</p>
            <Button variant="secondary" loading={busy} onClick={() => act.mutate({ step: 'review' })}>
              {t('broker.bulk.reviseQuote')}
            </Button>
          </>
        )}
        {['CONFIRMED', 'SOURCING'].includes(o.status) && (
          <>
            <p>
              {t('broker.bulk.allocSummary', {
                allocated: weight(allocated),
                total: weight(item.quantityKg),
              })}
            </p>
            <div className={s.rowActions}>
              <Button
                loading={busy}
                disabled={full}
                onClick={() => act.mutate({ step: 'allocate', body: { auto: true } })}
              >
                {t('broker.bulk.autoAllocate')}
              </Button>
              <Button
                variant="secondary"
                loading={busy}
                disabled={!manualList.length}
                onClick={() => act.mutate({ step: 'allocate', body: { allocations: manualList } })}
              >
                {t('broker.bulk.allocateSelected')}
              </Button>
              <Button
                variant="ghost"
                loading={busy}
                disabled={!allocated}
                onClick={() => act.mutate({ step: 'unallocate' })}
              >
                {t('broker.bulk.release')}
              </Button>
            </div>
            {!full && (
              <div style={{ marginTop: 16 }}>
                <h3>{t('broker.bulk.sourcingTitle')}</h3>
                <p>{t('broker.bulk.sourcingText', { kg: weight(shortfall) })}</p>
                <TextAreaField
                  label={t('broker.bulk.plan')}
                  value={plan}
                  onChange={(e) => setPlan(e.target.value)}
                />
                <TextField
                  label={t('broker.bulk.expectedBy')}
                  type="date"
                  value={expected}
                  onChange={(e) => setExpected(e.target.value)}
                />
                <Button
                  variant="secondary"
                  loading={busy}
                  disabled={plan.trim().length < 3}
                  onClick={() =>
                    act.mutate({ step: 'sourcing', body: { plan, expectedBy: expected || undefined } })
                  }
                >
                  {o.status === 'SOURCING' ? t('broker.bulk.updateSourcing') : t('broker.bulk.startSourcing')}
                </Button>
              </div>
            )}
            {full && (
              <div style={{ marginTop: 16 }}>
                {o.fulfilment === 'SELF_PICKUP' && (
                  <SelectField
                    label={t('broker.bulk.pickupHub')}
                    value={pickupHub}
                    onChange={(e) => setPickupHub(e.target.value)}
                  >
                    <option value="">{t('broker.bulk.pickupDefault')}</option>
                    {(hubs.data ?? []).map((h) => (
                      <option key={h._id} value={h._id}>
                        {h.name}
                      </option>
                    ))}
                  </SelectField>
                )}
                <Button
                  size="lg"
                  loading={busy}
                  onClick={() => act.mutate({ step: 'ready', body: { pickupHubId: pickupHub || undefined } })}
                >
                  {t('broker.bulk.markReady')}
                </Button>
              </div>
            )}
          </>
        )}
        {o.status === 'READY' && (
          <>
            <p>
              {o.pickupPoint
                ? t('broker.bulk.readyAt', { point: o.pickupPoint })
                : t('broker.bulk.readyDeliver')}
            </p>
            <Button size="lg" loading={busy} onClick={() => act.mutate({ step: 'complete' })}>
              {t('broker.bulk.complete')}
            </Button>
          </>
        )}
        {o.status === 'COMPLETED' && (
          <DL
            items={[
              [
                t('broker.fin.revenue'),
                money(o.pricing.subtotalPaise + o.pricing.transportPaise + o.pricing.additionalPaise),
              ],
              [t('broker.bulk.cogs'), money(o.cogsPaise)],
              [t('broker.fin.deliveryLogistics'), money(o.logisticsCostPaise)],
              [
                t('broker.fin.contribution'),
                <strong key="g">
                  {money(
                    o.pricing.subtotalPaise +
                      o.pricing.transportPaise +
                      o.pricing.additionalPaise -
                      o.cogsPaise -
                      o.logisticsCostPaise,
                  )}
                </strong>,
              ],
            ]}
          />
        )}
        {['CANCELLED', 'REJECTED'].includes(o.status) && <p>{o.decisionNote ?? '-'}</p>}
        {open && o.status !== 'REQUESTED' && (
          <p style={{ marginTop: 14 }}>
            <Button variant="danger" onClick={() => setDlg('cancel')}>
              {t('broker.bulk.cancel')}
            </Button>
          </p>
        )}
      </Card>
      {o.allocations?.length > 0 && (
        <Card>
          <h2>{t('broker.bulk.allocated')}</h2>
          <p className={s.note}>{t('broker.bulk.allocatedNote')}</p>
          <DataTable<any>
            caption={t('broker.bulk.allocated')}
            rows={o.allocations.map((a: any, i: number) => ({ ...a, _id: String(i) }))}
            columns={[
              { key: 'k', header: t('cart.qty'), render: (r) => weight(r.kg, 'kg'), align: 'end' },
              {
                key: 'c',
                header: t('broker.inv.avgCost'),
                render: (r) => `${money(r.costPaisePerKg, { maximumFractionDigits: 2 })}/kg`,
                align: 'end',
              },
            ]}
          />
        </Card>
      )}
      {!['CANCELLED', 'REJECTED'].includes(o.status) && (
        <Card>
          <h2>{t('orders.tracking')}</h2>
          <Timeline items={timeline} />
        </Card>
      )}
      <Modal
        open={dlg !== null}
        onClose={() => setDlg(null)}
        title={t(dlg === 'reject' ? 'broker.bulk.reject' : 'broker.bulk.cancel')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDlg(null)}>
              {t('common.no')}
            </Button>
            <Button
              variant="danger"
              loading={busy}
              disabled={dlg === 'reject' && reason.trim().length < 3}
              onClick={() =>
                act.mutate(
                  { step: dlg === 'reject' ? 'reject' : 'cancel', body: { reason } },
                  { onSuccess: () => setDlg(null) },
                )
              }
            >
              {t('seller.cancelYes')}
            </Button>
          </>
        }
      >
        <TextAreaField
          label={t('broker.bulk.reasonForBuyer')}
          hint={t('broker.bulk.reasonHint')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Modal>
    </>
  );
}
