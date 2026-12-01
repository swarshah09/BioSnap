import { useTranslation } from 'react-i18next';
import { CircleCheck } from 'lucide-react';
import { Button, Card, Notice } from '@/components/ui';
import { DL } from '@/components/data';
import { Explain } from '@/components/explain';
import { SpeakButton } from '@/voice/components';
import { useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { dateTime, money, num, weight } from '@/lib/format';
import s from './seller.module.scss';

/** The physically verified weight and how the final payout was calculated - the number that actually decides payment. */
export function VerifiedCard({ l }: { l: any }) {
  const { t } = useTranslation();
  const v = l.verification;
  const confirm = useAct(() => api.post(`/listings/${l._id}/confirm-weight`), {
    success: 'seller.weightConfirmed',
  });
  const d = l.estimationDelta;
  const spoken = t('seller.verifiedSpeech', { kg: num(v.netKg, 0), amount: money(v.finalPayoutPaise) });
  return (
    <Card className={s.verified}>
      <h2>
        <CircleCheck size={22} aria-hidden /> {t('seller.verifiedTitle')}{' '}
        <SpeakButton text={spoken} size="sm" />
      </h2>
      <DL
        items={[
          [t('seller.grossWeight'), weight(v.grossKg, 'kg')],
          [t('seller.tare'), weight(v.tareKg, 'kg')],
          [t('seller.netWeight'), <strong key="n">{weight(v.netKg, 'kg')}</strong>],
          [
            t('seller.grade'),
            `${v.grade}${v.moisturePct != null ? ` · ${t('seller.moisture')} ${v.moisturePct}%` : ''}`,
          ],
          [
            t('seller.agreedRate'),
            `${money(l.lockedRatePaisePerKg, { maximumFractionDigits: 2 })} ${t('units.perKg')}`,
          ],
          [t('seller.grossValue'), money(v.grossValuePaise)],
          [
            t('seller.deductions'),
            v.deductionsPaise || v.moistureDeductionPaise
              ? `− ${money((v.deductionsPaise ?? 0) + (v.moistureDeductionPaise ?? 0))}`
              : t('scan.price.none'),
          ],
          [
            t('seller.netPayment'),
            <strong key="p" className={s.gold}>
              {money(v.finalPayoutPaise)}
            </strong>,
          ],
        ]}
      />
      {d && (
        <p className={s.hint}>
          {t('seller.vsEstimate', { est: num(d.estimatedMidKg, 0), act: num(d.verifiedKg, 0) })}
        </p>
      )}
      {v.sellerConfirmedAt ? (
        <Notice tone="good">{t('seller.weightConfirmedOn', { date: dateTime(v.sellerConfirmedAt) })}</Notice>
      ) : (
        <Explain id="confirmWeight">
          <Button loading={confirm.isPending} onClick={() => confirm.mutate()}>
            {t('seller.confirmWeight')}
          </Button>
        </Explain>
      )}
    </Card>
  );
}
