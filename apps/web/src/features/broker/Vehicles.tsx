import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { Async } from '@/components/feedback';
import { Button, Modal, PageHeader, StatusBadge } from '@/components/ui';
import { DataTable } from '@/components/data';
import { TextField } from '@/components/forms';
import { useAct, useGet } from '@/lib/hooks';
import { api } from '@/lib/api';
import { num } from '@/lib/format';
import s from './broker.module.scss';

export default function Vehicles() {
  const { t } = useTranslation();
  const q = useGet<any[]>('/vehicles');
  const [open, setOpen] = useState(false);
  const f = useForm({
    defaultValues: { regNo: '', type: 'Mini truck', capacityKg: '', driverName: '', driverPhone: '' },
  });
  const add = useAct(
    (v: any) =>
      api.post('/vehicles', {
        regNo: v.regNo,
        type: v.type,
        capacityKg: Number(v.capacityKg),
        driver: { name: v.driverName, phone: v.driverPhone },
      }),
    {
      success: 'common.saved',
      onSuccess: () => {
        setOpen(false);
        f.reset();
      },
    },
  );
  const tog = useAct(
    (v: { id: string; status: string }) => api.patch(`/vehicles/${v.id}`, { status: v.status }),
    { success: 'common.saved' },
  );
  return (
    <>
      <PageHeader
        title={t('broker.nav.vehicles')}
        intro={t('broker.vehiclesIntro')}
        speak={false}
        actions={
          <Button icon={<Plus size={18} aria-hidden />} onClick={() => setOpen(true)}>
            {t('broker.addVehicle')}
          </Button>
        }
      />
      <Async q={q} empty={(d) => !d.length}>
        {(rows) => (
          <DataTable
            caption={t('broker.nav.vehicles')}
            rows={rows}
            columns={[
              { key: 'r', header: t('broker.regNo'), render: (r) => r.regNo },
              { key: 't', header: t('broker.vehicleType'), render: (r) => r.type },
              {
                key: 'c',
                header: t('broker.capacity'),
                render: (r) => `${num(r.capacityKg, 0)} kg`,
                align: 'end',
              },
              {
                key: 'd',
                header: t('seller.driver'),
                render: (r) => `${r.driver?.name} · ${r.driver?.phone}`,
                hideOnMobile: true,
              },
              { key: 's', header: t('seller.statusCol'), render: (r) => <StatusBadge status={r.status} /> },
              {
                key: 'a',
                header: '',
                render: (r) =>
                  r.status !== 'ASSIGNED' && (
                    <div className={s.rowActions}>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          tog.mutate({
                            id: r._id,
                            status: r.status === 'AVAILABLE' ? 'MAINTENANCE' : 'AVAILABLE',
                          })
                        }
                      >
                        {r.status === 'AVAILABLE' ? t('broker.markMaintenance') : t('broker.markAvailable')}
                      </Button>
                    </div>
                  ),
              },
            ]}
          />
        )}
      </Async>
      <p className={s.note}>{t('broker.driversFictional')}</p>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('broker.addVehicle')}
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
        <div className={s.form2}>
          <TextField label={t('broker.regNo')} {...f.register('regNo', { required: true })} />
          <TextField label={t('broker.vehicleType')} {...f.register('type')} />
          <TextField
            label={t('broker.capacity')}
            type="number"
            {...f.register('capacityKg', { required: true })}
          />
          <TextField label={t('seller.driver')} {...f.register('driverName', { required: true })} />
          <TextField label={t('seller.phone')} {...f.register('driverPhone', { required: true })} />
        </div>
      </Modal>
    </>
  );
}
