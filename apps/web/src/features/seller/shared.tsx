import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useGet } from '@/lib/hooks';
import { kgRange, moneyRange, date } from '@/lib/format';
import { StatusBadge } from '@/components/ui';
import s from './seller.module.scss';

export const useCategories = () => useGet<any[]>('/biomass', { staleTime: 5 * 60_000 });

/** Translated material name (biomass.<slug>), with a safe label for AI "unclear"/"unsupported" results. */
export function useMaterialName() {
  const { t } = useTranslation();
  return (slug?: string) => (slug ? t(`biomass.${slug}`, { defaultValue: slug.replace(/_/g, ' ') }) : '-');
}

/** Bundled demo samples are static files; real uploads are served by the authenticated API. */
export const imageSrc = (img?: string) =>
  !img ? '' : img.startsWith('sample:') ? `/samples/${img.slice(7)}.png` : `/api/v1/ai/files/${img}`;

export function ListingCard({ l }: { l: any }) {
  const { t } = useTranslation();
  const name = useMaterialName();
  const href = l.status === 'DRAFT' ? `/seller/listings/new?draft=${l._id}` : `/seller/listings/${l._id}`;
  return (
    <Link to={href} className={s.listCard}>
      <div>
        <strong>{name(l.category)}</strong>
        <span className={s.code}>{l.code}</span>
      </div>
      <StatusBadge status={l.status} />
      <p>
        {kgRange(l.verification?.netKg ?? l.estimatedKg?.min, l.verification?.netKg ?? l.estimatedKg?.max)}
        {l.verification?.finalPayoutPaise != null
          ? ` · ${moneyRange(l.verification.finalPayoutPaise, l.verification.finalPayoutPaise)}`
          : l.estimatedValuePaise?.min
            ? ` · ${moneyRange(l.estimatedValuePaise.min, l.estimatedValuePaise.max)}`
            : ''}
      </p>
      <small>
        {date(l.createdAt)} · {t('seller.tapToOpen')}
      </small>
    </Link>
  );
}
