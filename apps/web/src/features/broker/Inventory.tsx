import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Async } from '@/components/feedback';
import { Notice, PageHeader } from '@/components/ui';
import { DataTable, Grid, Pager, StatCard } from '@/components/data';
import { useGet, useList } from '@/lib/hooks';
import { dateTime, money, weight } from '@/lib/format';
import s from './broker.module.scss';

export default function Inventory() {
  const { t } = useTranslation();
  const q = useGet<any[]>('/inventory');
  const [tab, setTab] = useState<'raw' | 'processed'>('raw');
  const [page, setPage] = useState(1);
  const tx = useList<any>(`/inventory/transactions?limit=15&page=${page}`);
  return (
    <>
      <PageHeader title={t('broker.nav.inventory')} intro={t('broker.inventoryIntro')} speak={false} />
      <Async q={q}>
        {(items) => {
          const rows = items.filter((i) =>
            tab === 'raw' ? i.productType === 'RAW_BIOMASS' : i.productType !== 'RAW_BIOMASS',
          );
          const sum = (f: (i: any) => number) => rows.reduce((x, i) => x + f(i), 0);
          return (
            <>
              <div className={s.tabs} role="tablist">
                {(['raw', 'processed'] as const).map((k) => (
                  <button
                    key={k}
                    role="tab"
                    aria-selected={tab === k}
                    className={tab === k ? s.on : ''}
                    onClick={() => setTab(k)}
                  >
                    {t(`broker.inv.${k}`)}
                  </button>
                ))}
              </div>
              {tab === 'raw' && <Notice tone="info">{t('broker.inv.rawNote')}</Notice>}
              <Grid min={190}>
                <StatCard label={t('broker.inv.onHand')} value={weight(sum((i) => i.quantityKg))} />
                <StatCard label={t('broker.inv.reserved')} value={weight(sum((i) => i.reservedKg))} />
                <StatCard
                  tone="green"
                  label={t('broker.inv.available')}
                  value={weight(sum((i) => i.availableKg))}
                />
                <StatCard
                  tone="gold"
                  label={t('broker.inv.value')}
                  value={money(sum((i) => i.valuePaise))}
                  hint={t('broker.inv.valueNote')}
                />
              </Grid>
              <DataTable
                caption={t('broker.nav.inventory')}
                rows={rows}
                columns={[
                  { key: 'h', header: t('broker.hub'), render: (r) => r.hub?.name },
                  {
                    key: 'p',
                    header: t('market.productType'),
                    render: (r) => t(`market.types.${r.productType}`),
                  },
                  { key: 'm', header: t('wizard.material'), render: (r) => t(`biomass.${r.category}`) },
                  {
                    key: 'q',
                    header: t('broker.inv.onHand'),
                    render: (r) => weight(r.quantityKg, 'kg'),
                    align: 'end',
                  },
                  {
                    key: 'r',
                    header: t('broker.inv.reserved'),
                    render: (r) => weight(r.reservedKg, 'kg'),
                    align: 'end',
                  },
                  {
                    key: 'a',
                    header: t('broker.inv.available'),
                    render: (r) => <strong>{weight(r.availableKg, 'kg')}</strong>,
                    align: 'end',
                  },
                  {
                    key: 'c',
                    header: t('broker.inv.avgCost'),
                    render: (r) => `${money(r.avgCostPaisePerKg, { maximumFractionDigits: 2 })}/kg`,
                    align: 'end',
                    hideOnMobile: true,
                  },
                ]}
              />
            </>
          );
        }}
      </Async>
      <h2 style={{ marginTop: 28 }}>{t('broker.inv.ledger')}</h2>
      <Async q={tx} empty={(d) => !d.data.length}>
        {(d) => (
          <>
            <DataTable
              caption={t('broker.inv.ledger')}
              rows={d.data}
              columns={[
                { key: 'd', header: t('seller.date'), render: (r) => dateTime(r.createdAt) },
                {
                  key: 't',
                  header: t('broker.inv.type'),
                  render: (r) => t(`broker.inv.tx.${r.type}`, { defaultValue: r.type }),
                },
                {
                  key: 'i',
                  header: t('broker.inv.item'),
                  render: (r) =>
                    `${r.item?.hub?.name ?? ''} · ${t(`market.types.${r.item?.productType}`)} · ${t(`biomass.${r.item?.category}`)}`,
                  hideOnMobile: true,
                },
                {
                  key: 'k',
                  header: 'kg',
                  render: (r) => (r.kg > 0 ? '+' : '') + Math.round(r.kg),
                  align: 'end',
                },
              ]}
            />
            <Pager page={page} total={d.meta?.total ?? 0} limit={15} onPage={setPage} />
          </>
        )}
      </Async>
    </>
  );
}
