import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { Async } from '@/components/feedback';
import { Button, Modal, Notice, PageHeader, StatusBadge, Timeline } from '@/components/ui';
import { DataTable, DL } from '@/components/data';
import { SelectField, TextField } from '@/components/forms';
import { useAct, useGet, useList } from '@/lib/hooks';
import { api } from '@/lib/api';
import { money, num, weight } from '@/lib/format';
import s from './broker.module.scss';

const FLOW = [
  'RAW_RECEIVED',
  'SORTING',
  'DRYING',
  'SIZE_REDUCTION',
  'PROCESSING',
  'QUALITY_CHECK',
  'COMPLETED',
] as const;

export default function Batches() {
  const { t } = useTranslation();
  const q = useList<any>('/processing/batches?limit=50');
  const cfg = useGet<any>('/processing/config');
  const [create, setCreate] = useState(false);
  const [done, setDone] = useState<any>(null);
  const adv = useAct(
    (v: { id: string; to: string; body?: any }) =>
      api.post(`/processing/batches/${v.id}/advance`, { to: v.to, ...v.body }),
    { success: 'common.saved' },
  );
  return (
    <>
      <PageHeader
        title={t('broker.nav.batches')}
        intro={t('broker.batchesIntro')}
        speak={false}
        actions={
          <Button icon={<Plus size={18} aria-hidden />} onClick={() => setCreate(true)}>
            {t('broker.newBatch')}
          </Button>
        }
      />
      <Notice tone="info">{t('broker.cbgSeparate')}</Notice>
      {cfg.data && (
        <p className={s.note}>
          {t('broker.yieldAssumption', {
            pellet: cfg.data.conversionYields.PELLET * 100,
            briquette: cfg.data.conversionYields.BRIQUETTE * 100,
            cost: money(cfg.data.processingCostPaisePerKgInput, { maximumFractionDigits: 2 }),
          })}
        </p>
      )}
      <Async q={q} empty={(d) => !d.data.length}>
        {(d) => (
          <DataTable
            caption={t('broker.nav.batches')}
            rows={d.data}
            columns={[
              {
                key: 'c',
                header: t('quote.ref'),
                render: (r) => (
                  <>
                    <strong>{r.code}</strong>
                    <br />
                    <small>{r.hub?.name}</small>
                  </>
                ),
              },
              { key: 'm', header: t('wizard.material'), render: (r) => t(`biomass.${r.category}`) },
              { key: 'o', header: t('broker.output'), render: (r) => t(`market.types.${r.outputType}`) },
              { key: 'i', header: t('broker.inputKg'), render: (r) => weight(r.inputKg, 'kg'), align: 'end' },
              {
                key: 'a',
                header: t('broker.actualOutput'),
                render: (r) =>
                  r.actualOutputKg ? (
                    <>
                      <strong>{weight(r.actualOutputKg, 'kg')}</strong>
                      <br />
                      <small>
                        {t('broker.loss')}: {num(r.lossKg ?? 0, 0)} kg ·{' '}
                        {money((r.processingCostPaise ?? 0) + (r.otherCostPaise ?? 0))}
                      </small>
                    </>
                  ) : (
                    <>
                      ~{weight(r.expectedOutputKg, 'kg')}
                      <br />
                      <small>
                        {t('broker.cost')}: {money((r.processingCostPaise ?? 0) + (r.otherCostPaise ?? 0))}
                      </small>
                    </>
                  ),
                align: 'end',
              },
              {
                key: 's',
                header: t('broker.stage'),
                render: (r) => <StatusBadge status={r.stage} label={t(`stage.${r.stage}`)} />,
              },
              {
                key: 'n',
                header: '',
                render: (r) => {
                  const i = FLOW.indexOf(r.stage);
                  if (r.stage === 'COMPLETED' || r.stage === 'CANCELLED') return null;
                  const next = FLOW[i + 1];
                  return (
                    <div className={s.rowActions}>
                      {next === 'COMPLETED' ? (
                        <Button onClick={() => setDone(r)}>{t('broker.completeBatch')}</Button>
                      ) : (
                        <Button onClick={() => adv.mutate({ id: r._id, to: next })}>
                          {t('broker.moveTo', { stage: t(`stage.${next}`) })}
                        </Button>
                      )}
                      <Button variant="danger" onClick={() => adv.mutate({ id: r._id, to: 'CANCELLED' })}>
                        {t('common.cancel')}
                      </Button>
                    </div>
                  );
                },
              },
            ]}
          />
        )}
      </Async>
      {create && <CreateBatch onClose={() => setCreate(false)} />}
      {done && <CompleteBatch b={done} onClose={() => setDone(null)} />}
      <h2>{t('broker.stagesTitle')}</h2>
      <Timeline items={FLOW.map((f) => ({ key: f, label: t(`stage.${f}`), state: 'todo' as const }))} />
    </>
  );
}

