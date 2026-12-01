import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { homeFor, useAuth, type Me } from '@/lib/auth';
import { loginSchema } from '@/lib/schemas';
import { Button, Card, Notice } from '@/components/ui';
import { TextField } from '@/components/forms';
import { useErrorText } from '@/lib/hooks';
import { SpeakButton } from '@/voice/components';
import s from './public.module.scss';

export default function Login() {
  const { t } = useTranslation();
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const errText = useErrorText();
  const cfg = useQuery({
    queryKey: ['auth-config'],
    queryFn: () => api.get<{ demoMode: boolean }>('/auth/config'),
  });
  const f = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });
  const m = useMutation({
    mutationFn: (v: { email: string; password: string }) => api.post<Me>('/auth/login', v),
    onSuccess: (u) => {
      signIn(u);
      nav(sp.get('next') || homeFor(u.role), { replace: true });
    },
  });
  return (
    <div className={s.authCard}>
      <Card>
        <h1>
          {t('auth.loginTitle')} <SpeakButton k="auth.loginTitle" size="sm" />
        </h1>
        <form onSubmit={f.handleSubmit((v) => m.mutate(v))} noValidate>
          <TextField
            label={t('auth.email')}
            type="email"
            autoComplete="email"
            error={f.formState.errors.email?.message}
            {...f.register('email')}
          />
          <TextField
            label={t('auth.password')}
            type="password"
            autoComplete="current-password"
            error={f.formState.errors.password?.message}
            {...f.register('password')}
          />
          {m.error && <Notice tone="bad">{errText(m.error)}</Notice>}
          <Button type="submit" size="lg" block loading={m.isPending}>
            {t('nav.login')}
          </Button>
        </form>
        <p style={{ marginTop: 16 }}>
          {t('auth.noAccount')} <Link to="/register">{t('nav.register')}</Link>
        </p>
        {cfg.data?.demoMode && (
          <Notice tone="info">
            {t('auth.demoHint')} <Link to="/demo">{t('nav.demo')}</Link>
          </Notice>
        )}
      </Card>
    </div>
  );
}
