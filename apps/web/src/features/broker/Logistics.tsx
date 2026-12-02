import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Async } from '@/components/feedback';
import { Card, Notice, PageHeader } from '@/components/ui';
import { DataTable, Grid, StatCard } from '@/components/data';
import { MapView, type MapPoint } from '@/components/MapView';
import { useGet, useList } from '@/lib/hooks';
import { money, weight } from '@/lib/format';
import s from './broker.module.scss';

const STATUS_COLOR: Record<string, string> = {
  REQUESTED: '#D5A548',
  UNDER_REVIEW: '#D5A548',
  CONFIRMED: '#4F6D7A',
  VEHICLE_ASSIGNED: '#4F6D7A',
  ON_THE_WAY: '#27865A',
  COLLECTED: '#27865A',
  WEIGHT_VERIFIED: '#174A36',
  COMPLETED: '#174A36',
};

/** Collection overview: demonstration map, pickups grouped by district, and transport spend. No live GPS is claimed. */
export default function Logistics() {
  const { t } = useTranslation();
  const map = useGet<any>('/hubs/map');
  const pickups = useList<any>('/pickups?limit=100');
  const points = useMemo<MapPoint[]>(() => {
    const d = map.data;
    if (!d) return [];
    return [
      ...d.hubs.map((h: any) => ({
        lat: h.lat,
        lng: h.lng,
        label: `${h.name} (${t(`broker.hubKind.${h.kind}`)})`,
        color: h.kind === 'HUB' ? '#174A36' : '#896B49',
        radius: h.kind === 'HUB' ? 13 : 10,
      })),
      ...d.farms.map((f: any) => ({
        lat: f.lat,
        lng: f.lng,
        label: `${f.code} · ${t(`pickupFlow.${f.status}`)}`,
        color: STATUS_COLOR[f.status] ?? '#D5A548',
        radius: 6,
      })),
    ];
  }, [map.data, t]);
  return (
    <>
      <PageHeader title={t('broker.nav.logistics')} intro={t('broker.logisticsIntro')} speak={false} />
      <Notice tone="warn">{t('broker.noGps')}</Notice>
      <Card>
        <Async q={map}>{() => <MapView points={points} height={420} label={t('broker.mapLabel')} />}</Async>
        <div className={s.mapLegend}>
          <span>
            <i style={{ background: '#174A36' }} /> {t('broker.hubKind.HUB')}
          </span>
          <span>
            <i style={{ background: '#896B49' }} /> {t('broker.hubKind.COLLECTION_CENTRE')}
          </span>
          <span>
            <i style={{ background: '#D5A548' }} /> {t('broker.farmPending')}
          </span>
          <span>
            <i style={{ background: '#27865A' }} /> {t('broker.farmMoving')}
          </span>
        </div>
        <p className={s.note}>{t('broker.mapNote')}</p>
      </Card>
      <h2>{t('broker.groupByLocation')}</h2>
      <Async q={pickups}>
        {(d) => {
          const active = d.data.filter((p) => !['CANCELLED', 'REJECTED'].includes(p.status));
          const groups = Object.values(
            active.reduce<Record<string, any>>((acc, p) => {
              const g = (acc[p.district] ??= {
                _id: p.district,
                district: p.district,
                count: 0,
                open: 0,
                kg: 0,
                cost: 0,
              });
              g.count++;
              if (!['COMPLETED', 'WEIGHT_VERIFIED'].includes(p.status)) g.open++;
              g.kg += p.listing?.verification?.netKg ?? p.listing?.estimatedKg?.max ?? 0;
              g.cost += p.transportCostPaise ?? 0;
              return acc;
            }, {}),
          );
          const totalCost = groups.reduce((x, g) => x + g.cost, 0);
          return (
            <>
              <Grid min={200} dense>
                <StatCard label={t('broker.totalPickups')} value={active.length} />
                <StatCard label={t('broker.openPickups')} value={groups.reduce((x, g) => x + g.open, 0)} />
                <StatCard tone="gold" label={t('broker.transportSpend')} value={money(totalCost)} />
              </Grid>
              <DataTable
                caption={t('broker.groupByLocation')}
                rows={groups}
                columns={[
                  { key: 'd', header: t('wizard.district'), render: (g) => g.district },
                  { key: 'c', header: t('broker.totalPickups'), render: (g) => g.count, align: 'end' },
                  { key: 'o', header: t('broker.openPickups'), render: (g) => g.open, align: 'end' },
                  { key: 'k', header: t('cart.qty'), render: (g) => weight(g.kg), align: 'end' },
                  {
                    key: 'x',
                    header: t('broker.transportSpend'),
                    render: (g) => money(g.cost),
                    align: 'end',
                  },
                ]}
              />
            </>
          );
        }}
      </Async>
    </>
  );
}
