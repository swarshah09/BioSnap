import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { BIOMASS_SLUGS } from '@biosnap/shared';
import { Button } from '@/components/ui';
import { SelectField, TextAreaField, TextField } from '@/components/forms';
import { useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { useProductTypes } from '@/lib/features';
import { useMat } from './shared';

/** One form for bulk quotations, recurring supply, CBG enquiries and standing requirements. */
export function QuotationForm({
  fixedType,
  initial,
  onDone,
}: {
  fixedType?: 'REQUIREMENT';
  initial?: { type?: string; product?: string; qty?: string };
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const mat = useMat();
  const productTypes = useProductTypes();
  const processed = productTypes.length > 1; // processed-fuel quotations only while that feature is on
  const f = useForm({
    defaultValues: {
      type: fixedType ?? (initial?.type === 'CBG_ENQUIRY' && !processed ? 'BULK' : (initial?.type ?? 'BULK')),
      productType: 'RAW_BIOMASS',
      category: 'wheat_straw',
      qty: initial?.qty ?? '',
      frequency: 'ONE_TIME',
      price: '',
      location: '',
      notes: '',
    },
  });
  useEffect(() => {
    if (fixedType) f.setValue('frequency', 'MONTHLY');
  }, [fixedType]); // eslint-disable-line
  const type = f.watch('type');
  const save = useAct(
    (v: any) =>
      api.post('/quotations', {
        type: v.type,
        productId: initial?.product || undefined,
        productType: v.productType,
        category: type === 'CBG_ENQUIRY' ? undefined : v.category,
        quantityKg: Number(v.qty),
        frequency: v.frequency,
        targetPricePerTonnePaise: v.price ? Math.round(Number(v.price) * 100) : undefined,
        deliveryLocation: v.location || undefined,
        notes: v.notes || undefined,
      }),
    {
      success: 'quote.sent',
      onSuccess: () => {
        f.reset();
        onDone();
      },
    },
  );
  return (
    <form onSubmit={f.handleSubmit((v) => save.mutate(v))}>
      {!fixedType && (
        <SelectField label={t('quote.type')} {...f.register('type')}>
          {(processed ? ['BULK', 'RECURRING', 'CBG_ENQUIRY'] : ['BULK', 'RECURRING']).map((x) => (
            <option key={x} value={x}>
              {t(`quote.types.${x}`)}
            </option>
          ))}
        </SelectField>
      )}
      {type !== 'CBG_ENQUIRY' && (
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))' }}>
          {processed && (
            <SelectField label={t('market.productType')} {...f.register('productType')}>
              {productTypes
                .filter((x) => x !== 'CBG_ENQUIRY')
                .map((x) => (
                  <option key={x} value={x}>
                    {t(`market.types.${x}`)}
                  </option>
                ))}
            </SelectField>
          )}
          <SelectField label={t('market.material')} {...f.register('category')}>
            {BIOMASS_SLUGS.map((x) => (
              <option key={x} value={x}>
                {mat(x)}
              </option>
            ))}
          </SelectField>
        </div>
      )}
      <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))' }}>
        <TextField label={t('quote.qty')} type="number" min="1" required {...f.register('qty')} />
        <SelectField label={t('quote.frequency')} {...f.register('frequency')}>
          {['ONE_TIME', 'WEEKLY', 'MONTHLY', 'QUARTERLY'].map((x) => (
            <option key={x} value={x}>
              {t(`quote.freq.${x}`)}
            </option>
          ))}
        </SelectField>
        <TextField
          label={t('quote.target')}
          type="number"
          min="0"
          hint={t('quote.targetHint')}
          {...f.register('price')}
        />
      </div>
      <TextField label={t('quote.location')} {...f.register('location')} />
      <TextAreaField label={t('checkout.instructions')} {...f.register('notes')} />
      <Button type="submit" size="lg" loading={save.isPending}>
        {t('quote.send')}
      </Button>
    </form>
  );
}
