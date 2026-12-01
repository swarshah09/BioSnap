import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, ArrowRight, Camera, CircleCheck, LocateFixed, Save } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Card, LinkButton, Notice, PageHeader, Stepper, DL } from './wizardUi';
import { SelectField, TextField } from '@/components/forms';
import { Explain } from '@/components/explain';
import { SpeakButton } from '@/voice/components';
import { useAct, useGet } from '@/lib/hooks';
import { date as fmtDate, kgRange, money, moneyRange } from '@/lib/format';
import { toast } from '@/components/feedback';
import { imageSrc, useCategories, useMaterialName } from './shared';
import s from './seller.module.scss';

const STEPS = ['photo', 'type', 'quantity', 'earnings', 'location', 'date', 'review', 'done'] as const;
const DISTRICTS = ['Banswara', 'Udaipur', 'Jodhpur', 'Kota', 'Jaipur', 'Chittorgarh', 'Bhilwara', 'Ajmer'];

const schema = z
  .object({
    category: z.string().min(1, 'validation.required'),
    kgMin: z.coerce.number({ invalid_type_error: 'validation.number' }).positive('validation.number'),
    kgMax: z.coerce.number({ invalid_type_error: 'validation.number' }).positive('validation.number'),
    contamination: z.string(),
    district: z.string().trim().min(2, 'validation.required'),
    village: z.string().trim().optional(),
    date: z.string().min(1, 'validation.required'),
  })
  .refine((v) => v.kgMax >= v.kgMin, { path: ['kgMax'], message: 'validation.rangeOrder' });
interface FormV {
  category: string;
  kgMin: string | number;
  kgMax: string | number;
  contamination: string;
  district: string;
  village?: string;
  date: string;
}

const FIELDS: Record<(typeof STEPS)[number], (keyof FormV)[]> = {
  photo: [],
  type: ['category'],
  quantity: ['kgMin', 'kgMax'],
  earnings: [],
  location: ['district'],
  date: ['date'],
  review: [],
  done: [],
};

