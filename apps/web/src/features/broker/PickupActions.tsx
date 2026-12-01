import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Modal, Notice } from '@/components/ui';
import { DL } from '@/components/data';
import { SelectField, TextAreaField, TextField } from '@/components/forms';
import { useAct, useGet } from '@/lib/hooks';
import { api } from '@/lib/api';
import { kgRange, money, num, weight } from '@/lib/format';
import { PayModal } from './PayModal';
import s from './broker.module.scss';

type Modalkind = 'assign' | 'verify' | 'hub' | 'pay' | null;

/** The next operational step for a pickup, as buttons + the modals they need. Shared by Pickups and Logistics. */
export function PickupActions({ p }: { p: any }) {
  const { t } = useTranslation();
  const [m, setM] = useState<Modalkind>(null);
  const close = () => setM(null);
  const simple = useAct((verb: string) => api.post(`/pickups/${p._id}/${verb}`), { success: 'common.saved' });
  const delivered = !!p.listing?.hubDelivery?.at;
  const verified = ['WEIGHT_VERIFIED', 'COMPLETED'].includes(p.status);
  return (
    <div className={s.rowActions} onClick={(e) => e.stopPropagation()}>
      {['REQUESTED', 'UNDER_REVIEW'].includes(p.status) && (
        <span className={s.note}>{t('broker.approveFirst')}</span>
      )}
      {p.status === 'CONFIRMED' && (
        <Button onClick={() => setM('assign')}>{t('broker.assignVehicle')}</Button>
      )}
      {p.status === 'VEHICLE_ASSIGNED' && (
        <Button loading={simple.isPending} onClick={() => simple.mutate('dispatch')}>
          {t('broker.dispatch')}
        </Button>
      )}
      {p.status === 'ON_THE_WAY' && (
        <Button loading={simple.isPending} onClick={() => simple.mutate('collect')}>
          {t('broker.markCollected')}
        </Button>
      )}
      {p.status === 'COLLECTED' && <Button onClick={() => setM('verify')}>{t('broker.verifyWeight')}</Button>}
      {p.status === 'WEIGHT_VERIFIED' && (
        <Button variant="gold" onClick={() => setM('pay')}>
          {t('broker.recordPayment')}
        </Button>
      )}
      {verified && !delivered && (
        <Button variant="secondary" onClick={() => setM('hub')}>
          {t('broker.deliverToHub')}
        </Button>
      )}
      {verified && delivered && <span className={s.note}>{t('broker.atHub')}</span>}
      {m === 'assign' && <AssignModal p={p} onClose={close} />}
      {m === 'verify' && <VerifyModal p={p} onClose={close} />}
      {m === 'hub' && <HubModal p={p} onClose={close} />}
      {m === 'pay' && <PayModal listing={p.listing} onClose={close} />}
    </div>
  );
}

function AssignModal({ p, onClose }: { p: any; onClose: () => void }) {
  const { t } = useTranslation();
  const vehicles = useGet<any[]>('/vehicles');
  const [v, setV] = useState({
    vehicleId: '',
    date: (p.scheduledDate ?? p.requestedDate ?? new Date().toISOString()).slice(0, 10),
    name: '',
    phone: '',
    km: '',
    cost: '',
  });
  const set = (k: string, val: string) => setV((x) => ({ ...x, [k]: val }));
  const suggest = async () => {
    if (Number(v.km) > 0) {
      const r = await api.get<any>(`/pickups/${p._id}/suggest-cost?distanceKm=${v.km}`);
      set('cost', String(r.transportCostPaise / 100));
    }
  };
  const go = useAct(
    () =>
      api.post(`/pickups/${p._id}/assign`, {
        vehicleId: v.vehicleId,
        scheduledDate: new Date(v.date).toISOString(),
        collector: v.name ? { name: v.name, phone: v.phone || undefined } : undefined,
        estimatedDistanceKm: v.km ? Number(v.km) : undefined,
        transportCostPaise: v.cost ? Math.round(Number(v.cost) * 100) : undefined,
      }),
    { success: 'common.saved', onSuccess: onClose },
  );
  const avail = (vehicles.data ?? []).filter((x) => x.status === 'AVAILABLE');
  return (
    <Modal
      open
      onClose={onClose}
      title={t('broker.assignVehicle')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button disabled={!v.vehicleId} loading={go.isPending} onClick={() => go.mutate()}>
            {t('broker.assignVehicle')}
          </Button>
        </>
      }
    >
      <SelectField
        label={t('seller.vehicle')}
        value={v.vehicleId}
        onChange={(e) => {
          const x = vehicles.data?.find((q) => q._id === e.target.value);
          set('vehicleId', e.target.value);
          if (x) {
            set('name', x.driver?.name ?? '');
            set('phone', x.driver?.phone ?? '');
          }
        }}
      >
        <option value="">{t('scan.edit.choose')}</option>
        {avail.map((x) => (
          <option key={x._id} value={x._id}>
            {x.regNo} · {x.type} · {num(x.capacityKg, 0)} kg
          </option>
        ))}
      </SelectField>
      {!avail.length && <Notice tone="warn">{t('broker.noVehicles')}</Notice>}
      <div className={s.form2}>
        <TextField
          label={t('broker.scheduleDate')}
          type="date"
          value={v.date}
          onChange={(e) => set('date', e.target.value)}
        />
        <TextField
          label={t('broker.collector')}
          value={v.name}
          onChange={(e) => set('name', e.target.value)}
        />
        <TextField label={t('seller.phone')} value={v.phone} onChange={(e) => set('phone', e.target.value)} />
        <TextField
          label={t('broker.distanceKm')}
          type="number"
          min="0"
          value={v.km}
          onChange={(e) => set('km', e.target.value)}
          onBlur={suggest}
        />
        <TextField
          label={t('broker.transportCost')}
          type="number"
          min="0"
          value={v.cost}
          onChange={(e) => set('cost', e.target.value)}
          hint={t('broker.costHint')}
        />
      </div>
      <p className={s.note}>{t('broker.noGps')}</p>
    </Modal>
  );
}

