import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Async } from '@/components/feedback';
import { Button, Card, Notice, PageHeader } from '@/components/ui';
import { DataTable } from '@/components/data';
import { TextField } from '@/components/forms';
import { useFeature } from '@/lib/features';
import { useAct, useGet } from '@/lib/hooks';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import s from './broker.module.scss';

/** Every assumption that drives an estimate or a conversion is visible and editable here (and audit-logged). */
export default function Settings() {
  const { t } = useTranslation();
  const manufacturing = useFeature('manufacturing'); // yields and processing cost matter only when manufacturing is on
  const cfg = useGet<any>('/processing/config');
  const cats = useGet<any[]>('/biomass');
  const marketplace = useFeature('listingMarketplace'); // product price table belongs to the old listing marketplace
  const products = useGet<any>(marketplace ? '/products?limit=100' : null);
  const f = useForm({
    defaultValues: {
      pellet: '',
      briquette: '',
      proc: '',
      transport: '',
      tax: '',
      deliveryRatio: '',
      pickupDed: '',
    },
  });
  useEffect(() => {
    const c = cfg.data;
    if (c)
      f.reset({
        pellet: String(c.conversionYields.PELLET),
        briquette: String(c.conversionYields.BRIQUETTE),
        proc: String(c.processingCostPaisePerKgInput / 100),
        transport: String(c.transportPaisePerTonneKm / 100),
        tax: String(c.taxRatePct),
        deliveryRatio: String(c.deliveryCostRatio),
        pickupDed: String(c.pickupDeductionPaise / 100),
      });
  }, [cfg.data]); // eslint-disable-line
  const save = useAct(
    (v: any) =>
      api.patch('/processing/config', {
        conversionYields: { PELLET: Number(v.pellet), BRIQUETTE: Number(v.briquette) },
        processingCostPaisePerKgInput: Math.round(Number(v.proc) * 100),
        transportPaisePerTonneKm: Math.round(Number(v.transport) * 100),
        taxRatePct: Number(v.tax),
        deliveryCostRatio: Number(v.deliveryRatio),
        pickupDeductionPaise: Math.round(Number(v.pickupDed) * 100),
      }),
    { success: 'common.saved' },
  );
  return (
    <>
      <PageHeader title={t('broker.nav.settings')} intro={t('broker.settingsIntro')} speak={false} />
      <Notice tone="info">{t('broker.assumptionsNote')}</Notice>
      <Card>
        <h2>{t(manufacturing ? 'broker.conversionTitle' : 'broker.assumptionsTitle')}</h2>
        <form className={s.form2} onSubmit={f.handleSubmit((v) => save.mutate(v))}>
          {manufacturing && (
            <>
              <TextField
                label={t('broker.yieldPellet')}
                type="number"
                step="0.01"
                min="0.3"
                max="1"
                {...f.register('pellet')}
              />
              <TextField
                label={t('broker.yieldBriquette')}
                type="number"
                step="0.01"
                min="0.3"
                max="1"
                {...f.register('briquette')}
              />
              <TextField label={t('broker.procCostKg')} type="number" step="0.01" {...f.register('proc')} />
            </>
          )}
          <TextField
            label={t('broker.transportRate')}
            type="number"
            step="0.01"
            {...f.register('transport')}
          />
          <TextField
            label={t('broker.taxPct')}
            type="number"
            step="0.5"
            {...f.register('tax')}
            hint={t('checkout.demoTax')}
          />
          <TextField
            label={t('broker.deliveryRatio')}
            type="number"
            step="0.01"
            {...f.register('deliveryRatio')}
          />
          <TextField
            label={t('broker.pickupDeduction')}
            type="number"
            step="0.01"
            {...f.register('pickupDed')}
          />
          <div style={{ alignSelf: 'end' }}>
            <Button type="submit" loading={save.isPending}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Card>
      <h2 style={{ marginTop: 24 }}>{t('broker.densityTitle')}</h2>
      <p className={s.note}>{t('broker.densityNote')}</p>
      <Async q={cats}>{(rows) => <DensityTable rows={rows} />}</Async>
      {marketplace && (
        <>
          <h2 style={{ marginTop: 24 }}>{t('broker.productsTitle')}</h2>
          <Async q={products}>{(rows) => <ProductTable rows={Array.isArray(rows) ? rows : []} />}</Async>
        </>
      )}
    </>
  );
}

