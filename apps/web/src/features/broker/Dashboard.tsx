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
  Wheat,
  Warehouse,
  Tractor,
} from 'lucide-react';
import { Async } from '@/components/feedback';
import { Notice, PageHeader } from '@/components/ui';
import { Grid, StatCard } from '@/components/data';
import { useGet } from '@/lib/hooks';
import { money, num, weight } from '@/lib/format';
import { ChartCard, COLORS, rupeeTick } from './shared';
import s from './broker.module.scss';

export default function Dashboard() {
  const { t } = useTranslation();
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
              <h2>{t('broker.dash.supply')}</h2>
              <Grid min={190}>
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
                  icon={<Wheat size={20} aria-hidden />}
                  label={t('broker.dash.collected')}
                  value={weight(d.totalCollectedKg)}
                />
                <StatCard
                  icon={<Truck size={20} aria-hidden />}
                  label={t('broker.dash.pendingPickups')}
                  value={d.pendingPickups}
                />
                <StatCard
                  icon={<Truck size={20} aria-hidden />}
                  label={t('broker.dash.completedPickups')}
                  value={d.completedPickups}
                />
              </Grid>
              <h2>{t('broker.dash.stock')}</h2>
              <Grid min={190}>
                <StatCard
                  icon={<Warehouse size={20} aria-hidden />}
                  label={t('broker.dash.raw')}
                  value={weight(d.rawInventoryKg)}
                  hint={t('broker.dash.rawHint')}
                />
                <StatCard
                  icon={<Factory size={20} aria-hidden />}
                  label={t('broker.dash.processed')}
                  value={weight(d.processedInventoryKg)}
                  hint={t('broker.dash.reserved', { kg: weight(d.processedReservedKg) })}
                />
                <StatCard
                  icon={<Package size={20} aria-hidden />}
                  label={t('broker.dash.activeOrders')}
                  value={d.activeOrders}
                />
              </Grid>
              <h2>{t('broker.dash.money')}</h2>
              <Grid min={190}>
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
                <StatCard
                  icon={<Factory size={20} aria-hidden />}
                  label={t('broker.fin.processing')}
                  value={money(f.processingPaise + f.otherDirectPaise)}
                />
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
