import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Repeat, Store, Truck } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Card, LinkButton, Notice, PageHeader } from '@/components/ui';
import { DL } from '@/components/data';
import { SelectField, TextAreaField, TextField } from '@/components/forms';
import { EmptyState } from '@/components/feedback';
import { Explain } from '@/components/explain';
import { useCart } from '@/lib/cart';
import { useAct, useGet, useErrorText } from '@/lib/hooks';
import { money, weight, date } from '@/lib/format';
import s from './consumer.module.scss';

const schema = z.object({
  company: z.string().trim().min(2, 'validation.required'),
  gstin: z.string().optional(),
  district: z.string().trim().min(2, 'validation.required'),
  address: z.string().optional(),
  date: z.string().min(1, 'validation.required'),
  slot: z.enum(['MORNING', 'AFTERNOON', 'EVENING']),
  vehicle: z.string().optional(),
  contactName: z.string().trim().min(2, 'validation.required'),
  phone: z.string().trim().min(8, 'validation.phone'),
  instructions: z.string().max(400).optional(),
});

export default function Checkout() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const { lines, clear } = useCart();
  const errText = useErrorText();
  const me = useGet<any>('/users/me');
  const [mode, setMode] = useState<'SELF_PICKUP' | 'DELIVERY' | 'RECURRING'>('DELIVERY');
  const f = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      company: '',
      gstin: '',
      district: '',
      address: '',
      date: new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10),
      slot: 'MORNING' as const,
      vehicle: '',
      contactName: '',
      phone: '',
      instructions: '',
    },
  });
  const e = f.formState.errors;
  const district = f.watch('district');
  const items = lines.map((l) => ({ productId: l.productId, quantityKg: l.quantityKg }));
  // Server-calculated quote (subtotal, transport, handling, demonstration tax) - never computed in the browser.
  const [q, setQ] = useState<any>(null);
  const [qErr, setQErr] = useState<string>('');
  const refresh = async () => {
    if (mode === 'RECURRING') return;
    try {
      setQ(
        await api.post('/orders/quote', {
          items,
          fulfilment: mode,
          location: { district: district || undefined },
        }),
      );
      setQErr('');
    } catch (x) {
      setQErr(errText(x));
      setQ(null);
    }
  };
  const place = useAct(
    (v: z.infer<typeof schema>) =>
      api.post('/orders', {
        items,
        fulfilment: mode,
        company: { name: v.company, gstin: v.gstin || undefined },
        location: {
          label: 'Plant',
          district: v.district,
          line1: v.address || undefined,
          state: 'Rajasthan',
          country: 'IN',
        },
        preferredDate: new Date(v.date).toISOString(),
        timeSlot: v.slot,
        vehicleInfo: v.vehicle || undefined,
        contact: { name: v.contactName, phone: v.phone },
        instructions: v.instructions || undefined,
      }),
    {
      onSuccess: (o: any) => {
        clear();
        nav(`/consumer/orders/${o._id}`);
      },
    },
  );
  const recurring = useAct(
    (v: z.infer<typeof schema>) =>
      api.post('/quotations', {
        type: 'RECURRING',
        productId: lines[0]?.productId,
        quantityKg: lines.reduce((x, l) => x + l.quantityKg, 0),
        frequency: 'MONTHLY',
        deliveryLocation: v.district,
        notes: `${v.company} - ${v.instructions ?? ''}`,
      }),
    {
      onSuccess: () => {
        clear();
        nav('/consumer/quotations');
      },
      success: 'checkout.recurringSent',
    },
  );
  if (!lines.length)
    return (
      <>
        <PageHeader title={t('checkout.title')} speak={false} />
        <EmptyState
          title={t('cart.empty')}
          action={<LinkButton to="/consumer/marketplace">{t('nav.marketplace')}</LinkButton>}
        />
      </>
    );
  const modes = [
    ['SELF_PICKUP', Store],
    ['DELIVERY', Truck],
    ['RECURRING', Repeat],
  ] as const;
  return (
    <>
      <PageHeader title={t('checkout.title')} intro={t('checkout.intro')} />
      <div className={s.modes} role="radiogroup" aria-label={t('checkout.fulfilment')}>
        {modes.map(([m, Icon]) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            className={mode === m ? s.modeOn : ''}
            onClick={() => {
              setMode(m);
              setQ(null);
            }}
          >
            <Icon aria-hidden />
            <strong>{t(`checkout.mode.${m}`)}</strong>
            <small>{t(`checkout.modeText.${m}`)}</small>
          </button>
        ))}
      </div>
      <div className={s.checkout}>
        <Card>
          <form
            id="co"
            onSubmit={f.handleSubmit((v) => (mode === 'RECURRING' ? recurring.mutate(v) : place.mutate(v)))}
            noValidate
          >
            <TextField label={t('checkout.company')} error={e.company?.message} {...f.register('company')} />
            <TextField label={t('checkout.gstin')} hint={t('checkout.gstinHint')} {...f.register('gstin')} />
            <TextField
              label={mode === 'SELF_PICKUP' ? t('checkout.collectFrom') : t('checkout.district')}
              error={e.district?.message}
              onBlurCapture={refresh}
              {...f.register('district')}
            />
            {mode === 'DELIVERY' && <TextField label={t('checkout.address')} {...f.register('address')} />}
            {mode !== 'RECURRING' && (
              <div className={s.two}>
                <TextField
                  label={t('checkout.date')}
                  type="date"
                  error={e.date?.message}
                  {...f.register('date')}
                />
                <SelectField label={t('checkout.slot')} {...f.register('slot')}>
                  {['MORNING', 'AFTERNOON', 'EVENING'].map((x) => (
                    <option key={x} value={x}>
                      {t(`checkout.slots.${x}`)}
                    </option>
                  ))}
                </SelectField>
              </div>
            )}
            {mode === 'SELF_PICKUP' && (
              <TextField
                label={t('checkout.vehicle')}
                hint={t('checkout.vehicleHint')}
                {...f.register('vehicle')}
              />
            )}
            <div className={s.two}>
              <TextField
                label={t('checkout.contact')}
                error={e.contactName?.message}
                defaultValue={me.data?.name}
                {...f.register('contactName')}
              />
              <TextField
                label={t('auth.phone')}
                type="tel"
                error={e.phone?.message}
                {...f.register('phone')}
              />
            </div>
            <TextAreaField label={t('checkout.instructions')} {...f.register('instructions')} />
          </form>
        </Card>
        <Card>
          <h2>{t('checkout.summary')}</h2>
          <DL
            items={lines.map((l) => [
              l.name,
              `${weight(l.quantityKg)} · ${money(Math.round((l.quantityKg / 1000) * l.pricePerTonnePaise))}`,
            ])}
          />
          {mode === 'RECURRING' ? (
            <Notice tone="info">{t('checkout.recurringNote')}</Notice>
          ) : (
            <>
              <Button variant="secondary" onClick={refresh}>
                {t('checkout.calc')}
              </Button>
              {qErr && <Notice tone="bad">{qErr}</Notice>}
              {q && (
                <DL
                  items={[
                    [t('checkout.subtotal'), money(q.pricing.subtotalPaise)],
                    [
                      t('checkout.transport'),
                      mode === 'DELIVERY'
                        ? `${money(q.pricing.transportPaise)} (~${q.distanceKm} km)`
                        : t('checkout.selfFree'),
                    ],
                    [t('checkout.handling'), money(q.pricing.additionalPaise)],
                    [t('checkout.tax', { pct: q.taxRatePct }), money(q.pricing.taxPaise)],
                    [t('checkout.total'), <strong key="t">{money(q.pricing.totalPaise)}</strong>],
                  ]}
                />
              )}
              <p className={s.hint}>{t('checkout.demoTax')}</p>
            </>
          )}
          <Explain id="placeOrder">
            <Button
              size="lg"
              block
              form="co"
              type="submit"
              loading={place.isPending || recurring.isPending}
              onClick={() => {
                if (mode !== 'RECURRING' && !q) refresh();
              }}
            >
              {mode === 'RECURRING' ? t('checkout.sendRecurring') : t('checkout.place')}
            </Button>
          </Explain>
          <p className={s.hint}>{date(new Date())}</p>
        </Card>
      </div>
    </>
  );
}
