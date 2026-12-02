import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Store, Truck } from 'lucide-react';
import { BIOMASS_SLUGS, MIN_BULK_ORDER_KG, QUALITY_GRADES } from '@biosnap/shared';
import { api } from '@/lib/api';
import { Button, Card, Notice, PageHeader } from '@/components/ui';
import { SelectField, TextAreaField, TextField } from '@/components/forms';
import { useAct, useGet } from '@/lib/hooks';
import { num } from '@/lib/format';
import { useMat } from './shared';
import s from './consumer.module.scss';

const schema = z.object({
  category: z.enum(BIOMASS_SLUGS),
  grade: z.enum(QUALITY_GRADES),
  qty: z.coerce
    .number({ invalid_type_error: 'validation.required' })
    .min(MIN_BULK_ORDER_KG, 'validation.bulkMin'),
  date: z.string().min(1, 'validation.required'),
  district: z.string().trim().min(2, 'validation.required'),
  address: z.string().optional(),
  company: z.string().trim().min(2, 'validation.required'),
  gstin: z.string().optional(),
  contactName: z.string().trim().min(2, 'validation.required'),
  phone: z.string().trim().min(8, 'validation.phone'),
  instructions: z.string().max(400).optional(),
});

/**
 * "Place Bulk Order": the buyer states what they need. Nothing here depends on stock, and no listing, supplier or
 * stock figure is shown: BioSnap reviews the request, checks inventory, sources any shortage and sends a quotation.
 */
export default function BulkOrderForm() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const mat = useMat();
  const me = useGet<any>('/users/me');
  const [mode, setMode] = useState<'SELF_PICKUP' | 'DELIVERY'>('DELIVERY');
  const f = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      category: 'wheat_straw' as (typeof BIOMASS_SLUGS)[number],
      grade: 'A' as (typeof QUALITY_GRADES)[number],
      qty: '' as unknown as number,
      date: new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10),
      district: '',
      address: '',
      company: '',
      gstin: '',
      contactName: '',
      phone: '',
      instructions: '',
    },
  });
  useEffect(() => {
    if (!me.data) return;
    if (!f.getValues('contactName')) f.setValue('contactName', me.data.name ?? '');
    if (!f.getValues('company')) f.setValue('company', me.data.profile?.companyName ?? '');
    if (!f.getValues('phone') && me.data.phone) f.setValue('phone', me.data.phone);
  }, [me.data]); // eslint-disable-line
  const e = f.formState.errors;
  const grade = f.watch('grade');
  const place = useAct(
    (v: z.infer<typeof schema>) =>
      api.post('/bulk-orders', {
        category: v.category,
        grade: v.grade,
        quantityKg: Number(v.qty),
        preferredDate: new Date(v.date).toISOString(),
        fulfilment: mode,
        location: {
          label: 'Plant',
          district: v.district,
          line1: v.address || undefined,
          state: 'Rajasthan',
          country: 'IN',
        },
        company: { name: v.company, gstin: v.gstin || undefined },
        contact: { name: v.contactName, phone: v.phone },
        instructions: v.instructions || undefined,
      }),
    { success: 'bulk.sent', onSuccess: (o: any) => nav(`/consumer/orders/${o._id}`) },
  );
  const modes = [
    ['SELF_PICKUP', Store],
    ['DELIVERY', Truck],
  ] as const;
  return (
    <>
      <PageHeader title={t('bulk.title')} intro={t('bulk.intro')} introKey="bulk.intro" />
      <Notice tone="info">{t('bulk.anyStock')}</Notice>
      <div className={s.checkout}>
        <Card>
          <form id="bulk" onSubmit={f.handleSubmit((v) => place.mutate(v))} noValidate>
            <h2>{t('bulk.what')}</h2>
            <div className={s.twoCol}>
              <SelectField label={t('bulk.material')} {...f.register('category')}>
                {BIOMASS_SLUGS.map((x) => (
                  <option key={x} value={x}>
                    {mat(x)}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label={t('bulk.grade')}
                hint={t(`bulk.gradeHint.${grade}`)}
                {...f.register('grade')}
              >
                {QUALITY_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {t('bulk.gradeOption', { grade: g })}
                  </option>
                ))}
              </SelectField>
              <TextField
                label={t('bulk.qty')}
                type="number"
                inputMode="numeric"
                min={MIN_BULK_ORDER_KG}
                hint={t('bulk.qtyHint', { min: num(MIN_BULK_ORDER_KG, 0) })}
                error={e.qty?.message ? t(e.qty.message) : undefined}
                {...f.register('qty')}
              />
              <TextField
                label={t('bulk.date')}
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                error={e.date?.message ? t(e.date.message) : undefined}
                {...f.register('date')}
              />
            </div>

            <h2>{t('bulk.how')}</h2>
            <div className={s.modes2} role="radiogroup" aria-label={t('bulk.how')}>
              {modes.map(([m, Icon]) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  className={mode === m ? s.modeOn : ''}
                  onClick={() => setMode(m)}
                >
                  <Icon aria-hidden />
                  <strong>{t(`bulk.mode.${m}`)}</strong>
                  <small>{t(`bulk.modeText.${m}`)}</small>
                </button>
              ))}
            </div>
            <TextField
              label={mode === 'DELIVERY' ? t('bulk.districtDelivery') : t('bulk.districtPickup')}
              error={e.district?.message ? t(e.district.message) : undefined}
              {...f.register('district')}
            />
            {mode === 'DELIVERY' && <TextField label={t('checkout.address')} {...f.register('address')} />}

            <h2>{t('bulk.about')}</h2>
            <div className={s.twoCol}>
              <TextField
                label={t('checkout.company')}
                error={e.company?.message ? t(e.company.message) : undefined}
                {...f.register('company')}
              />
              <TextField
                label={t('checkout.gstin')}
                hint={t('checkout.gstinHint')}
                {...f.register('gstin')}
              />
              <TextField
                label={t('checkout.contact')}
                error={e.contactName?.message ? t(e.contactName.message) : undefined}
                {...f.register('contactName')}
              />
              <TextField
                label={t('auth.phone')}
                type="tel"
                error={e.phone?.message ? t(e.phone.message) : undefined}
                {...f.register('phone')}
              />
            </div>
            <TextAreaField
              label={t('bulk.notes')}
              hint={t('bulk.notesHint')}
              {...f.register('instructions')}
            />
          </form>
        </Card>
        <Card>
          <h2>{t('bulk.next')}</h2>
          <ol className={s.nextSteps}>
            {[1, 2, 3, 4].map((n) => (
              <li key={n}>{t(`bulk.nextStep.${n}`)}</li>
            ))}
          </ol>
          <p className={s.hint}>{t('bulk.privacy')}</p>
          <Button size="lg" block form="bulk" type="submit" loading={place.isPending}>
            {t('bulk.submit')}
          </Button>
        </Card>
      </div>
    </>
  );
}