function DensityTable({ rows }: { rows: any[] }) {
  const { t } = useTranslation();
  const [edit, setEdit] = useState<Record<string, { min: string; max: string }>>({});
  const save = useAct(
    (v: { slug: string; min: number; max: number }) =>
      api.patch(`/biomass/${v.slug}`, { densityKgM3: { min: v.min, max: v.max } }),
    { success: 'common.saved' },
  );
  return (
    <DataTable
      caption={t('broker.densityTitle')}
      rows={rows}
      columns={[
        { key: 'n', header: t('wizard.material'), render: (r) => t(`biomass.${r.slug}`) },
        {
          key: 'min',
          header: `${t('broker.densityMin')}`,
          render: (r) => (
            <input
              aria-label="min"
              type="number"
              style={{ width: 90, minHeight: 40 }}
              value={edit[r.slug]?.min ?? r.densityKgM3.min}
              onChange={(e) =>
                setEdit({
                  ...edit,
                  [r.slug]: { min: e.target.value, max: edit[r.slug]?.max ?? String(r.densityKgM3.max) },
                })
              }
            />
          ),
        },
        {
          key: 'max',
          header: `${t('broker.densityMax')}`,
          render: (r) => (
            <input
              aria-label="max"
              type="number"
              style={{ width: 90, minHeight: 40 }}
              value={edit[r.slug]?.max ?? r.densityKgM3.max}
              onChange={(e) =>
                setEdit({
                  ...edit,
                  [r.slug]: { max: e.target.value, min: edit[r.slug]?.min ?? String(r.densityKgM3.min) },
                })
              }
            />
          ),
        },
        {
          key: 'b',
          header: t('broker.kgPerBag'),
          render: (r) => `${r.kgPerBag?.min}–${r.kgPerBag?.max}`,
          hideOnMobile: true,
        },
        {
          key: 's',
          header: '',
          render: (r) =>
            edit[r.slug] ? (
              <Button
                variant="secondary"
                onClick={() =>
                  save.mutate({ slug: r.slug, min: Number(edit[r.slug].min), max: Number(edit[r.slug].max) })
                }
              >
                {t('common.save')}
              </Button>
            ) : null,
        },
      ]}
    />
  );
}

function ProductTable({ rows }: { rows: any[] }) {
  const { t } = useTranslation();
  const [price, setPrice] = useState<Record<string, string>>({});
  const save = useAct((v: { id: string; body: any }) => api.patch(`/products/${v.id}`, v.body), {
    success: 'common.saved',
  });
  return (
    <DataTable
      caption={t('broker.productsTitle')}
      rows={rows}
      columns={[
        { key: 'n', header: t('cart.product'), render: (r) => r.name },
        {
          key: 't',
          header: t('market.productType'),
          render: (r) => t(`market.types.${r.productType}`),
          hideOnMobile: true,
        },
        {
          key: 'p',
          header: t('market.pricePerTonne'),
          render: (r) => (
            <input
              aria-label={t('market.pricePerTonne')}
              type="number"
              style={{ width: 110, minHeight: 40 }}
              value={price[r._id] ?? r.pricePerTonnePaise / 100}
              onChange={(e) => setPrice({ ...price, [r._id]: e.target.value })}
              disabled={r.productType === 'CBG_ENQUIRY'}
            />
          ),
          align: 'end',
        },
        {
          key: 'c',
          header: t('broker.current'),
          render: (r) => money(r.pricePerTonnePaise),
          align: 'end',
          hideOnMobile: true,
        },
        {
          key: 's',
          header: '',
          render: (r) =>
            price[r._id] != null ? (
              <Button
                variant="secondary"
                onClick={() =>
                  save.mutate({
                    id: r._id,
                    body: { pricePerTonnePaise: Math.round(Number(price[r._id]) * 100) },
                  })
                }
              >
                {t('common.save')}
              </Button>
            ) : null,
        },
      ]}
    />
  );
}
