import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Camera, Clock, Globe, HandCoins, Truck, Wheat, CircleCheck } from 'lucide-react';
import { LANGUAGE_MAP } from '@biosnap/shared';
import { Button, Card, LinkButton, PageHeader } from '@/components/ui';
import { Grid, StatCard } from '@/components/data';
import { Async } from '@/components/feedback';
import { Explain } from '@/components/explain';
import { SpeakButton } from '@/voice/components';
import { useAuth } from '@/lib/auth';
import { useGet } from '@/lib/hooks';
import { date, money, moneyRange } from '@/lib/format';
import { useAutoGuidance } from '@/voice/components';
import { useUi } from '@/lib/ui';
import { ListingCard, useMaterialName } from './shared';
import s from './seller.module.scss';

export default function Dashboard() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const me = useGet<any>('/users/me');
  const district = me.data?.profile?.district ?? '';
  const sum = useGet<any>('/listings/mine/summary');
  const prices = useGet<any[]>(`/prices/current?state=Rajasthan&district=${encodeURIComponent(district)}`, {
    enabled: !me.isLoading,
  });
  const recent = useGet<any>('/listings?limit=3');
  const name = useMaterialName();
  useAutoGuidance('seller.intro');
  const first = user?.name.split(' ')[0] ?? '';
  return (
    <>
      <PageHeader
        title={t('seller.greeting', { name: first })}
        intro={t('seller.intro')}
        introKey="seller.intro"
      />
      <Link to="/seller/scan" className={s.scanHero}>
        <Camera size={56} aria-hidden />
        <span>
          <strong>{t('seller.scanMyWaste')}</strong>
          <small>{t('seller.scanHint')}</small>
        </span>
      </Link>
      <Explain id="scanWaste">
        <span className={s.explainLead}>{t('explain.scanWaste.what')}</span>
      </Explain>

      <Grid min={240}>
        <div>
          <LinkButton to="/seller/listings/new" size="lg" block icon={<Wheat size={22} aria-hidden />}>
            {t('seller.sellMyWaste')}
          </LinkButton>
        </div>
        <div>
          <LinkButton
            to="/seller/pickups"
            size="lg"
            variant="gold"
            block
            icon={<Truck size={22} aria-hidden />}
          >
            {t('seller.requestPickup')}
          </LinkButton>
        </div>
      </Grid>

      <Async q={sum}>
        {(d) => (
          <Grid min={200} dense>
            <StatCard
              tone="gold"
              icon={<HandCoins size={20} aria-hidden />}
              label={t('seller.estEarnings')}
              value={
                d.estimatedEarningsPaise.max
                  ? moneyRange(d.estimatedEarningsPaise.min, d.estimatedEarningsPaise.max)
                  : money(0)
              }
              hint={t('seller.estHint')}
            />
            <StatCard
              icon={<Clock size={20} aria-hidden />}
              label={t('seller.pendingPickups')}
              value={d.pendingPickups}
            />
            <StatCard
              icon={<CircleCheck size={20} aria-hidden />}
              label={t('seller.completedSales')}
              value={d.completedSales}
            />
            <StatCard
              tone="green"
              icon={<HandCoins size={20} aria-hidden />}
              label={t('seller.paymentStatus')}
              value={
                d.paymentPendingPaise
                  ? t('seller.payDue', { amount: money(d.paymentPendingPaise) })
                  : t('seller.payNone')
              }
              hint={t('seller.paidTotal', { amount: money(d.paidPaise) })}
            />
          </Grid>
        )}
      </Async>

      <Card>
        <h2>
          {t('seller.localPrices')}{' '}
          <SpeakButton
            text={(prices.data ?? [])
              .slice(0, 4)
              .map(
                (p) =>
                  `${name(p.category)}: ${money(p.paisePerKg, { maximumFractionDigits: 2 })} ${t('units.perKg')}`,
              )
              .join('. ')}
            size="sm"
          />
        </h2>
        <p className={s.hint}>{t('seller.pricesNote', { district: district || 'Rajasthan' })}</p>
        <Async q={prices}>
          {(rows) => (
            <ul className={s.prices}>
              {rows.map((p) => (
                <li key={p.category}>
                  <span>{name(p.category)}</span>
                  <strong>
                    {money(p.paisePerKg, { maximumFractionDigits: 2 })}
                    <small> {t('units.perKg')}</small>
                  </strong>
                </li>
              ))}
              {rows[0] && (
                <li className={s.updated}>
                  {t('scan.price.updated')}: {date(rows[0].effectiveFrom)}
                </li>
              )}
            </ul>
          )}
        </Async>
      </Card>

      <h2>{t('seller.recent')}</h2>
      <Async q={recent} empty={(d) => !d.length}>
        {(rows: any) => (
          <div className={s.cards}>
            {(Array.isArray(rows) ? rows : []).map((l: any) => (
              <ListingCard key={l._id} l={l} />
            ))}
          </div>
        )}
      </Async>

      <Card className={s.langCard}>
        <Globe aria-hidden />{' '}
        <span>
          {t('seller.language')}: <strong>{LANGUAGE_MAP[i18n.language]?.nativeName}</strong>
        </span>
        <Button variant="secondary" onClick={() => useUi.getState().setLang(true)}>
          {t('lang.change')}
        </Button>
      </Card>
    </>
  );
}
