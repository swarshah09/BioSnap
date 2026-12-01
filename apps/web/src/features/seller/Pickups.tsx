import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Async } from '@/components/feedback';
import { LinkButton, PageHeader, StatusBadge } from '@/components/ui';
import { useGet } from '@/lib/hooks';
import { date, kgRange } from '@/lib/format';
import { useMaterialName } from './shared';
import s from './seller.module.scss';

export default function Pickups() {
  const { t } = useTranslation();
  const q = useGet<any[]>('/pickups?limit=50');
  const name = useMaterialName();
  return (
    <>
      <PageHeader
        title={t('seller.pickups')}
        intro={t('seller.pickupsIntro')}
        introKey="seller.pickupsIntro"
        actions={
          <LinkButton to="/seller/listings" variant="secondary">
            {t('seller.requestFromListing')}
          </LinkButton>
        }
      />
      <Async q={q} empty={(d) => !d.length}>
        {(rows) => (
          <div className={s.cards}>
            {rows.map((p) => (
              <Link key={p._id} to={`/seller/pickups/${p._id}`} className={s.listCard}>
                <div>
                  <strong>{name(p.listing?.category)}</strong>
                  <span className={s.code}>{p.listing?.code}</span>
                </div>
                <StatusBadge status={p.status} />
                <p>
                  {kgRange(p.listing?.estimatedKg?.min, p.listing?.estimatedKg?.max)} ·{' '}
                  {date(p.scheduledDate ?? p.requestedDate)}
                </p>
                {p.vehicle && (
                  <small>
                    {p.vehicle.regNo} · {p.vehicle.driver?.name}
                  </small>
                )}
              </Link>
            ))}
          </div>
        )}
      </Async>
    </>
  );
}
