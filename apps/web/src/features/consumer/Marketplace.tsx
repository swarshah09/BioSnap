import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { BIOMASS_SLUGS } from '@biosnap/shared';
import { api, qs } from '@/lib/api';
import { Card, PageHeader, Pill, StatusBadge } from '@/components/ui';
import { Async } from '@/components/feedback';
import { Pager } from '@/components/data';
import { SelectField, TextField } from '@/components/forms';
import { SpeakButton } from '@/voice/components';
import { money, num, weight } from '@/lib/format';
import { useProductTypes } from '@/lib/features';
import { productImg, useMat } from './shared';
import s from './consumer.module.scss';

const LIMIT = 9;

/** Marketplace listing + filters. Shared by the public /marketplace (browse only) and the buyer's /consumer/marketplace. */
export function MarketplaceView({ base, publicMode = false }: { base: string; publicMode?: boolean }) {
  const { t } = useTranslation();
  const mat = useMat();
  const productTypes = useProductTypes(); // raw waste only while processed-fuel sales are switched off
  const [sp, setSp] = useSearchParams();
  const [search, setSearch] = useState(sp.get('q') ?? '');
  const [page, setPage] = useState(1);
  const filters = {
    type: (productTypes as readonly string[]).includes(sp.get('type') ?? '') ? (sp.get('type') ?? '') : '',
    category: sp.get('category') ?? '',
    grade: sp.get('grade') ?? '',
    maxPrice: sp.get('maxPrice') ?? '',
    minQty: sp.get('minQty') ?? '',
    availability: sp.get('availability') ?? '',
    hub: sp.get('hub') ?? '',
    q: sp.get('q') ?? '',
  };
  // Debounced search: wait for the user to stop typing before querying.
  useEffect(() => {
    const h = setTimeout(() => set('q', search), 350);
    return () => clearTimeout(h);
  }, [search]); // eslint-disable-line
  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v);
    else n.delete(k);
    setSp(n, { replace: true });
    setPage(1);
  };
  const hubs = useQuery({
    queryKey: ['hubs-public'],
    queryFn: () => api.get<any[]>('/hubs').catch(() => [] as any[]),
    enabled: !publicMode,
  });
  const q = useQuery({
    queryKey: ['products', filters, page],
    queryFn: () =>
      api.list<any>(
        `/products${qs({ ...filters, maxPrice: filters.maxPrice ? Number(filters.maxPrice) * 100 : '', page, limit: LIMIT })}`,
      ),
  });

  return (
    <>
      <PageHeader title={t('market.title')} intro={t('market.intro')} introKey="market.intro" />
      <Card className={s.filters}>
        <TextField
          label={t('market.search')}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('market.searchPh')}
        />
        {productTypes.length > 1 && (
          <SelectField
            label={t('market.productType')}
            value={filters.type}
            onChange={(e) => set('type', e.target.value)}
          >
            <option value="">{t('market.all')}</option>
            {productTypes.map((x) => (
              <option key={x} value={x}>
                {t(`market.types.${x}`)}
              </option>
            ))}
          </SelectField>
        )}
        <SelectField
          label={t('market.material')}
          value={filters.category}
          onChange={(e) => set('category', e.target.value)}
        >
          <option value="">{t('market.all')}</option>
          {BIOMASS_SLUGS.map((x) => (
            <option key={x} value={x}>
              {mat(x)}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={t('market.grade')}
          value={filters.grade}
          onChange={(e) => set('grade', e.target.value)}
        >
          <option value="">{t('market.all')}</option>
          {['A', 'B', 'C'].map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </SelectField>
        <TextField
          label={t('market.maxPrice')}
          type="number"
          min="0"
          inputMode="numeric"
          value={filters.maxPrice}
          onChange={(e) => set('maxPrice', e.target.value)}
        />
        <TextField
          label={t('market.minQty')}
          type="number"
          min="0"
          inputMode="numeric"
          value={filters.minQty}
          onChange={(e) => set('minQty', e.target.value)}
        />
        <SelectField
          label={t('market.availability')}
          value={filters.availability}
          onChange={(e) => set('availability', e.target.value)}
        >
          <option value="">{t('market.all')}</option>
          <option value="in_stock">{t('status.IN_STOCK')}</option>
        </SelectField>
        {hubs.data && (
          <SelectField
            label={t('market.facility')}
            value={filters.hub}
            onChange={(e) => set('hub', e.target.value)}
          >
            <option value="">{t('market.all')}</option>
            {hubs.data
              .filter((h) => h.kind === 'HUB')
              .map((h) => (
                <option key={h._id} value={h._id}>
                  {h.name}
                </option>
              ))}
          </SelectField>
        )}
      </Card>
      <Async q={q} empty={(d) => !d.data.length}>
        {(d) => (
          <>
            <p aria-live="polite">{t('market.results', { count: d.meta?.total ?? d.data.length })}</p>
            <div className={s.products}>
              {d.data.map((p: any) => (
                <article key={p._id} className={s.product}>
                  <img src={productImg(p)} alt={p.name} loading="lazy" />
                  <div className={s.pBody}>
                    <div className={s.pTags}>
                      <Pill tone={p.productType === 'RAW_BIOMASS' ? 'neutral' : 'info'}>
                        {t(`market.types.${p.productType}`)}
                      </Pill>
                      <StatusBadge
                        status={p.availability === 'ENQUIRY_ONLY' ? 'PENDING' : p.availability}
                        label={t(`market.avail.${p.availability}`)}
                      />
                    </div>
                    <h3>
                      <Link to={`${base === '/marketplace' ? '/consumer' : base}/products/${p._id}`}>
                        {p.name}
                      </Link>
                    </h3>
                    <dl className={s.specs}>
                      <div>
                        <dt>{t('market.available')}</dt>
                        <dd>{p.availableKg != null ? weight(p.availableKg) : '-'}</dd>
                      </div>
                      <div>
                        <dt>{t('market.pricePerTonne')}</dt>
                        <dd>{p.pricePerTonnePaise ? money(p.pricePerTonnePaise) : t('market.onEnquiry')}</dd>
                      </div>
                      <div>
                        <dt>{t('market.moq')}</dt>
                        <dd>{weight(p.minOrderKg)}</dd>
                      </div>
                      <div>
                        <dt>{t('market.source')}</dt>
                        <dd>
                          {p.region} · {mat(p.category)}
                        </dd>
                      </div>
                      <div>
                        <dt>{t('market.facility')}</dt>
                        <dd>{p.hubName}</dd>
                      </div>
                      <div>
                        <dt>{t('market.grade')}</dt>
                        <dd>{p.qualityGrade}</dd>
                      </div>
                      <div>
                        <dt>{t('market.delivery')}</dt>
                        <dd>
                          {(p.deliveryOptions ?? []).map((o: string) => t(`market.opt.${o}`)).join(' / ')}
                        </dd>
                      </div>
                    </dl>
                    <div className={s.pActions}>
                      <Link className={s.viewBtn} to={`/consumer/products/${p._id}`}>
                        {t('market.view')}
                      </Link>
                      <SpeakButton
                        text={`${p.name}. ${t('market.pricePerTonne')} ${p.pricePerTonnePaise ? money(p.pricePerTonnePaise) : t('market.onEnquiry')}. ${t('market.available')} ${p.availableKg != null ? num(p.availableKg, 0) + ' kg' : '-'}.`}
                        size="sm"
                      />
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <Pager page={page} total={d.meta?.total ?? 0} limit={LIMIT} onPage={setPage} />
          </>
        )}
      </Async>
    </>
  );
}

export default function Marketplace() {
  return <MarketplaceView base="/consumer" />;
}
