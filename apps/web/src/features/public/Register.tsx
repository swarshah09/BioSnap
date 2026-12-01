import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { homeFor, useAuth, type Me } from '@/lib/auth';
import { registerSchema } from '@/lib/schemas';
import { Button, Card, Notice } from '@/components/ui';
import { TextField } from '@/components/forms';
import { useErrorText } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';
import s from './public.module.scss';

export default function Register() {
  const { t, i18n } = useTranslation();
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const role = sp.get('role') === 'consumer' ? 'consumer' : 'seller';
  const errText = useErrorText();
  const f = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', phone: '', password: '', company: '' },
  });
  const m = useMutation({
    mutationFn: (v: any) =>
      api.post<Me>('/auth/register', {
        ...v,
        phone: v.phone || undefined,
        company: v.company || undefined,
        role,
        language: usePrefs.getState().language || i18n.language,
      }),
    onSuccess: (u) => {
      signIn(u);
      nav(homeFor(u.role), { replace: true });
    },
  });
  return (
    <div className={s.authCard}>
      <Card>
        <h1>{role === 'seller' ? t('auth.registerSeller') : t('auth.registerBuyer')}</h1>
        <form onSubmit={f.handleSubmit((v) => m.mutate(v))} noValidate>
          <TextField
            label={t('auth.name')}
            autoComplete="name"
            error={f.formState.errors.name?.message}
            {...f.register('name')}
          />
          <TextField
            label={t('auth.email')}
            type="email"
            autoComplete="email"
            error={f.formState.errors.email?.message}
            {...f.register('email')}
          />
          <TextField
            label={t('auth.phone')}
            type="tel"
            autoComplete="tel"
            hint={t('auth.phoneHint')}
            error={f.formState.errors.phone?.message}
            {...f.register('phone')}
          />
          {role === 'consumer' && (
            <TextField
              label={t('auth.company')}
              error={f.formState.errors.company?.message}
              {...f.register('company')}
            />
          )}
          <TextField
            label={t('auth.password')}
            type="password"
            autoComplete="new-password"
            hint={t('auth.passwordHint')}
            error={f.formState.errors.password?.message}
            {...f.register('password')}
          />
          {m.error && <Notice tone="bad">{errText(m.error)}</Notice>}
          <Button type="submit" size="lg" block loading={m.isPending}>
            {t('nav.register')}
          </Button>
        </form>
        <p style={{ marginTop: 16 }}>
          {t('auth.haveAccount')} <Link to="/login">{t('nav.login')}</Link>
        </p>
      </Card>
    </div>
  );
}
