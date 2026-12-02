import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Camera,
  Calculator,
  Truck,
  Boxes,
  Tractor,
  Factory,
  Building2,
  Leaf,
  Brain,
  Ruler,
  Receipt,
  Network,
  Languages,
  ShieldAlert,
  Route,
  TrendingDown,
  Wind,
  Sprout,
} from 'lucide-react';
import { LinkButton, Notice } from '@/components/ui';
import { Grid, StatCard } from '@/components/data';
import { SpeakButton } from '@/voice/components';
import { useGet } from '@/lib/hooks';
import { money, num, weight } from '@/lib/format';
import { Reveal } from './Reveal';
import s from './public.module.scss';

const STEPS = [
  [Camera, 'snap'],
  [Calculator, 'price'],
  [Truck, 'pickup'],
  [Boxes, 'convert'],
] as const;
const PROBLEMS = [
  [ShieldAlert, 'access'],
  [Route, 'transport'],
  [Wind, 'burning'],
  [TrendingDown, 'procurement'],
] as const;
const WHO = [
  [Tractor, 'farmers'],
  [Factory, 'buyers'],
  [Building2, 'partners'],
  [Leaf, 'biosnap'],
] as const;
const TECH = [
  [Brain, 'ai'],
  [Ruler, 'qty'],
  [Receipt, 'pricing'],
  [Network, 'chain'],
  [Languages, 'voice'],
] as const;

export default function Landing() {
  const { t } = useTranslation();
  const impact = useGet<any>('/analytics/public-impact');
  const v = impact.data?.verified;
  return (
    <>
      <section className={s.hero}>
        <div className={s.heroInner}>
          <div>
            <p className={s.eyebrow}>
              <Sprout size={16} aria-hidden /> {t('brand.tagline')}
            </p>
            <h1>{t('landing.hero.title')}</h1>
            <p className={s.lead}>{t('landing.hero.text')}</p>
            <div className={s.ctas}>
              <LinkButton to="/select-role" size="lg" variant="gold">
                {t('landing.hero.sell')}
              </LinkButton>
              <LinkButton to="/consumer/orders/new" size="lg" variant="secondary" className={s.onDark}>
                {t('landing.hero.market')}
              </LinkButton>
              <LinkButton
                to="/demo?goto=scan"
                size="lg"
                variant="secondary"
                className={s.onDark}
                icon={<Camera size={20} aria-hidden />}
              >
                {t('landing.hero.scan')}
              </LinkButton>
            </div>
            <div className={s.heroSpeak}>
              <SpeakButton k="landing.hero.text" /> <span>{t('landing.hero.listen')}</span>
            </div>
          </div>
          <img className={s.heroImg} src="/hero.jpg" alt={t('landing.hero.alt')} width={960} height={640} />
        </div>
      </section>

      <section className={s.section} aria-labelledby="problem">
        <div className={s.wrap}>
          <h2 id="problem">{t('landing.problem.title')}</h2>
          <p className={s.sub}>{t('landing.problem.sub')}</p>
          <Grid min={240}>
            {PROBLEMS.map(([Icon, k], i) => (
              <Reveal key={k} delay={i * 0.05}>
                <div className={s.tile}>
                  <Icon aria-hidden />
                  <h3>{t(`landing.problem.${k}.title`)}</h3>
                  <p>{t(`landing.problem.${k}.text`)}</p>
                </div>
              </Reveal>
            ))}
          </Grid>
        </div>
      </section>

      <section className={`${s.section} ${s.alt}`} aria-labelledby="how">
        <div className={s.wrap}>
          <h2 id="how">{t('landing.how.title')}</h2>
          <ol className={s.steps}>
            {STEPS.map(([Icon, k], i) => (
              <Reveal key={k} delay={i * 0.06}>
                <li>
                  <span className={s.num}>{i + 1}</span>
                  <Icon aria-hidden />
                  <h3>{t(`landing.how.${k}.title`)}</h3>
                  <p>{t(`landing.how.${k}.text`)}</p>
                </li>
              </Reveal>
            ))}
          </ol>
          <p>
            <Link to="/how-it-works">{t('landing.how.more')}</Link>
          </p>
        </div>
      </section>

      <section className={s.section} aria-labelledby="who">
        <div className={s.wrap}>
          <h2 id="who">{t('landing.who.title')}</h2>
          <Grid min={240}>
            {WHO.map(([Icon, k]) => (
              <div key={k} className={s.tile}>
                <Icon aria-hidden />
                <h3>{t(`landing.who.${k}.title`)}</h3>
                <p>{t(`landing.who.${k}.text`)}</p>
              </div>
            ))}
          </Grid>
        </div>
      </section>

      <section className={`${s.section} ${s.alt}`} aria-labelledby="tech">
        <div className={s.wrap}>
          <h2 id="tech">{t('landing.tech.title')}</h2>
          <Grid min={200}>
            {TECH.map(([Icon, k]) => (
              <div key={k} className={s.tile}>
                <Icon aria-hidden />
                <h3>{t(`landing.tech.${k}.title`)}</h3>
                <p>{t(`landing.tech.${k}.text`)}</p>
              </div>
            ))}
          </Grid>
          <Notice tone="info">{t('landing.tech.honest')}</Notice>
        </div>
      </section>

      <section className={s.section} aria-labelledby="impact">
        <div className={s.wrap}>
          <h2 id="impact">{t('landing.impact.title')}</h2>
          <Notice tone="warn">{t('landing.impact.demoLabel')}</Notice>
          {v && (
            <Grid min={200} dense>
              <StatCard
                label={t('impact.farmers')}
                value={num(v.farmers, 0)}
                icon={<Tractor size={20} aria-hidden />}
              />
              <StatCard label={t('impact.earnings')} value={money(v.farmerEarningsPaise)} tone="gold" />
              <StatCard
                label={t('impact.collected')}
                value={weight(v.residueCollectedKg)}
                icon={<Leaf size={20} aria-hidden />}
              />
              <StatCard
                label={t('impact.buyers')}
                value={num(v.industrialBuyersServed, 0)}
                icon={<Factory size={20} aria-hidden />}
              />
            </Grid>
          )}
          <p>
            <Link to="/impact">{t('landing.impact.more')}</Link>
          </p>
        </div>
      </section>
    </>
  );
}
