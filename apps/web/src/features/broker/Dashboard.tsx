import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Banknote,
  Boxes,
  ClipboardList,
  Factory,
  Package,
  Truck,
  Users,
  Wallet,
  Warehouse,
  Tractor,
} from 'lucide-react';
import { Async } from '@/components/feedback';
import { Notice, PageHeader } from '@/components/ui';
import { Grid, StatCard } from '@/components/data';
import { useGet } from '@/lib/hooks';
import { useFeature } from '@/lib/features';
import { money, num, weight } from '@/lib/format';
import { ChartCard, COLORS, rupeeTick } from './shared';
import s from './broker.module.scss';

export default function Dashboard() {
  const { t } = useTranslation();
  const manufacturing = useFeature('manufacturing');
  const q = useGet<any>('/analytics/dashboard');
  const c = useGet<any>('/analytics/charts');
  return (
    <>
      <PageHeader title={t('broker.dash.title')} intro={t('broker.dash.intro')} speak={false} />
      <Notice tone="info">{t('broker.demoData')}</Notice>
      <Async q={q}>
        {(d) => {
          const f = d.finance;
          return (
            <>
              <h2>{t('broker.bulk.title')}</h2>
              <Grid min={190} dense>
                <StatCard
                  icon={<ClipboardList size={20} aria-hidden />}
                  tone={d.bulkOrders.awaitingAction ? 'gold' : undefined}
                  label={t('broker.bulk.awaiting')}
                  value={d.bulkOrders.awaitingAction}
                  hint={t('broker.bulk.awaitingHint')}
                />
                <StatCard
                  icon={<Package size={20} aria-hidden />}
                  label={t('broker.bulk.quoted')}
                  value={d.bulkOrders.quoted}
                />
                <StatCard
                  icon={<Truck size={20} aria-hidden />}
                  label={t('broker.bulk.sourcing')}
                  value={d.bulkOrders.sourcing}
                />
                <StatCard
                  icon={<Boxes size={20} aria-hidden />}
                  label={t('broker.bulk.ready')}
                  value={d.bulkOrders.ready}
                />
                <StatCard
                  icon={<Warehouse size={20} aria-hidden />}
                  tone={d.bulkOrders.shortfallKg ? 'gold' : undefined}
                  label={t('broker.bulk.shortfall')}
                  value={weight(d.bulkOrders.shortfallKg)}
                  hint={t('broker.bulk.shortfallHint')}
                />
              </Grid>
              <p className={s.note}>
                <Link to="/broker/bulk-orders">{t('broker.bulk.openQueue')}</Link>
              </p>
              <h2>{t('broker.ops.title')}</h2>
              <p className={s.note}>{t('broker.ops.intro')}</p>
              <ol className={s.pipeline} aria-label={t('broker.ops.title')}>
                {[
                  [
                    'collection',
                    Truck,
                    d.operations.collectedKg,
                    t('broker.ops.collectionHint', { n: d.completedPickups }),
                  ],
                  [
                    'segregation',
                    Boxes,
                    d.operations.atHubKg,
                    t('broker.ops.segregationHint', { n: d.operations.lots }),
                  ],
                  [
                    'aggregation',
                    Warehouse,
                    d.operations.storedKg,
                    t('broker.ops.aggregationHint', { kg: weight(d.operations.reservedKg) }),
                  ],
                  [
                    'storage',
                    Package,
                    d.operations.storedKg - d.operations.reservedKg,
                    t('broker.ops.storageHint'),
                  ],
                  [
                    'resale',
                    Banknote,
                    d.operations.soldKg,
                    t('broker.ops.resaleHint', { n: d.activeOrders }),
                  ],
                ].map(([k, Icon, kg, hint]: any) => (
                  <li key={k}>
                    <Icon size={22} aria-hidden />
                    <strong>{t(`broker.ops.${k}`)}</strong>
                    <span className={s.pipeKg}>{weight(kg)}</span>
                    <small>{hint}</small>
                  </li>
                ))}
              </ol>
              <h2>{t('broker.ops.gradesTitle')}</h2>
              <Grid min={190}>
                {d.operations.byGrade.map((g: any) => (
                  <StatCard
                    key={g.grade}
                    icon={<Warehouse size={20} aria-hidden />}
                    label={t('broker.ops.grade', { grade: g.grade })}
                    value={weight(g.kg)}
                    hint={t('broker.dash.reserved', { kg: weight(g.reservedKg) })}
                  />
                ))}
              </Grid>
              <h2>{t('broker.dash.supply')}</h2>
              <Grid min={190} dense>
                <StatCard
                  icon={<Tractor size={20} aria-hidden />}
                  label={t('broker.dash.farmers')}
                  value={num(d.farmers, 0)}
                />
                <StatCard
                  icon={<Users size={20} aria-hidden />}
                  label={t('broker.dash.buyers')}
                  value={num(d.buyers, 0)}
                />
                <StatCard
                  icon={<ClipboardList size={20} aria-hidden />}
                  label={t('broker.dash.activeListings')}
                  value={d.activeListings}
                />
                <StatCard
                  icon={<Truck size={20} aria-hidden />}
                  label={t('broker.dash.pendingPickups')}
                  value={d.pendingPickups}
                />
                <StatCard
                  icon={<Package size={20} aria-hidden />}
                  label={t('broker.dash.activeOrders')}
                  value={d.activeOrders}
                />
              </Grid>
              {manufacturing && (
                <>
                  <h2>{t('broker.dash.stock')}</h2>
                  <Grid min={190} dense>
                    <StatCard
                      icon={<Factory size={20} aria-hidden />}
                      label={t('broker.dash.processed')}
                      value={weight(d.processedInventoryKg)}
                      hint={t('broker.dash.reserved', { kg: weight(d.processedReservedKg) })}
                    />
                  </Grid>
                </>
              )}
              <h2>{t('broker.dash.money')}</h2>
              <Grid min={190} dense>
                <StatCard
                  tone="green"
                  icon={<Banknote size={20} aria-hidden />}
                  label={t('broker.fin.revenue')}
                  value={money(f.revenuePaise)}
                  hint={t('broker.fin.revenueHint')}
                />
                <StatCard
                  icon={<Wallet size={20} aria-hidden />}
                  label={t('broker.fin.procurement')}
                  value={money(f.procurementPaise)}
                  hint={t('broker.fin.procHint')}
                />
                <StatCard
                  icon={<Truck size={20} aria-hidden />}
                  label={t('broker.fin.logistics')}
                  value={money(f.pickupLogisticsPaise + f.deliveryLogisticsPaise)}
                />
                {manufacturing && (
                  <StatCard
                    icon={<Factory size={20} aria-hidden />}
                    label={t('broker.fin.processing')}
                    value={money(f.processingPaise + f.otherDirectPaise)}
                  />
                )}
                <StatCard
                  tone="gold"
                  icon={<Boxes size={20} aria-hidden />}
                  label={t('broker.fin.contribution')}
                  value={money(f.grossContributionPaise)}
                  hint={`${f.grossContributionMarginPct}% · ${t('broker.fin.notProfit')}`}
                />
                <StatCard
                  icon={<Tractor size={20} aria-hidden />}
                  label={t('broker.dash.farmerEarnings')}
                  value={money(d.farmerEarningsPaise)}
                />
              </Grid>
              <p className={s.note}>
                {t('broker.fin.definition')} <Link to="/broker/finance">{t('broker.fin.details')}</Link>
              </p>
            </>
          );
        }}
      </Async>
      <Async q={c}>
        {(d) => (
          <div className={s.chartGrid}>
            <ChartCard title={t('broker.charts.procVsSales')} note={t('broker.charts.fromRecords')}>
              <ResponsiveContainer>
                <BarChart
                  data={d.monthly.map((m: any) => ({
                    ...m,
                    proc: m.procurementPaise / 100,
                    rev: m.revenuePaise / 100,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" />
                  <YAxis tickFormatter={rupeeTick} width={60} />
                  <Tooltip formatter={(v: number) => money(v * 100)} />
                  <Legend />
                  <Bar
                    dataKey="proc"
                    name={t('broker.charts.procurement')}
                    fill={COLORS[1]}
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar dataKey="rev" name={t('broker.fin.revenue')} fill={COLORS[2]} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title={t('broker.charts.revVsCost')} note={t('broker.charts.cogsNote')}>
              <ResponsiveContainer>
                <LineChart
                  data={d.monthly.map((m: any) => ({
                    month: m.month,
                    rev: m.revenuePaise / 100,
                    cost: m.directCostPaise / 100,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" />
                  <YAxis tickFormatter={rupeeTick} width={60} />
                  <Tooltip formatter={(v: number) => money(v * 100)} />
                  <Legend />
                  <Line dataKey="rev" name={t('broker.fin.revenue')} stroke={COLORS[2]} strokeWidth={3} dot />
                  <Line
                    dataKey="cost"
                    name={t('broker.charts.directCost')}
                    stroke={COLORS[0]}
                    strokeWidth={3}
                    strokeDasharray="6 3"
                    dot
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        )}
      </Async>
    </>
  );
}
