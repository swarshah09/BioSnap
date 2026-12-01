import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { SkeletonCards } from '@/components/feedback';
import s from './public.module.scss';

const Coverage = lazy(() => import('./Coverage'));

export default function About() {
  const { t } = useTranslation();
  const list = (k: string) => t(k, { returnObjects: true }) as string[];
  return (
    <div className={s.prose}>
      <h1>{t('about.title')}</h1>
      <p>{t('about.mission')}</p>
      <h2>{t('about.honestyTitle')}</h2>
      <ul>
        {list('about.honesty').map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <h2 id="contact">{t('footer.contact')}</h2>
      <p>{t('about.contact')}</p>
      <h2 id="privacy">{t('footer.privacy')}</h2>
      <p>{t('about.placeholder')}</p>
      <h2 id="terms">{t('footer.terms')}</h2>
      <p>{t('about.placeholder')}</p>
      <h2>{t('about.coverageTitle')}</h2>
      <p>{t('about.coverageText')}</p>
      <Suspense fallback={<SkeletonCards n={1} />}>
        <Coverage />
      </Suspense>
    </div>
  );
}
