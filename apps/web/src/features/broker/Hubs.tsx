import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { Async } from '@/components/feedback';
import { Button, Card, Modal, PageHeader, Pill } from '@/components/ui';
import { DL, Grid } from '@/components/data';
import { SelectField, TextField } from '@/components/forms';
import { useAct, useGet } from '@/lib/hooks';
import { api } from '@/lib/api';
import { useFeature } from '@/lib/features';
import { num, weight } from '@/lib/format';
import s from './broker.module.scss';

export default function Hubs() {
  const { t } = useTranslation();
  const hubs = useGet<any[]>('/hubs');
  const inv = useGet<any[]>('/inventory');
  const [open, setOpen] = useState(false);
  const manufacturing = useFeature('manufacturing'); // pellet / briquette capability only matters when manufacturing is on
  const f = useForm({
    defaultValues: { name: '', kind: 'HUB', district: 'Kota', capacity: '', pellet: true, briquette: true },
  });
  const add = useAct(
    (v: any) =>
      api.post('/hubs', {
        name: v.name,
        kind: v.kind,
        district: v.district,
        capacityKgPerDay: v.capacity ? Number(v.capacity) : undefined,
        capabilities:
          v.kind === 'HUB' && manufacturing
            ? [v.pellet && 'PELLET', v.briquette && 'BRIQUETTE'].filter(Boolean)
            : [],
      }),
    { success: 'common.saved', onSuccess: () => setOpen(false) },
  );
  return (
    <>
      <PageHeader
        title={t('broker.nav.hubs')}
        intro={t('broker.hubsIntro')}
        speak={false}
        actions={
          <Button icon={<Plus size={18} aria-hidden />} onClick={() => setOpen(true)}>
            {t('broker.addHub')}
          </Button>
        }
      />
      <Async q={hubs}>
        {(rows) => (
          <Grid min={320}>
            {rows.map((h) => {
              const items = (inv.data ?? []).filter((i) => i.hub?._id === h._id);
              const raw = items
                .filter((i) => i.productType === 'RAW_BIOMASS')
                .reduce((x, i) => x + i.quantityKg, 0);
              const fin = items
                .filter((i) => i.productType !== 'RAW_BIOMASS')
                .reduce((x, i) => x + i.quantityKg, 0);
              return (
                <Card key={h._id}>
                  <span className={s.tag}>{t(`broker.hubKind.${h.kind}`)}</span>
                  <h3>{h.name}</h3>
                  <DL
                    items={[
                      [t('wizard.district'), h.district],
                      [
                        t('broker.capacityDay'),
                        h.capacityKgPerDay ? `${num(h.capacityKgPerDay, 0)} kg` : '-',
                      ],
                      [t('broker.dash.raw'), weight(raw)],
                      ...(manufacturing
                        ? [[t('broker.dash.processed'), weight(fin)] as [string, string]]
                        : []),
                    ]}
                  />
                  <p>
                    {manufacturing && h.capabilities.length ? (
                      h.capabilities.map((c: string) => (
                        <Pill key={c} tone="info">
                          {t(`market.types.${c}`)}
                        </Pill>
                      ))
                    ) : (
                      <Pill>{t(manufacturing ? 'broker.collectOnly' : `broker.hubRole.${h.kind}`)}</Pill>
                    )}
                  </p>
                </Card>
              );
            })}
          </Grid>
        )}
      </Async>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('broker.addHub')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button loading={add.isPending} onClick={f.handleSubmit((v) => add.mutate(v))}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <TextField label={t('broker.hubName')} {...f.register('name', { required: true })} />
        <SelectField label={t('broker.hubKindLabel')} {...f.register('kind')}>
          {['HUB', 'COLLECTION_CENTRE'].map((k) => (
            <option key={k} value={k}>
              {t(`broker.hubKind.${k}`)}
            </option>
          ))}
        </SelectField>
        <SelectField label={t('wizard.district')} {...f.register('district')}>
          {['Banswara', 'Udaipur', 'Jodhpur', 'Kota', 'Jaipur', 'Chittorgarh', 'Bhilwara', 'Ajmer'].map(
            (d) => (
              <option key={d}>{d}</option>
            ),
          )}
        </SelectField>
        <TextField label={t('broker.capacityDay')} type="number" {...f.register('capacity')} />
        {manufacturing && (
          <>
            <label className={s.note}>
              <input type="checkbox" {...f.register('pellet')} /> {t('market.types.PELLET')}
            </label>{' '}
            <label className={s.note}>
              <input type="checkbox" {...f.register('briquette')} /> {t('market.types.BRIQUETTE')}
            </label>
          </>
        )}
      </Modal>
    </>
  );
}
