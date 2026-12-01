import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button, Card, PageHeader } from '@/components/ui';
import { TextField } from '@/components/forms';
import { useAct, useGet } from '@/lib/hooks';
import { api } from '@/lib/api';

export default function Profile() {
  const { t } = useTranslation();
  const q = useGet<any>('/users/me');
  const f = useForm({ defaultValues: { name: '', phone: '', companyName: '' } });
  useEffect(() => {
    if (q.data)
      f.reset({
        name: q.data.name,
        phone: q.data.phone ?? '',
        companyName: q.data.profile?.companyName ?? '',
      });
  }, [q.data]); // eslint-disable-line
  const save = useAct((v: any) => api.patch('/users/me', v), { success: 'common.saved' });
  return (
    <>
      <PageHeader title={t('nav.profile')} />
      <Card>
        <form onSubmit={f.handleSubmit((v) => save.mutate(v))}>
          <TextField label={t('auth.name')} {...f.register('name')} />
          <TextField label={t('auth.company')} {...f.register('companyName')} />
          <TextField label={t('auth.phone')} type="tel" {...f.register('phone')} />
          <TextField label={t('auth.email')} value={q.data?.email ?? ''} readOnly />
          <Button type="submit" loading={save.isPending}>
            {t('common.save')}
          </Button>
        </form>
      </Card>
    </>
  );
}
