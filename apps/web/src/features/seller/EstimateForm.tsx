import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui';
import { SelectField, TextField } from '@/components/forms';
import { useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { useCategories, useMaterialName } from './shared';
import s from './seller.module.scss';

type Method = 'DIMENSIONS' | 'BAGS' | 'KNOWN_WEIGHT';
const NUM = (v: string) => (v === '' ? undefined : Number(v));

/** Lets the farmer choose the material and give measurements. The server computes the estimate - nothing is calculated here. */
export function EstimateForm({
  scanId,
  category,
  onDone,
  district,
}: {
  scanId: string;
  category?: string;
  onDone: () => void;
  district?: string;
}) {
  const { t } = useTranslation();
  const cats = useCategories();
  const name = useMaterialName();
  const [method, setMethod] = useState<Method>('DIMENSIONS');
  const f = useForm({
    defaultValues: {
      category: category && !['unclear', 'unsupported'].includes(category) ? category : '',
      length: '',
      width: '',
      height: '',
      bags: '',
      kgPerBag: '',
      weight: '',
      contamination: 'unknown',
    },
  });
  const save = useAct((v: any) => api.post(`/ai/scans/${scanId}/estimate`, v), { onSuccess: onDone });
  const submit = f.handleSubmit((v) => {
    const body: any = { category: v.category, method, district, contamination: v.contamination };
    if (method === 'DIMENSIONS')
      Object.assign(body, { lengthM: NUM(v.length), widthM: NUM(v.width), heightM: NUM(v.height) });
    if (method === 'BAGS') Object.assign(body, { bagCount: NUM(v.bags), kgPerBag: NUM(v.kgPerBag) });
    if (method === 'KNOWN_WEIGHT') Object.assign(body, { knownWeightKg: NUM(v.weight) });
    save.mutate(body);
  });
  const reg = f.register;
  return (
    <form onSubmit={submit} className={s.estForm} noValidate>
      <SelectField
        label={t('scan.edit.material')}
        {...reg('category', { required: true })}
        error={f.formState.errors.category ? 'validation.required' : undefined}
      >
        <option value="">{t('scan.edit.choose')}</option>
        {cats.data?.map((c) => (
          <option key={c.slug} value={c.slug}>
            {name(c.slug)}
          </option>
        ))}
      </SelectField>
      <fieldset className={s.methods}>
        <legend>{t('scan.edit.how')}</legend>
        {(['DIMENSIONS', 'BAGS', 'KNOWN_WEIGHT'] as Method[]).map((m) => (
          <label key={m}>
            <input type="radio" name="method" checked={method === m} onChange={() => setMethod(m)} />{' '}
            {t(`scan.edit.method.${m}`)}
          </label>
        ))}
      </fieldset>
      {method === 'DIMENSIONS' && (
        <div className={s.row3}>
          <TextField
            label={t('scan.edit.length')}
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0"
            {...reg('length')}
          />
          <TextField
            label={t('scan.edit.width')}
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0"
            {...reg('width')}
          />
          <TextField
            label={t('scan.edit.height')}
            type="number"
            inputMode="decimal"
            step="0.1"
            min="0"
            {...reg('height')}
          />
        </div>
      )}
      {method === 'BAGS' && (
        <div className={s.row3}>
          <TextField label={t('scan.edit.bags')} type="number" inputMode="numeric" min="1" {...reg('bags')} />
          <TextField
            label={t('scan.edit.kgPerBag')}
            type="number"
            inputMode="decimal"
            min="0"
            hint={t('scan.edit.kgPerBagHint')}
            {...reg('kgPerBag')}
          />
        </div>
      )}
      {method === 'KNOWN_WEIGHT' && (
        <TextField
          label={t('scan.edit.weight')}
          type="number"
          inputMode="decimal"
          min="0"
          {...reg('weight')}
        />
      )}
      <SelectField label={t('scan.edit.contamination')} {...reg('contamination')}>
        {['unknown', 'none', 'low', 'medium', 'high'].map((c) => (
          <option key={c} value={c}>
            {t(`scan.contam.${c}`)}
          </option>
        ))}
      </SelectField>
      <Button type="submit" size="lg" block loading={save.isPending}>
        {t('scan.edit.save')}
      </Button>
    </form>
  );
}
