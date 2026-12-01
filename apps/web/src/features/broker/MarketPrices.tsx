import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { BIOMASS_SLUGS } from '@biosnap/shared';
import { Async } from '@/components/feedback';
import { Button, Modal, Notice, PageHeader, StatusBadge } from '@/components/ui';
import { DataTable } from '@/components/data';
import { SelectField, TextField } from '@/components/forms';
import { useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { date, money } from '@/lib/format';
import { rupeesToPaise } from './shared';
import s from './broker.module.scss';

export default function MarketPrices() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState('');
  const [status, setStatus] = useState('');
  const res = useGetList(
    `/prices?limit=100${cat ? `&category=${cat}` : ''}${status ? `&status=${status}` : ''}`,
  );
  const f = useForm({
    defaultValues: {
      category: 'wheat_straw',
      country: 'IN',
      state: 'Rajasthan',
      district: '',
      price: '',
      selling: '',
      seasonal: '0',
      effectiveFrom: new Date().toISOString().slice(0, 10),
      note: '',
    },
  });
  const save = useAct(
    (v: any) =>
      api.post('/prices', {
        category: v.category,
        country: v.country,
        state: v.state,
        district: v.district,
        procurementPaisePerKg: rupeesToPaise(v.price),
        sellingPaisePerKg: v.selling ? rupeesToPaise(v.selling) : undefined,
        seasonalAdjustmentPct: Number(v.seasonal),
        effectiveFrom: new Date(v.effectiveFrom).toISOString(),
        note: v.note || undefined,
      }),
    { success: 'common.saved', onSuccess: () => setOpen(false) },
  );
  return (
    <>
      <PageHeader
        title={t('broker.nav.prices')}
        intro={t('broker.pricesIntro')}
        speak={false}
        actions={
          <Button icon={<Plus size={18} aria-hidden />} onClick={() => setOpen(true)}>
            {t('broker.newPrice')}
          </Button>
        }
      />
      <Notice tone="info">{t('broker.priceHistoryNote')}</Notice>
      <div className={s.toolbar}>
        <SelectField label={t('wizard.material')} value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">{t('market.all')}</option>
          {BIOMASS_SLUGS.map((x) => (
            <option key={x} value={x}>
              {t(`biomass.${x}`)}
            </option>
          ))}
        </SelectField>
        <SelectField label={t('seller.statusCol')} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t('market.all')}</option>
          {['ACTIVE', 'SUPERSEDED', 'SCHEDULED'].map((x) => (
            <option key={x} value={x}>
              {t(`status.${x}`)}
            </option>
          ))}
        </SelectField>
      </div>
      <Async q={res} empty={(d) => !d.data.length}>
        {(d) => (
          <DataTable
            caption={t('broker.nav.prices')}
            rows={d.data}
            columns={[
              { key: 'c', header: t('wizard.material'), render: (r) => t(`biomass.${r.category}`) },
              { key: 'co', header: t('broker.country'), render: (r) => r.country, hideOnMobile: true },
              { key: 's', header: t('broker.state'), render: (r) => r.state, hideOnMobile: true },
              { key: 'd', header: t('wizard.district'), render: (r) => r.district || t('broker.stateWide') },
              {
                key: 'p',
                header: t('broker.procurementPrice'),
                render: (r) => (
                  <strong>{money(r.procurementPaisePerKg, { maximumFractionDigits: 2 })}/kg</strong>
                ),
                align: 'end',
              },
              {
                key: 'sp',
                header: t('broker.sellingPrice'),
                render: (r) =>
                  r.sellingPaisePerKg
                    ? `${money(r.sellingPaisePerKg, { maximumFractionDigits: 2 })}/kg`
                    : '-',
                align: 'end',
                hideOnMobile: true,
              },
              {
                key: 'a',
                header: t('broker.seasonal'),
                render: (r) => `${r.seasonalAdjustmentPct}%`,
                align: 'end',
                hideOnMobile: true,
              },
              { key: 'e', header: t('broker.effective'), render: (r) => date(r.effectiveFrom) },
              { key: 't', header: t('seller.statusCol'), render: (r) => <StatusBadge status={r.status} /> },
            ]}
          />
        )}
      </Async>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('broker.newPrice')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button loading={save.isPending} onClick={f.handleSubmit((v) => save.mutate(v))}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <form className={s.form2} onSubmit={(e) => e.preventDefault()}>
          <SelectField label={t('wizard.material')} {...f.register('category')}>
            {BIOMASS_SLUGS.map((x) => (
              <option key={x} value={x}>
                {t(`biomass.${x}`)}
              </option>
            ))}
          </SelectField>
          <TextField label={t('broker.country')} {...f.register('country')} maxLength={2} />
          <TextField label={t('broker.state')} {...f.register('state')} />
          <TextField
            label={t('wizard.district')}
            hint={t('broker.districtHint')}
            {...f.register('district')}
          />
          <TextField
            label={t('broker.procurementPrice')}
            type="number"
            step="0.01"
            min="0"
            {...f.register('price', { required: true })}
          />
          <TextField
            label={t('broker.sellingPrice')}
            type="number"
            step="0.01"
            min="0"
            {...f.register('selling')}
          />
          <TextField label={t('broker.seasonal')} type="number" step="0.5" {...f.register('seasonal')} />
          <TextField label={t('broker.effective')} type="date" {...f.register('effectiveFrom')} />
        </form>
        <TextField label={t('broker.priceNote')} {...f.register('note')} />
      </Modal>
    </>
  );
}

import { useQuery } from '@tanstack/react-query';
function useGetList(url: string) {
  return useQuery({ queryKey: [url, 'list'], queryFn: () => api.list<any>(url) });
}
