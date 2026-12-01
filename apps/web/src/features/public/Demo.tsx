import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Factory, ShieldCheck, Tractor } from 'lucide-react';
import type { Role } from '@biosnap/shared';
import { api } from '@/lib/api';
import { homeFor, useAuth, type Me } from '@/lib/auth';
import { Button, Card, Notice } from '@/components/ui';
import { setAppLanguage } from '@/i18n';
import { useErrorText } from '@/lib/hooks';
import { SpeakButton } from '@/voice/components';
import s from './public.module.scss';

const SCENES = [
  { n: 1, role: 'seller', to: '/seller/dashboard', lang: 'hi' },
  { n: 2, role: 'seller', to: '/seller/scan' },
  { n: 3, role: 'seller', to: '/seller/listings/new' },
  { n: 4, role: 'broker', to: '/broker/listings?status=SUBMITTED' },
  { n: 5, role: 'broker', to: '/broker/processing-batches' },
  { n: 6, role: 'consumer', to: '/consumer/marketplace?type=PELLET' },
  { n: 7, role: 'broker', to: '/broker/dashboard' },
] as const;
const ROLES: [Role, typeof Tractor][] = [
  ['seller', Tractor],
  ['consumer', Factory],
  ['broker', ShieldCheck],
];

/** One-click role entry + guided pitch walkthrough. Only works when the server runs with DEMO_MODE=true. */
export default function Demo() {
  const { t } = useTranslation();
  const { user, signIn } = useAuth();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const errText = useErrorText();
  const cfg = useQuery({
    queryKey: ['auth-config'],
    queryFn: () => api.get<{ demoMode: boolean }>('/auth/config'),
  });
  const enter = useMutation({
    mutationFn: async ({ role, to, lang }: { role: Role; to?: string; lang?: string }) => {
      const u = user?.role === role ? user : await api.post<Me>('/auth/demo-login', { role });
      return { u, to: to ?? homeFor(role), lang };
    },
    onSuccess: async ({ u, to, lang }) => {
      if (u !== user) signIn(u);
      if (lang) await setAppLanguage(lang); // scene 1 demonstrates a regional-language farmer experience
      nav(to);
    },
  });
  useEffect(() => {
    if (sp.get('goto') === 'scan' && cfg.data?.demoMode && !enter.isPending && !enter.isSuccess)
      enter.mutate({ role: 'seller', to: '/seller/scan' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg.data?.demoMode]);

  return (
    <div className={s.prose} style={{ maxWidth: 960 }}>
      <h1>
        {t('demo.title')} <SpeakButton k="demo.intro" size="sm" />
      </h1>
      <p>{t('demo.intro')}</p>
      <Notice tone="warn">{t('demo.dataNote')}</Notice>
      {cfg.data && !cfg.data.demoMode && <Notice tone="bad">{t('demo.disabled')}</Notice>}
      {enter.error && <Notice tone="bad">{errText(enter.error)}</Notice>}
      <div className={s.demoGrid}>
        {ROLES.map(([role, Icon]) => (
          <Card key={role}>
            <Icon size={32} color="var(--green)" aria-hidden />
            <h2>{t(`demo.as.${role}`)}</h2>
            <p>{t(`demo.asText.${role}`)}</p>
            <Button
              block
              size="lg"
              loading={enter.isPending && enter.variables?.role === role}
              disabled={cfg.data?.demoMode === false}
              onClick={() => enter.mutate({ role })}
            >
              {t('demo.enter')}
            </Button>
          </Card>
        ))}
      </div>
      <h2>{t('demo.guideTitle')}</h2>
      <p>{t('demo.guideText')}</p>
      {SCENES.map((sc) => (
        <div key={sc.n} className={s.scene}>
          <h3>
            {sc.n}. {t(`demo.scenes.${sc.n}.title`)}
          </h3>
          <p>{t(`demo.scenes.${sc.n}.text`)}</p>
          <div className={s.row}>
            <Button
              variant="secondary"
              disabled={cfg.data?.demoMode === false}
              onClick={() =>
                enter.mutate({ role: sc.role, to: sc.to, lang: 'lang' in sc ? sc.lang : undefined })
              }
            >
              {t('demo.go', { role: t(`demo.roleName.${sc.role}`) })}
            </Button>
            <SpeakButton k={`demo.scenes.${sc.n}.text`} size="sm" />
          </div>
        </div>
      ))}
    </div>
  );
}