function VerifyModal({ p, onClose }: { p: any; onClose: () => void }) {
  const { t } = useTranslation();
  const [v, setV] = useState({ gross: '', tare: '', grade: 'A', moisture: '', ded: '', notes: '' });
  const [result, setResult] = useState<any>(null);
  const set = (k: string, val: string) => setV((x) => ({ ...x, [k]: val }));
  const go = useAct(
    () =>
      api.post(`/pickups/${p._id}/verify`, {
        grossKg: Number(v.gross),
        tareKg: Number(v.tare || 0),
        grade: v.grade,
        moisturePct: v.moisture ? Number(v.moisture) : undefined,
        deductionsPaise: v.ded ? Math.round(Number(v.ded) * 100) : 0,
        notes: v.notes || undefined,
      }),
    { onSuccess: (r: any) => setResult(r) },
  );
  const net = Number(v.gross) - Number(v.tare || 0);
  return (
    <Modal
      open
      onClose={onClose}
      title={t('broker.verifyWeight')}
      footer={
        result ? (
          <Button onClick={onClose}>{t('common.close')}</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              disabled={!(Number(v.gross) > 0) || net <= 0}
              loading={go.isPending}
              onClick={() => go.mutate()}
            >
              {t('broker.verifyAndCalc')}
            </Button>
          </>
        )
      }
    >
      {result ? (
        <>
          <Notice tone="good">{t('broker.verified')}</Notice>
          <DL
            items={[
              [t('seller.netWeight'), weight(result.breakdown.netKg, 'kg')],
              [t('seller.grossValue'), money(result.breakdown.grossValuePaise)],
              [t('broker.gradeDeduction'), `− ${money(result.breakdown.gradeDeductionPaise)}`],
              [t('broker.moistureDeduction'), `− ${money(result.breakdown.moistureDeductionPaise)}`],
              [t('seller.deductions'), `− ${money(result.breakdown.deductionsPaise)}`],
              [t('seller.netPayment'), <strong key="n">{money(result.breakdown.finalPayoutPaise)}</strong>],
              [
                t('broker.estVsActual'),
                result.estimationDelta
                  ? `${num(result.estimationDelta.estimatedMidKg, 0)} → ${num(result.estimationDelta.verifiedKg, 0)} kg (${result.estimationDelta.differencePct}%)`
                  : '-',
              ],
            ]}
          />
          <p className={s.note}>{t('broker.learnNote')}</p>
        </>
      ) : (
        <>
          <DL
            items={[
              [t('broker.aiEstimate'), kgRange(p.listing?.estimatedKg?.min, p.listing?.estimatedKg?.max)],
              [
                t('seller.agreedRate'),
                p.listing?.lockedRatePaisePerKg != null
                  ? `${money(p.listing.lockedRatePaisePerKg, { maximumFractionDigits: 2 })}/kg`
                  : '-',
              ],
            ]}
          />
          <div className={s.form2}>
            <TextField
              label={t('seller.grossWeight')}
              type="number"
              min="0"
              value={v.gross}
              onChange={(e) => set('gross', e.target.value)}
            />
            <TextField
              label={t('seller.tare')}
              type="number"
              min="0"
              value={v.tare}
              onChange={(e) => set('tare', e.target.value)}
            />
            <SelectField
              label={t('seller.grade')}
              value={v.grade}
              onChange={(e) => set('grade', e.target.value)}
            >
              {['A', 'B', 'C'].map((g) => (
                <option key={g}>{g}</option>
              ))}
            </SelectField>
            <TextField
              label={t('broker.moisturePct')}
              type="number"
              min="0"
              max="80"
              value={v.moisture}
              onChange={(e) => set('moisture', e.target.value)}
              hint={t('broker.moistureHint')}
            />
            <TextField
              label={t('broker.otherDeductions')}
              type="number"
              min="0"
              value={v.ded}
              onChange={(e) => set('ded', e.target.value)}
            />
          </div>
          {net > 0 && (
            <p className={s.preview}>
              {t('seller.netWeight')}: <strong>{num(net, 1)} kg</strong>
            </p>
          )}
          <TextAreaField
            label={t('broker.notes')}
            value={v.notes}
            onChange={(e) => set('notes', e.target.value)}
          />
        </>
      )}
    </Modal>
  );
}

function HubModal({ p, onClose }: { p: any; onClose: () => void }) {
  const { t } = useTranslation();
  const hubs = useGet<any[]>('/hubs');
  const [hub, setHub] = useState('');
  const go = useAct(() => api.post(`/pickups/${p._id}/deliver-to-hub`, { hubId: hub }), {
    success: 'common.saved',
    onSuccess: onClose,
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={t('broker.deliverToHub')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button disabled={!hub} loading={go.isPending} onClick={() => go.mutate()}>
            {t('broker.deliverToHub')}
          </Button>
        </>
      }
    >
      <p>{t('broker.deliverText', { kg: weight(p.listing?.verification?.netKg, 'kg') })}</p>
      <SelectField label={t('broker.hub')} value={hub} onChange={(e) => setHub(e.target.value)}>
        <option value="">{t('scan.edit.choose')}</option>
        {hubs.data?.map((h) => (
          <option key={h._id} value={h._id}>
            {h.name}
          </option>
        ))}
      </SelectField>
    </Modal>
  );
}
