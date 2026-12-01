import { useTranslation } from 'react-i18next';
import { ArrowRight } from 'lucide-react';
import { LinkButton } from '@/components/ui';
import s from './public.module.scss';

const CHAIN = [
  'farmer',
  'scan',
  'price',
  'listing',
  'approval',
  'pickup',
  'weight',
  'payment',
  'hub',
  'fuel',
  'buyer',
] as const;

export default function HowItWorks() {
  const { t } = useTranslation();
  return (
    <div className={s.prose} style={{ maxWidth: 900 }}>
      <h1>{t('how.title')}</h1>
      <p>{t('how.intro')}</p>
      <ol className={s.steps} style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))' }}>
        {CHAIN.map((k, i) => (
          <li key={k}>
            <span className={s.num}>{i + 1}</span>
            <h3>{t(`how.chain.${k}.title`)}</h3>
            <p>{t(`how.chain.${k}.text`)}</p>
          </li>
        ))}
      </ol>
      <h2>{t('how.aiTitle')}</h2>
      <ul>
        {(t('how.ai', { returnObjects: true }) as string[]).map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <LinkButton to="/demo" size="lg" icon={<ArrowRight size={20} aria-hidden />}>
        {t('how.cta')}
      </LinkButton>
    </div>
  );
}
