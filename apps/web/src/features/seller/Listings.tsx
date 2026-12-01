import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { Async } from '@/components/feedback';
import { LinkButton, PageHeader } from '@/components/ui';
import { useGet } from '@/lib/hooks';
import { ListingCard } from './shared';
import s from './seller.module.scss';

const TABS = [
  ['all', ''],
  ['draft', 'DRAFT'],
  ['active', 'SUBMITTED,UNDER_REVIEW,APPROVED,PICKUP_SCHEDULED,COLLECTED'],
  ['paid', 'WEIGHT_VERIFIED,SETTLED'],
  ['closed', 'REJECTED,CANCELLED'],
] as const;

export default function Listings() {
  const { t } = useTranslation();
  const [tab, setTab] = useState(0);
  const q = useGet<any[]>(`/listings?limit=50${TABS[tab][1] ? `&status=${TABS[tab][1]}` : ''}`);
  return (
    <>
      <PageHeader
        title={t('seller.myWaste')}
        intro={t('seller.myWasteIntro')}
        introKey="seller.myWasteIntro"
        actions={
          <LinkButton to="/seller/listings/new" icon={<Plus size={18} aria-hidden />}>
            {t('seller.newListing')}
          </LinkButton>
        }
      />
      <div className={s.tabs} role="tablist" aria-label={t('seller.myWaste')}>
        {TABS.map(([k], i) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === i}
            className={tab === i ? s.tabOn : ''}
            onClick={() => setTab(i)}
          >
            {t(`seller.tabs.${k}`)}
          </button>
        ))}
      </div>
      <Async q={q} empty={(d) => !d.length}>
        {(rows) => (
          <div className={s.cards}>
            {rows.map((l) => (
              <ListingCard key={l._id} l={l} />
            ))}
          </div>
        )}
      </Async>
    </>
  );
}
