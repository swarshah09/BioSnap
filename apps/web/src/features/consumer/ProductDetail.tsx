import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Mail, ShoppingCart } from 'lucide-react';
import { Async } from '@/components/feedback';
import { Button, Card, LinkButton, Notice, PageHeader, Pill, StatusBadge } from '@/components/ui';
import { DL } from '@/components/data';
import { TextField } from '@/components/forms';
import { useCart } from '@/lib/cart';
import { useGet } from '@/lib/hooks';
import { money, weight } from '@/lib/format';
import { toast } from '@/components/feedback';
import { productImg, useMat } from './shared';
import s from './consumer.module.scss';

export default function ProductDetail() {
  const { t } = useTranslation();
  const { id } = useParams();
  const nav = useNavigate();
  const q = useGet<any>(`/products/${id}`);
  const add = useCart((c) => c.add);
  const mat = useMat();
  const [qty, setQty] = useState('');
  return (
    <Async q={q}>
      {(p) => {
        const isCbg = p.productType === 'CBG_ENQUIRY';
        const kg = Number(qty || p.minOrderKg);
        const over = p.availableKg != null && kg > p.availableKg;
        return (
          <>
            <PageHeader
              title={p.name}
              actions={
                <StatusBadge
                  status={isCbg ? 'PENDING' : p.availability}
                  label={t(`market.avail.${p.availability}`)}
                />
              }
            />
            <div className={s.detail}>
              <img src={productImg(p)} alt={p.name} />
              <div>
                <Pill tone={p.productType === 'RAW_BIOMASS' ? 'warn' : 'info'}>
                  {t(`market.types.${p.productType}`)}
                </Pill>
                <p>{p.description}</p>
                {p.productType === 'RAW_BIOMASS' && <Notice tone="warn">{t('market.rawNote')}</Notice>}
                {isCbg && <Notice tone="info">{t('market.cbgNote')}</Notice>}
                <Card>
                  <h2>{t('market.specs')}</h2>
                  <DL
                    items={[
                      [t('market.material'), mat(p.category)],
                      [t('market.grade'), p.qualityGrade],
                      [
                        t('market.moisture'),
                        p.specs?.moisturePct != null ? `${p.specs.moisturePct}%` : t('market.notVerified'),
                      ],
                      [
                        t('market.calorific'),
                        p.specs?.calorificKcalPerKg ? `${p.specs.calorificKcalPerKg} kcal/kg` : '-',
                      ],
                      [t('market.ash'), p.specs?.ashPct != null ? `${p.specs.ashPct}%` : '-'],
                      [t('market.size'), p.specs?.sizeMm ?? '-'],
                      [t('market.facility'), `${p.hubName ?? '-'}`],
                      [
                        t('market.delivery'),
                        (p.deliveryOptions ?? []).map((o: string) => t(`market.opt.${o}`)).join(' / '),
                      ],
                    ]}
                  />
                  <p className={s.demoTag}>{t('market.specDemo')}</p>
                </Card>
                <Card>
                  <h2>{t('market.priceBreakdown')}</h2>
                  <DL
                    items={[
                      [
                        t('market.pricePerTonne'),
                        p.pricePerTonnePaise ? money(p.pricePerTonnePaise) : t('market.onEnquiry'),
                      ],
                      [
                        t('market.pricePerKg'),
                        p.pricePerTonnePaise
                          ? money(p.pricePerTonnePaise / 1000, { maximumFractionDigits: 2 })
                          : '-',
                      ],
                      [t('market.moq'), weight(p.minOrderKg)],
                      [t('market.available'), p.availableKg != null ? weight(p.availableKg) : '-'],
                    ]}
                  />
                  <p className={s.hint}>{t('market.extra')}</p>
                </Card>
                {!isCbg && p.availability !== 'OUT_OF_STOCK' && (
                  <Card>
                    <TextField
                      label={t('market.qtyKg')}
                      type="number"
                      min={p.minOrderKg}
                      value={qty}
                      placeholder={String(p.minOrderKg)}
                      onChange={(e) => setQty(e.target.value)}
                      hint={
                        over
                          ? t('market.overStock', { max: weight(p.availableKg) })
                          : t('market.qtyHint', { min: weight(p.minOrderKg) })
                      }
                    />
                    <div className={s.btnRow}>
                      <Button
                        size="lg"
                        disabled={over || kg < p.minOrderKg}
                        icon={<ShoppingCart size={20} aria-hidden />}
                        onClick={() => {
                          add({
                            productId: p._id,
                            name: p.name,
                            productType: p.productType,
                            pricePerTonnePaise: p.pricePerTonnePaise,
                            quantityKg: kg,
                            minOrderKg: p.minOrderKg,
                            hubName: p.hubName,
                          });
                          toast(t('market.added'), 'good');
                          nav('/consumer/cart');
                        }}
                      >
                        {t('market.addToCart')}
                      </Button>
                      {over && (
                        <LinkButton
                          to={`/consumer/quotations?new=BULK&product=${p._id}&qty=${kg}`}
                          variant="gold"
                          icon={<Mail size={20} aria-hidden />}
                        >
                          {t('market.requestBulk')}
                        </LinkButton>
                      )}
                    </div>
                  </Card>
                )}
                <LinkButton
                  to={`/consumer/quotations?new=${isCbg ? 'CBG_ENQUIRY' : 'BULK'}&product=${p._id}`}
                  variant="secondary"
                  icon={<Mail size={18} aria-hidden />}
                >
                  {isCbg ? t('market.cbgEnquire') : t('market.bulkEnquiry')}
                </LinkButton>
              </div>
            </div>
          </>
        );
      }}
    </Async>
  );
}
