import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Factory, ShieldCheck, Tractor } from 'lucide-react';
import type { Role } from '@biosnap/shared';
import { homeFor } from '@/lib/auth';
import { Button, Card, Notice } from '@/components/ui';
import { setAppLanguage } from '@/i18n';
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

/** One-click app entry + guided pitch walkthrough. There is no sign-in for now: each app opens as its demo user. */
export default function Demo() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const go = async (to: string, lang?: string) => {
    if (lang) await setAppLanguage(lang); // scene 1 demonstrates a regional-language farmer experience
    nav(to);
  };
  useEffect(() => {
    if (sp.get('goto') === 'scan') nav('/seller/scan', { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={s.prose} style={{ maxWidth: 960 }}>
      <h1>
        {t('demo.title')} <SpeakButton k="demo.intro" size="sm" />
      </h1>
      <p>{t('demo.intro')}</p>
      <Notice tone="warn">{t('demo.dataNote')}</Notice>
      <div className={s.demoGrid}>
        {ROLES.map(([role, Icon]) => (
          <Card key={role}>
            <Icon size={32} color="var(--green)" aria-hidden />
            <h2>{t(`demo.as.${role}`)}</h2>
            <p>{t(`demo.asText.${role}`)}</p>
            <Button
              block
              size="lg"
              onClick={() => go(homeFor(role))}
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
              onClick={() => go(sc.to, 'lang' in sc ? sc.lang : undefined)}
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
