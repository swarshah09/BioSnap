import { useTranslation } from 'react-i18next';
import { Async } from '@/components/feedback';
import { Notice, PageHeader } from '@/components/ui';
import { DL, Grid, StatCard } from '@/components/data';
import { useGet } from '@/lib/hooks';
import { useFeatures } from '@/lib/features';
import { money, num, weight } from '@/lib/format';

export default function Impact() {
  const { t } = useTranslation();
  const { flags } = useFeatures();
  const q = useGet<any>('/analytics/impact');
  return (
    <>
      <PageHeader title={t('broker.nav.impact')} intro={t('broker.impactIntro')} speak={false} />
      <Async q={q}>
        {(d) => (
          <>
            <h2>{t('impact.recorded')}</h2>
            <Grid min={200} dense>
              <StatCard label={t('impact.farmers')} value={num(d.verified.farmers, 0)} />
              <StatCard
                tone="gold"
                label={t('impact.earnings')}
                value={money(d.verified.farmerEarningsPaise)}
              />
              <StatCard label={t('impact.collected')} value={weight(d.verified.residueCollectedKg)} />
              <StatCard label={t('impact.collections')} value={num(d.verified.completedCollections, 0)} />
              {flags.manufacturing ? (
                <StatCard label={t('impact.processed')} value={weight(d.verified.biomassProcessedKg)} />
              ) : (
                <StatCard label={t('impact.wasteSold')} value={weight(d.verified.wasteSoldKg)} />
              )}
              <StatCard label={t('impact.buyers')} value={num(d.verified.industrialBuyersServed, 0)} />
            </Grid>
            <h2>{t('impact.modelled')}</h2>
            <Notice tone="warn">{t('impact.modelledNote')}</Notice>
            <Grid min={220} dense>
              <StatCard
                label={t('impact.burnAvoided')}
                value={weight(d.modelled.residueBurningAvoidedKg)}
                hint={t('impact.modelledTag')}
              />
              <StatCard
                label={t('impact.co2Burn')}
                value={`${num(d.modelled.emissionsAvoidedKgCo2e, 0)} kg CO₂e`}
                hint={t('impact.modelledTag')}
              />
              {flags.processedFuelSales && (
                <>
                  <StatCard
                    label={t('impact.coal')}
                    value={weight(d.modelled.fossilFuelDisplacedKgCoal)}
                    hint={t('impact.modelledTag')}
                  />
                  <StatCard
                    label={t('impact.co2Coal')}
                    value={`${num(d.modelled.fuelEmissionsAvoidedKgCo2e, 0)} kg CO₂e`}
                    hint={t('impact.modelledTag')}
                  />
                </>
              )}
            </Grid>
            <h2>{t('impact.assumptions')}</h2>
            <DL
              items={[
                [t('impact.a.burnShare'), `${d.assumptions.burnAvoidedShare * 100}%`],
                [t('impact.a.co2Burn'), `${num(d.assumptions.co2ePerTonneResidueBurnedKg, 0)} kg CO₂e / t`],
                ...(flags.processedFuelSales
                  ? ([
                      [t('impact.a.coalRatio'), `${d.assumptions.coalDisplacementRatio} t / t`],
                      [t('impact.a.co2Coal'), `${num(d.assumptions.co2ePerTonneCoalKg, 0)} kg CO₂e / t`],
                    ] as [string, string][])
                  : []),
              ]}
            />
            <p>{d.disclaimer}</p>
          </>
        )}
      </Async>
    </>
  );
}
