import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Async } from '@/components/feedback';
import { Card, Notice, PageHeader } from '@/components/ui';
import { DL, Grid, StatCard } from '@/components/data';
import { useGet } from '@/lib/hooks';
import { useFeature } from '@/lib/features';
import { money } from '@/lib/format';
import { ChartCard, COLORS, rupeeTick } from './shared';
import s from './broker.module.scss';

export default function Finance() {
  const { t } = useTranslation();
  const q = useGet<any>('/analytics/finance');
  const c = useGet<any>('/analytics/charts');
  const manufacturing = useFeature('manufacturing');
  return (
    <>
      <PageHeader title={t('broker.nav.finance')} intro={t('broker.financeIntro')} speak={false} />
      <Notice tone="warn">{t('broker.fin.notProfitLong')}</Notice>
      <Async q={q}>
        {(f) => (
          <>
            <Grid min={220} dense>
              <StatCard
                tone="green"
                label={t('broker.fin.revenue')}
                value={money(f.revenuePaise)}
                hint={t('broker.fin.revenueHint')}
              />
              <StatCard
                label={t('broker.fin.receivables')}
                value={money(f.receivablesPaise)}
                hint={t('broker.fin.recvHint')}
              />
              <StatCard
                label={t('broker.fin.farmerPaid')}
                value={money(f.farmerPaidPaise)}
                hint={t('broker.fin.payable', { amount: money(f.farmerPayablePaise) })}
              />
              <StatCard
                label={t('broker.fin.inventoryCost')}
                value={money(f.inventoryValuePaise)}
                hint={t('broker.fin.invHint')}
              />
              <StatCard
                label={t('broker.fin.directCosts')}
                value={money(f.directOperatingCostPaise)}
                hint={t('broker.fin.directHint')}
              />
              <StatCard
                tone="gold"
                label={t('broker.fin.contribution')}
                value={money(f.grossContributionPaise)}
                hint={`${f.grossContributionMarginPct}% ${t('broker.fin.margin')}`}
              />
            </Grid>
            <div className={s.split}>
              <Card>
                <h2>{t('broker.fin.directBreakdown')}</h2>
                <DL
                  items={[
                    [t('broker.fin.procurement'), money(f.procurementPaise)],
                    [t('broker.fin.pickupLogistics'), money(f.pickupLogisticsPaise)],
                    [t('broker.fin.deliveryLogistics'), money(f.deliveryLogisticsPaise)],
                    ...(manufacturing
                      ? ([
                          [t('broker.fin.processing'), money(f.processingPaise)],
                          [t('broker.fin.other'), money(f.otherDirectPaise)],
                        ] as [string, string][])
                      : []),
                    [
                      t('broker.fin.directCosts'),
                      <strong key="d">{money(f.directOperatingCostPaise)}</strong>,
                    ],
                  ]}
                />
              </Card>
              <Card>
                <h2>{t('broker.fin.contribBreakdown')}</h2>
                <DL
                  items={[
                    [t('broker.fin.revenue'), money(f.revenuePaise)],
                    [t('broker.fin.cogs'), `− ${money(f.cogsPaise)}`],
                    [t('broker.fin.deliveryLogistics'), `− ${money(f.deliveryLogisticsPaise)}`],
                    [
                      t('broker.fin.contribution'),
                      <strong key="c">{money(f.grossContributionPaise)}</strong>,
                    ],
                    [t('broker.fin.margin'), `${f.grossContributionMarginPct}%`],
                  ]}
                />
                <p className={s.note}>{t('broker.fin.definition')}</p>
              </Card>
            </div>
          </>
        )}
      </Async>
      <Async q={c}>
        {(d) => (
          <ChartCard title={t('broker.charts.revVsCost')} note={t('broker.charts.cogsNote')}>
            <ResponsiveContainer>
              <BarChart
                data={d.monthly.map((m: any) => ({
                  month: m.month,
                  rev: m.revenuePaise / 100,
                  cost: m.directCostPaise / 100,
                  proc: m.processingPaise / 100,
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" />
                <YAxis tickFormatter={rupeeTick} width={60} />
                <Tooltip formatter={(v: number) => money(v * 100)} />
                <Legend />
                <Bar dataKey="rev" name={t('broker.fin.revenue')} fill={COLORS[2]} radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="cost"
                  name={t('broker.charts.directCost')}
                  fill={COLORS[0]}
                  radius={[4, 4, 0, 0]}
                />
                {manufacturing && (
                  <Bar
                    dataKey="proc"
                    name={t('broker.fin.processing')}
                    fill={COLORS[3]}
                    radius={[4, 4, 0, 0]}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        )}
      </Async>
    </>
  );
}
