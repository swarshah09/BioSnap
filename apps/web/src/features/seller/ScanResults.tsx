import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Calculator, Camera, FlaskConical, Info, Pencil, Truck, Wheat } from 'lucide-react';
import { Async, EmptyState } from '@/components/feedback';
import { Button, Card, LinkButton, Notice, PageHeader, Pill, Modal } from '@/components/ui';
import { DL } from '@/components/data';
import { Explain } from '@/components/explain';
import { SpeakButton } from '@/voice/components';
import { useGet } from '@/lib/hooks';
import { date, kgRange, money, moneyRange, num } from '@/lib/format';
import { speakText } from '@/voice/speech';
import { resolveKeyLanguage } from '@/i18n';
import { EstimateForm } from './EstimateForm';
import { imageSrc, useMaterialName } from './shared';
import s from './seller.module.scss';

export default function ScanResults() {
  const { t } = useTranslation();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const id = sp.get('id');
  const q = useGet<any>(id ? `/ai/scans/${id}` : null);
  const me = useGet<any>('/users/me');
  const name = useMaterialName();
  const [edit, setEdit] = useState(false);
  const district = me.data?.profile?.district;

  if (!id)
    return (
      <>
        <PageHeader title={t('scan.result.title')} speak={false} />
        <EmptyState
          title={t('scan.result.noScan')}
          text={t('scan.result.noScanText')}
          action={
            <LinkButton to="/seller/scan" icon={<Camera size={18} aria-hidden />}>
              {t('seller.scanMyWaste')}
            </LinkButton>
          }
        />
      </>
    );

  return (
    <Async q={q}>
      {(scan) => {
        const a = scan.analysis ?? {};
        const bad = ['unclear', 'unsupported'].includes(scan.category) || a.needsRetake;
        const kg = scan.estimate?.kg;
        const price = scan.price && !scan.price.error ? scan.price : null;
        const sentence = bad
          ? t('scan.result.retake')
          : price
            ? t('scan.result.found', {
                material: name(scan.category),
                min: money(price.netPaise.min),
                max: money(price.netPaise.max),
              })
            : kg
              ? t('scan.result.foundNoPrice', { material: name(scan.category) })
              : t('scan.result.needInfo', { material: name(scan.category) });
        const listen = () =>
          speakText(`${sentence} ${t('scan.result.final')}`, resolveKeyLanguage('scan.result.found'));
        return (
          <>
            <PageHeader
              title={t('scan.result.title')}
              speak={false}
              actions={
                <Button onClick={listen} icon={<span aria-hidden>🔊</span>}>
                  {t('voice.listen')}
                </Button>
              }
            />
            {scan.isDemo && (
              <Notice tone="warn" icon={<FlaskConical size={20} aria-hidden />}>
                <strong>{t('scan.result.demoBadge')}</strong> {t('scan.result.demoText')}
              </Notice>
            )}

            <Card className={s.resultHero}>
              {scan.images?.[0] && <img src={imageSrc(scan.images[0])} alt={t('scan.result.photoAlt')} />}
              <div>
                <p className={s.bigSentence}>{sentence}</p>
                {!bad && (
                  <div className={s.kv}>
                    <div>
                      <span>{t('scan.result.material')}</span>
                      <strong>
                        <Wheat size={18} aria-hidden /> {name(scan.category)}
                      </strong>
                    </div>
                    <div>
                      <span>{t('scan.result.quantity')}</span>
                      <strong>{kg ? kgRange(kg.min, kg.max) : t('scan.result.needsInput')}</strong>
                    </div>
                    <div>
                      <span>{t('scan.result.earnings')}</span>
                      <strong className={s.gold}>
                        {price ? moneyRange(price.netPaise.min, price.netPaise.max) : '-'}
                      </strong>
                    </div>
                  </div>
                )}
                <Notice tone="info">{t('scan.result.final')}</Notice>
              </div>
            </Card>

            {bad && (
              <Notice tone="warn" icon={<Camera size={20} aria-hidden />}>
                <strong>{a.retakeReason ?? t('scan.result.retakeWhy')}</strong>
                <div className={s.actionsRow}>
                  <Button onClick={() => nav('/seller/scan')} icon={<Camera size={18} aria-hidden />}>
                    {t('scan.result.retakeBtn')}
                  </Button>
                  <Button variant="secondary" onClick={() => setEdit(true)}>
                    {t('scan.result.chooseMaterial')}
                  </Button>
                </div>
              </Notice>
            )}
            {!bad && !kg && (
              <Notice tone="info">
                <strong>{t('scan.result.needsMore')}</strong>{' '}
                <Button variant="secondary" onClick={() => setEdit(true)}>
                  {t('scan.result.addInfo')}
                </Button>
              </Notice>
            )}

            {!bad && (
              <>
                <Card>
                  <h2>{t('scan.result.quality')}</h2>
                  <DL
                    items={[
                      [t('scan.result.condition'), a.condition],
                      [t('scan.result.dryness'), t(`scan.dryness.${a.dryness ?? 'unknown'}`)],
                      [
                        t('scan.result.contamination'),
                        `${t(`scan.contam.${a.contamination ?? 'unknown'}`)}${a.foreignMaterials?.length ? ` (${a.foreignMaterials.join(', ')})` : ''}`,
                      ],
                      [
                        t('scan.result.confidence'),
                        <Pill
                          key="c"
                          tone={a.confidence === 'high' ? 'good' : a.confidence === 'medium' ? 'warn' : 'bad'}
                        >
                          {t(`scan.confidence.${a.confidence}`)}
                        </Pill>,
                      ],
                      [
                        t('scan.result.alternatives'),
                        a.alternatives?.length
                          ? a.alternatives.map((x: any) => name(x.category)).join(', ')
                          : t('common.none'),
                      ],
                      [t('scan.result.use'), (a.recommendedApplications ?? []).join(', ') || '-'],
                    ]}
                  />
                </Card>

                {price && (
                  <Card>
                    <h2>
                      <Calculator size={20} aria-hidden /> {t('scan.result.priceTitle')}
                    </h2>
                    <DL
                      items={[
                        [t('scan.price.perKg'), money(price.perKgPaise, { maximumFractionDigits: 2 })],
                        [t('scan.price.perQuintal'), money(price.perQuintalPaise)],
                        [t('scan.price.perTonne'), money(price.perTonnePaise)],
                        [t('scan.price.gross'), moneyRange(price.grossPaise.min, price.grossPaise.max)],
                        [
                          t('scan.price.contam', { pct: price.contaminationAdjustmentPct }),
                          `− ${moneyRange(price.contaminationDeductionPaise.min, price.contaminationDeductionPaise.max)}`,
                        ],
                        [
                          t('scan.price.pickup'),
                          price.pickupDeductionPaise
                            ? `− ${money(price.pickupDeductionPaise)}`
                            : t('scan.price.none'),
                        ],
                        [
                          t('scan.price.net'),
                          <strong key="n">{moneyRange(price.netPaise.min, price.netPaise.max)}</strong>,
                        ],
                        [t('scan.price.updated'), date(price.priceUpdatedAt)],
                      ]}
                    />
                    <p className={s.hint}>{t('scan.price.note')}</p>
                  </Card>
                )}

                <Card>
                  <h2>
                    <Info size={20} aria-hidden /> {t('scan.method.title')}
                  </h2>
                  <p>{t(`scan.method.${scan.estimate?.method ?? 'none'}`)}</p>
                  {scan.estimate?.volumeM3 && (
                    <p>
                      {t('scan.method.formula', {
                        vol: num(scan.estimate.volumeM3, 2),
                        shape: scan.estimate.assumptions?.shapeFactor,
                        dmin: scan.estimate.assumptions?.densityKgM3?.min,
                        dmax: scan.estimate.assumptions?.densityKgM3?.max,
                      })}
                    </p>
                  )}
                  <h3>{t('scan.limits.title')}</h3>
                  <ul>
                    {(a.warnings ?? []).map((w: string) => (
                      <li key={w}>{w}</li>
                    ))}
                    {(t('scan.limits.list', { returnObjects: true }) as string[]).map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                  {a.suggestedInfo?.length > 0 && (
                    <>
                      <h3>{t('scan.result.suggested')}</h3>
                      <ul>
                        {a.suggestedInfo.map((x: string) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </Card>
              </>
            )}

            <div className={s.actions}>
              <Button
                variant="secondary"
                onClick={() => setEdit(true)}
                icon={<Pencil size={18} aria-hidden />}
              >
                {t('scan.result.edit')}
              </Button>
              <LinkButton to="/seller/scan" variant="secondary" icon={<Camera size={18} aria-hidden />}>
                {t('scan.result.retakeBtn')}
              </LinkButton>
            </div>
            {!bad && kg && (
              <>
                <Explain id="sellWaste">
                  <LinkButton
                    to={`/seller/listings/new?scan=${scan._id}`}
                    size="lg"
                    block
                    icon={<Wheat size={22} aria-hidden />}
                  >
                    {t('scan.result.sell')}
                  </LinkButton>
                </Explain>
                <Explain id="requestPickup">
                  <LinkButton
                    to={`/seller/listings/new?scan=${scan._id}&pickup=1`}
                    size="lg"
                    variant="gold"
                    block
                    icon={<Truck size={22} aria-hidden />}
                  >
                    {t('scan.result.pickup')}
                  </LinkButton>
                </Explain>
              </>
            )}
            <p className={s.hint}>
              <Link to="/seller/help">{t('help.title')}</Link> ·{' '}
              <SpeakButton k="scan.result.final" size="sm" />
            </p>

            <Modal open={edit} onClose={() => setEdit(false)} title={t('scan.edit.title')}>
              <EstimateForm
                scanId={scan._id}
                category={scan.category}
                district={district}
                onDone={() => setEdit(false)}
              />
            </Modal>
          </>
        );
      }}
    </Async>
  );
}
