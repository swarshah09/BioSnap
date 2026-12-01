import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PAYMENT_METHODS } from '@biosnap/shared';
import { Button, Modal, Notice } from '@/components/ui';
import { DL } from '@/components/data';
import { SelectField, TextField } from '@/components/forms';
import { useAct } from '@/lib/hooks';
import { api } from '@/lib/api';
import { money, weight } from '@/lib/format';

/** Record a SIMULATED farmer payout. The server blocks payment before weight verification and duplicate payments. */
export function PayModal({ listing, onClose }: { listing: any; onClose: () => void }) {
  const { t } = useTranslation();
  const [method, setMethod] = useState<string>('UPI');
  const [ref, setRef] = useState('');
  const pay = useAct(
    () => api.post(`/payments/listings/${listing._id}`, { method, reference: ref || undefined }),
    { success: 'broker.paymentRecorded', onSuccess: onClose },
  );
  return (
    <Modal
      open={!!listing}
      onClose={onClose}
      title={t('broker.recordPayment')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={pay.isPending} onClick={() => pay.mutate()}>
            {t('broker.recordPayment')}
          </Button>
        </>
      }
    >
      <Notice tone="warn">{t('seller.simulated')}</Notice>
      {listing && (
        <DL
          items={[
            [t('quote.ref'), listing.code],
            [t('seller.netWeight'), weight(listing.verification?.netKg, 'kg')],
            [
              t('seller.netPayment'),
              <strong key="p">{money(listing.verification?.finalPayoutPaise)}</strong>,
            ],
          ]}
        />
      )}
      <SelectField label={t('seller.methodCol')} value={method} onChange={(e) => setMethod(e.target.value)}>
        {PAYMENT_METHODS.map((m) => (
          <option key={m} value={m}>
            {t(`seller.method.${m}`)}
          </option>
        ))}
      </SelectField>
      <TextField
        label={t('seller.reference')}
        value={ref}
        onChange={(e) => setRef(e.target.value)}
        hint={t('broker.refHint')}
      />
    </Modal>
  );
}
