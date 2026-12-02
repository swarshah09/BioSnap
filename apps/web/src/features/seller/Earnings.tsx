import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Async } from '@/components/feedback';
import { Card, PageHeader } from '@/components/ui';
import { DataTable } from '@/components/data';
import { Grid, StatCard } from '@/components/data';
import { SpeakButton } from '@/voice/components';
import { useGet } from '@/lib/hooks';
import { date, money, weight } from '@/lib/format';
import { useMaterialName } from './shared';
import s from './seller.module.scss';

export default function Earnings() {
  const { t } = useTranslation();
  const q = useGet<any[]>('/listings?limit=100&status=WEIGHT_VERIFIED,SETTLED');
  const name = useMaterialName();
  return (
    <>
      <PageHeader
        title={t('seller.earnings')}
        intro={t('seller.earningsIntro')}
        introKey="seller.earningsIntro"
      />
      <Async q={q} empty={(d) => !d.length}>
        {(rows) => {
          const paid = rows.filter((r) => r.status === 'SETTLED');
          const pending = rows.filter((r) => r.status === 'WEIGHT_VERIFIED');
          const sum = (a: any[]) => a.reduce((x, r) => x + (r.verification?.finalPayoutPaise ?? 0), 0);
          const kg = rows.reduce((x, r) => x + (r.verification?.netKg ?? 0), 0);
          const byMonth = new Map<string, number>();
          rows.forEach((r) => {
            const m = (r.verification?.verifiedAt ?? r.createdAt).slice(0, 7);
            byMonth.set(m, (byMonth.get(m) ?? 0) + (r.verification?.finalPayoutPaise ?? 0) / 100);
          });
          const chart = [...byMonth.entries()].sort().map(([m, v]) => ({ m, v }));
          const speech = t('seller.earningsSpeech', {
            total: money(sum(paid)),
            pending: money(sum(pending)),
          });
          return (
            <>
              <div className={s.actionsRow}>
                <SpeakButton text={speech} /> <span>{speech}</span>
              </div>
              <Grid min={200} dense>
                <StatCard tone="gold" label={t('seller.totalEarned')} value={money(sum(paid))} />
                <StatCard label={t('seller.pendingPay')} value={money(sum(pending))} />
                <StatCard label={t('seller.completedPay')} value={paid.length} />
                <StatCard label={t('seller.qtySold')} value={weight(kg)} />
              </Grid>
              <Card>
                <h2>{t('seller.monthly')}</h2>
                <div style={{ height: 220 }} role="img" aria-label={t('seller.monthly')}>
                  <ResponsiveContainer>
                    <BarChart data={chart}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="m" />
                      <YAxis tickFormatter={(v) => `₹${v}`} width={64} />
                      <Tooltip formatter={(v: number) => money(v * 100)} />
                      <Bar dataKey="v" fill="#27865A" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
              <h2>{t('seller.history')}</h2>
              <DataTable
                caption={t('seller.history')}
                rows={rows}
                columns={[
                  { key: 'd', header: t('seller.date'), render: (r) => date(r.verification?.verifiedAt) },
                  {
                    key: 'm',
                    header: t('wizard.material'),
                    render: (r) => <Link to={`/seller/listings/${r._id}`}>{name(r.category)}</Link>,
                  },
                  {
                    key: 'w',
                    header: t('seller.netWeight'),
                    render: (r) => weight(r.verification?.netKg, 'kg'),
                    align: 'end',
                  },
                  {
                    key: 'r',
                    header: t('seller.agreedRate'),
                    render: (r) => money(r.lockedRatePaisePerKg, { maximumFractionDigits: 2 }),
                    align: 'end',
                    hideOnMobile: true,
                  },
                  {
                    key: 'x',
                    header: t('seller.deductions'),
                    render: (r) =>
                      money(
                        (r.verification?.deductionsPaise ?? 0) +
                          (r.verification?.moistureDeductionPaise ?? 0),
                      ),
                    align: 'end',
                    hideOnMobile: true,
                  },
                  {
                    key: 'n',
                    header: t('seller.netPayment'),
                    render: (r) => <strong>{money(r.verification?.finalPayoutPaise)}</strong>,
                    align: 'end',
                  },
                ]}
              />
              <p className={s.hint}>
                <Link to="/seller/payments">{t('seller.seePayments')}</Link>
              </p>
            </>
          );
        }}
      </Async>
    </>
  );
}