function CreateBatch({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const hubs = useGet<any[]>('/hubs');
  const inv = useGet<any[]>('/inventory');
  const [v, setV] = useState({ hubId: '', category: '', out: 'PELLET', kg: '' });
  const raw = (inv.data ?? []).filter(
    (i) => i.productType === 'RAW_BIOMASS' && i.hub?._id === v.hubId && i.availableKg > 0,
  );
  const stock = raw.find((i) => i.category === v.category);
  const go = useAct(
    () =>
      api.post('/processing/batches', {
        hubId: v.hubId,
        category: v.category,
        outputType: v.out,
        inputKg: Number(v.kg),
      }),
    { success: 'common.saved', onSuccess: onClose },
  );
  return (
    <Modal
      open
      onClose={onClose}
      title={t('broker.newBatch')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            disabled={!stock || !(Number(v.kg) > 0) || Number(v.kg) > stock.availableKg}
            loading={go.isPending}
            onClick={() => go.mutate()}
          >
            {t('broker.startBatch')}
          </Button>
        </>
      }
    >
      <SelectField
        label={t('broker.hub')}
        value={v.hubId}
        onChange={(e) => setV({ ...v, hubId: e.target.value, category: '' })}
      >
        <option value="">{t('scan.edit.choose')}</option>
        {hubs.data
          ?.filter((h) => h.kind === 'HUB')
          .map((h) => (
            <option key={h._id} value={h._id}>
              {h.name}
            </option>
          ))}
      </SelectField>
      <SelectField
        label={t('wizard.material')}
        value={v.category}
        onChange={(e) => setV({ ...v, category: e.target.value })}
      >
        <option value="">{t('scan.edit.choose')}</option>
        {raw.map((i) => (
          <option key={i.category} value={i.category}>
            {t(`biomass.${i.category}`)} ({num(i.availableKg, 0)} kg)
          </option>
        ))}
      </SelectField>
      {v.hubId && !raw.length && <Notice tone="warn">{t('broker.noRaw')}</Notice>}
      <SelectField
        label={t('broker.output')}
        value={v.out}
        onChange={(e) => setV({ ...v, out: e.target.value })}
      >
        {['PELLET', 'BRIQUETTE'].map((o) => (
          <option key={o} value={o}>
            {t(`market.types.${o}`)}
          </option>
        ))}
      </SelectField>
      <TextField
        label={t('broker.inputKg')}
        type="number"
        min="1"
        max={stock?.availableKg}
        value={v.kg}
        onChange={(e) => setV({ ...v, kg: e.target.value })}
        hint={stock ? t('broker.availableRaw', { kg: num(stock.availableKg, 0) }) : undefined}
      />
      <p className={s.note}>{t('broker.consumeNote')}</p>
    </Modal>
  );
}

function CompleteBatch({ b, onClose }: { b: any; onClose: () => void }) {
  const { t } = useTranslation();
  const [out, setOut] = useState(String(b.expectedOutputKg ?? ''));
  const [other, setOther] = useState('');
  const go = useAct(
    () =>
      api.post(`/processing/batches/${b._id}/advance`, {
        to: 'COMPLETED',
        actualOutputKg: Number(out),
        otherCostPaise: other ? Math.round(Number(other) * 100) : undefined,
      }),
    { success: 'common.saved', onSuccess: onClose },
  );
  return (
    <Modal
      open
      onClose={onClose}
      title={t('broker.completeBatch')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={go.isPending} onClick={() => go.mutate()}>
            {t('broker.completeBatch')}
          </Button>
        </>
      }
    >
      <DL
        items={[
          [t('broker.inputKg'), weight(b.inputKg, 'kg')],
          [t('broker.expectedOutput'), weight(b.expectedOutputKg, 'kg')],
        ]}
      />
      <TextField
        label={t('broker.actualOutput')}
        type="number"
        min="1"
        max={b.inputKg}
        value={out}
        onChange={(e) => setOut(e.target.value)}
        hint={t('broker.lossHint')}
      />
      <TextField
        label={t('broker.otherCost')}
        type="number"
        min="0"
        value={other}
        onChange={(e) => setOther(e.target.value)}
      />
      <p className={s.note}>{t('broker.completeNote')}</p>
    </Modal>
  );
}