export default function ListingWizard() {
  const { t } = useTranslation();
  const [sp] = useSearchParams();
  const name = useMaterialName();
  const cats = useCategories();
  const scanId = sp.get('scan');
  const draftParam = sp.get('draft');
  const scan = useGet<any>(scanId ? `/ai/scans/${scanId}` : null);
  const draft = useGet<any>(draftParam ? `/listings/${draftParam}` : null);
  const me = useGet<any>('/users/me');
  const [step, setStep] = useState(0);
  const [draftId, setDraftId] = useState<string | undefined>(draftParam ?? undefined);
  const [requestPickup, setRequestPickup] = useState(true);
  const [geo, setGeo] = useState<{ lat?: number; lng?: number; err?: boolean }>({});
  const [created, setCreated] = useState<any>(null);
  const tomorrow = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);

  const f = useForm<FormV>({
    resolver: zodResolver(schema) as any,
    defaultValues: {
      category: '',
      kgMin: '',
      kgMax: '',
      contamination: 'unknown',
      district: '',
      village: '',
      date: tomorrow,
    },
  });
  const v = f.watch();

  // Prefill from the scan or from a saved draft (resume where the farmer left off).
  useEffect(() => {
    const sc = scan.data;
    if (sc && !draftParam)
      f.reset({
        ...f.getValues(),
        category: ['unclear', 'unsupported'].includes(sc.category) ? '' : sc.category,
        kgMin: String(sc.estimate?.kg?.min ?? ''),
        kgMax: String(sc.estimate?.kg?.max ?? ''),
        contamination: sc.analysis?.contamination ?? 'unknown',
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scan.data]);
  useEffect(() => {
    const d = draft.data;
    if (d) {
      f.reset({
        category: d.category,
        kgMin: String(d.estimatedKg?.min ?? ''),
        kgMax: String(d.estimatedKg?.max ?? ''),
        contamination: d.contamination ?? 'unknown',
        district: d.address?.district ?? '',
        village: d.address?.village ?? '',
        date: (d.preferredPickupDate ?? tomorrow).slice(0, 10),
      });
      setGeo({ lat: d.address?.lat, lng: d.address?.lng });
      setStep(Math.max(step, 2));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.data]);
  useEffect(() => {
    const d = me.data?.profile?.district;
    if (d && !f.getValues('district')) f.setValue('district', d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.data]);
  useEffect(() => {
    if (sp.get('pickup') && scan.data) setStep((x) => Math.max(x, 1));
  }, [sp, scan.data]);

  const ready = Number(v.kgMin) > 0 && Number(v.kgMax) >= Number(v.kgMin) && !!v.category;
  const est = useGet<any>(
    ready
      ? `/prices/estimate?category=${v.category}&minKg=${v.kgMin}&maxKg=${v.kgMax}&district=${encodeURIComponent(v.district ?? '')}&contamination=${v.contamination}`
      : null,
  );

  const body = () => {
    const x = f.getValues();
    return {
      scanId: scanId ?? draft.data?.scan ?? undefined,
      category: x.category,
      estimatedKgMin: Number(x.kgMin),
      estimatedKgMax: Number(x.kgMax),
      contamination: x.contamination,
      address: x.district
        ? {
            label: 'Farm',
            district: x.district,
            village: x.village || undefined,
            state: 'Rajasthan',
            country: 'IN',
            lat: geo.lat,
            lng: geo.lng,
          }
        : undefined,
      preferredPickupDate: x.date ? new Date(x.date).toISOString() : undefined,
    };
  };
  const saveDraft = useAct(async () =>
    draftId
      ? api.patch(`/listings/${draftId}`, body())
      : api.post('/listings', body()).then((r) => {
          setDraftId(r._id);
          return r;
        }),
  );
  const submit = useAct(
    async () => {
      const d: any = await saveDraft.mutateAsync();
      return api.post(`/listings/${d._id}/submit`, { requestPickup });
    },
    {
      onSuccess: (r) => {
        setCreated(r);
        setStep(7);
      },
    },
  );

  const key = STEPS[step];
  const next = async () => {
    if (!(await f.trigger(FIELDS[key] as any))) return;
    if (key === 'quantity' || key === 'location' || key === 'date')
      await saveDraft
        .mutateAsync()
        .then(() => toast(t('wizard.saved'), 'good'))
        .catch(() => undefined);
    setStep(step + 1);
  };
  const locate = () => {
    if (!navigator.geolocation) return setGeo({ err: true });
    navigator.geolocation.getCurrentPosition(
      (p) => setGeo({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setGeo({ err: true }),
      { timeout: 10000 },
    );
  };
  const e = f.formState.errors;
  const labels = useMemo(() => STEPS.slice(0, 7).map((k) => t(`wizard.steps.${k}.title`)), [t]);

  return (
    <>
      <PageHeader title={t('wizard.title')} speak={false} />
      {key !== 'done' && <Stepper steps={labels} current={Math.min(step, 6)} />}
      {key !== 'done' && (
        <Card className={s.stepCard}>
          <div className={s.stepHead}>
            <h2>{t(`wizard.steps.${key}.title`)}</h2>
            <SpeakButton k={`wizard.steps.${key}.help`} />
          </div>
          <p className={s.help}>{t(`wizard.steps.${key}.help`)}</p>

          {key === 'photo' &&
            (scan.data?.images?.[0] ? (
              <figure className={s.wizImg}>
                <img src={imageSrc(scan.data.images[0])} alt={t('scan.result.photoAlt')} />
                <figcaption>
                  {name(scan.data.category)} ·{' '}
                  {kgRange(scan.data.estimate?.kg?.min, scan.data.estimate?.kg?.max)}
                </figcaption>
              </figure>
            ) : (
              <Notice tone="info">
                <div>
                  {t('wizard.noScan')}
                  <div className={s.actionsRow}>
                    <LinkButton to="/seller/scan" icon={<Camera size={18} aria-hidden />}>
                      {t('seller.scanMyWaste')}
                    </LinkButton>
                  </div>
                </div>
              </Notice>
            ))}

          {key === 'type' && (
            <SelectField
              label={t('wizard.material')}
              error={e.category?.message as string}
              {...f.register('category')}
            >
              <option value="">{t('scan.edit.choose')}</option>
              {cats.data?.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {name(c.slug)}
                </option>
              ))}
            </SelectField>
          )}

          {key === 'quantity' && (
            <>
              <div className={s.row3}>
                <TextField
                  label={t('wizard.kgMin')}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  error={e.kgMin?.message as string}
                  {...f.register('kgMin')}
                />
                <TextField
                  label={t('wizard.kgMax')}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  error={e.kgMax?.message as string}
                  {...f.register('kgMax')}
                />
              </div>
              <p className={s.hint}>{t('wizard.qtyNote')}</p>
              <p>
                <Link to={scanId ? `/seller/scan/results?id=${scanId}` : '/seller/scan'}>
                  {t('wizard.reestimate')}
                </Link>
              </p>
            </>
          )}

          {key === 'earnings' &&
            (est.isLoading ? (
              <p>{t('common.loading')}</p>
            ) : est.data?.available ? (
              <>
                <p className={s.bigSentence}>
                  {t('scan.result.found', {
                    material: name(v.category),
                    min: money(est.data.netPaise.min),
                    max: money(est.data.netPaise.max),
                  })}
                </p>
                <DL
                  items={[
                    [t('wizard.qty'), kgRange(Number(v.kgMin), Number(v.kgMax))],
                    [t('scan.price.perKg'), money(est.data.perKgPaise, { maximumFractionDigits: 2 })],
                    [t('scan.price.gross'), moneyRange(est.data.grossPaise.min, est.data.grossPaise.max)],
                    [t('scan.price.net'), moneyRange(est.data.netPaise.min, est.data.netPaise.max)],
                    [t('scan.price.updated'), fmtDate(est.data.priceUpdatedAt)],
                  ]}
                />
                <Notice tone="info">{t('scan.result.final')}</Notice>
              </>
            ) : (
              <Notice tone="warn">{t('wizard.noPrice')}</Notice>
            ))}

          {key === 'location' && (
            <>
              <TextField
                label={t('wizard.district')}
                list="districts"
                error={e.district?.message as string}
                {...f.register('district')}
              />
              <datalist id="districts">
                {DISTRICTS.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
              <TextField label={t('wizard.village')} {...f.register('village')} />
              <Explain id="location">
                <Button variant="secondary" onClick={locate} icon={<LocateFixed size={18} aria-hidden />}>
                  {t('wizard.useLocation')}
                </Button>
              </Explain>
              {geo.lat != null && <Notice tone="good">{t('wizard.located')}</Notice>}
              {geo.err && <Notice tone="warn">{t('wizard.locationDenied')}</Notice>}
            </>
          )}

          {key === 'date' && (
            <>
              <TextField
                label={t('wizard.pickupDate')}
                type="date"
                min={tomorrow}
                error={e.date?.message as string}
                {...f.register('date')}
              />
              <label className={s.check}>
                <input
                  type="checkbox"
                  checked={requestPickup}
                  onChange={(x) => setRequestPickup(x.target.checked)}
                />{' '}
                <span>{t('wizard.requestPickup')}</span>
              </label>
            </>
          )}

          {key === 'review' && (
            <>
              <DL
                items={[
                  [t('wizard.material'), name(v.category)],
                  [t('wizard.qty'), kgRange(Number(v.kgMin), Number(v.kgMax))],
                  [
                    t('seller.estEarnings'),
                    est.data?.available ? moneyRange(est.data.netPaise.min, est.data.netPaise.max) : '-',
                  ],
                  [t('wizard.district'), `${v.village ? v.village + ', ' : ''}${v.district}`],
                  [t('wizard.pickupDate'), requestPickup ? fmtDate(v.date) : t('wizard.noPickup')],
                ]}
              />
              <Notice tone="info">{t('scan.result.final')}</Notice>
              <Explain id="submitListing">
                <Button
                  size="lg"
                  block
                  loading={submit.isPending || saveDraft.isPending}
                  onClick={() => submit.mutate()}
                  icon={<CircleCheck size={22} aria-hidden />}
                >
                  {t('wizard.submit')}
                </Button>
              </Explain>
            </>
          )}

          <div className={s.nav}>
            {step > 0 && (
              <Button
                variant="secondary"
                size="lg"
                onClick={() => setStep(step - 1)}
                icon={<ArrowLeft size={20} aria-hidden />}
              >
                {t('common.back')}
              </Button>
            )}
            {key !== 'review' && (
              <Button
                size="lg"
                onClick={next}
                disabled={
                  (key === 'photo' && !scan.data && !draft.data) ||
                  (key === 'earnings' && !est.data?.available)
                }
                icon={<ArrowRight size={20} aria-hidden />}
                loading={saveDraft.isPending}
              >
                {t('common.next')}
              </Button>
            )}
          </div>
          {draftId && (
            <p className={s.hint}>
              <Save size={14} aria-hidden /> {t('wizard.draftSaved')}
            </p>
          )}
        </Card>
      )}

      {key === 'done' && created && (
        <Card className={s.done}>
          <CircleCheck size={56} color="var(--green)" aria-hidden />
          <h2>{t('wizard.steps.done.title')}</h2>
          <p className={s.bigSentence}>
            {t('wizard.doneText', { code: created.code })}{' '}
            <SpeakButton k="wizard.doneText" params={{ code: created.code }} />
          </p>
          <ol className={s.nextList}>
            {(t('wizard.nextSteps', { returnObjects: true }) as string[]).map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
          <div className={s.actions}>
            <LinkButton to={`/seller/listings/${created._id}`} size="lg">
              {t('wizard.viewListing')}
            </LinkButton>
            <LinkButton to="/seller/dashboard" variant="secondary" size="lg">
              {t('nav.home')}
            </LinkButton>
          </div>
        </Card>
      )}
    </>
  );
}
