import { useTranslation } from 'react-i18next';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Async } from '@/components/feedback';
import { Notice, PageHeader } from '@/components/ui';
import { Grid, StatCard } from '@/components/data';
import { useGet } from '@/lib/hooks';
import { money, num } from '@/lib/format';
import { ChartCard, COLORS, rupeeTick } from './shared';
import s from './broker.module.scss';

export default function Analytics() {
  const { t } = useTranslation();
  const q = useGet<any>('/analytics/charts');
  return (
    <>
      <PageHeader title={t('broker.nav.analytics')} intro={t('broker.analyticsIntro')} speak={false} />
      <Notice tone="info">{t('broker.charts.fromRecords')}</Notice>
      <Async q={q}>
        {(d) => (
          <>
            <Grid min={220} dense>
              <StatCard
                tone="green"
                label={t('broker.charts.completionRate')}
                value={`${d.pickupCompletionRatePct}%`}
              />
              <StatCard
                label={t('broker.charts.aiAvg')}
                value={`${d.aiAccuracy.averageAccuracyPct}%`}
                hint={t('broker.charts.aiSample', { n: d.aiAccuracy.sample })}
              />
              <StatCard
                label={t('broker.charts.aiRange')}
                value={`${d.aiAccuracy.withinRangePct}%`}
                hint={t('broker.charts.aiRangeHint')}
              />
            </Grid>
            <div className={s.chartGrid}>
              <ChartCard title={t('broker.charts.monthlyProc')}>
                <ResponsiveContainer>
                  <BarChart data={d.monthly}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" />
                    <YAxis width={50} />
                    <Tooltip formatter={(v: number) => `${num(v, 0)} kg`} />
                    <Bar dataKey="procuredKg" name="kg" fill={COLORS[1]} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
              <ChartCard title={t('broker.charts.monthlySales')}>
                <ResponsiveContainer>
                  <BarChart data={d.monthly.map((m: any) => ({ month: m.month, v: m.revenuePaise / 100 }))}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" />
                    <YAxis tickFormatter={rupeeTick} width={60} />
                    <Tooltip formatter={(v: number) => money(v * 100)} />
                    <Bar dataKey="v" fill={COLORS[2]} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
              <ChartCard title={t('broker.charts.category')} note={t('broker.charts.categoryNote')}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={d.categoryDistribution.map((c: any) => ({
                        name: t(`biomass.${c.category}`),
                        value: c.kg,
                      }))}
                      dataKey="value"
                      nameKey="name"
                      outerRadius={90}
                      label={(e) => `${Math.round((e.percent ?? 0) * 100)}%`}
                    >
                      {d.categoryDistribution.map((_: any, i: number) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => `${num(v, 0)} kg`} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </ChartCard>
              <ChartCard title={t('broker.charts.regional')}>
                <ResponsiveContainer>
                  <BarChart data={d.regionalSupply} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" />
                    <YAxis type="category" dataKey="district" width={90} />
                    <Tooltip formatter={(v: number) => `${num(v, 0)} kg`} />
                    <Bar dataKey="kg" fill={COLORS[0]} radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
              <ChartCard title={t('broker.charts.pickupStatus')}>
                <ResponsiveContainer>
                  <BarChart
                    data={d.pickupStatus.map((p: any) => ({
                      ...p,
                      name: t(`pickupFlow.${p.status}`, { defaultValue: p.status }),
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="name"
                      interval={0}
                      angle={-25}
                      textAnchor="end"
                      height={70}
                      tick={{ fontSize: 11 }}
                    />
                    <YAxis allowDecimals={false} width={30} />
                    <Tooltip />
                    <Bar dataKey="count" fill={COLORS[4]} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
              <ChartCard title={t('broker.charts.aiAccuracy')} note={t('broker.charts.aiNote')}>
                <ResponsiveContainer>
                  <BarChart data={d.aiAccuracy.points}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="code" tick={{ fontSize: 10 }} />
                    <YAxis width={50} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="estimatedKg" name={t('broker.aiEstimate')} fill={COLORS[2]} />
                    <Bar dataKey="verifiedKg" name={t('broker.verifiedKg')} fill={COLORS[0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>
          </>
        )}
      </Async>
    </>
  );
}
