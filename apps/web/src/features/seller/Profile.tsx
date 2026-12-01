import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { LANGUAGES } from '@biosnap/shared';
import { Button, Card, PageHeader } from '@/components/ui';
import { SelectField, TextField } from '@/components/forms';
import { useAct, useGet } from '@/lib/hooks';
import { api } from '@/lib/api';
import { setAppLanguage } from '@/i18n';

export default function Profile() {
  const { t } = useTranslation();
  const q = useGet<any>('/users/me');
  const f = useForm({
    defaultValues: {
      name: '',
      phone: '',
      language: 'en',
      district: '',
      village: '',
      preferredPayment: 'UPI',
    },
  });
  useEffect(() => {
    const d = q.data;
    if (d)
      f.reset({
        name: d.name,
        phone: d.phone ?? '',
        language: d.language,
        district: d.profile?.district ?? '',
        village: d.profile?.village ?? '',
        preferredPayment: d.profile?.preferredPayment ?? 'UPI',
      });
  }, [q.data]); // eslint-disable-line
  const save = useAct((v: any) => api.patch('/users/me', v), { success: 'common.saved' });
  return (
    <>
      <PageHeader
        title={t('seller.profile')}
        intro={t('seller.profileIntro')}
        introKey="seller.profileIntro"
      />
      <Card>
        <form
          onSubmit={f.handleSubmit((v) => {
            save.mutate(v);
            setAppLanguage(v.language);
          })}
        >
          <TextField label={t('auth.name')} {...f.register('name')} />
          <TextField label={t('auth.phone')} type="tel" {...f.register('phone')} />
          <SelectField label={t('seller.language')} {...f.register('language')}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName} — {l.name}
              </option>
            ))}
          </SelectField>
          <TextField label={t('wizard.district')} {...f.register('district')} />
          <TextField label={t('wizard.village')} {...f.register('village')} />
          <SelectField
            label={t('seller.preferredMethod')}
            hint={t('seller.simulated')}
            {...f.register('preferredPayment')}
          >
            {['UPI', 'BANK_TRANSFER', 'CASH'].map((m) => (
              <option key={m} value={m}>
                {t(`seller.method.${m}`)}
              </option>
            ))}
          </SelectField>
          <Button type="submit" size="lg" block loading={save.isPending}>
            {t('common.save')}
          </Button>
        </form>
      </Card>
    </>
  );
}
