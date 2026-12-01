import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@tanstack/react-query';
import {
  Camera,
  FlaskConical,
  ImagePlus,
  Plus,
  RotateCcw,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Card, Notice, PageHeader } from '@/components/ui';
import { SpeakButton } from '@/voice/components';
import { speakText } from '@/voice/speech';
import { resolveKeyLanguage } from '@/i18n';
import { useErrorText, useGet } from '@/lib/hooks';
import { usePrefs } from '@/lib/prefs';
import { Explain } from '@/components/explain';
import { CameraCapture } from './CameraCapture';
import { compress, fileToBitmap, photoQuality, type QualityHint } from './quality';
import s from './seller.module.scss';

const GUIDE = ['place', 'whole', 'light', 'blur', 'reference', 'angles'] as const;
const SAMPLES = [
  'wheat_straw',
  'rice_straw',
  'mustard_stalks',
  'cotton_stalks',
  'rice_husk',
  'sawdust',
  'unclear',
  'unsupported',
] as const;
interface Photo {
  url: string;
  blob: Blob;
  hint: QualityHint;
}
const MAX_PHOTOS = 3;

export default function Scan() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const errText = useErrorText();
  const { demoLiveAi, setLiveAi } = usePrefs();
  const status = useGet<{ demo: boolean; live: string | null }>('/ai/status');
  const me = useGet<any>('/users/me');
  const [cam, setCam] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [sample, setSample] = useState<string | null>(null);
  const [showSamples, setShowSamples] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const live = demoLiveAi && !!status.data?.live;

  const addCanvas = async (c: HTMLCanvasElement) => {
    const hint = photoQuality(c, c.width, c.height);
    const blob = await compress(c, c.width, c.height);
    setPhotos((p) => [...p, { url: URL.createObjectURL(blob), blob, hint }].slice(0, MAX_PHOTOS));
    setSample(null);
    setCam(false);
  };
  const onFile = async (f?: File) => {
    if (!f) return;
    const { bmp, w, h } = await fileToBitmap(f);
    const hint = photoQuality(bmp, w, h);
    const blob = await compress(bmp, w, h);
    setPhotos((p) => [...p, { url: URL.createObjectURL(blob), blob, hint }].slice(0, MAX_PHOTOS));
    setSample(null);
  };

  const scan = useMutation({
    mutationFn: async () => {
      const f = new FormData();
      f.append('mode', live ? 'live' : 'demo');
      f.append('district', me.data?.profile?.district ?? '');
      if (sample) f.append('sampleId', sample);
      photos.forEach((p, i) => f.append('images', p.blob, `photo-${i}.jpg`));
      return api.upload<any>('/ai/scan', f);
    },
    onSuccess: (r) => nav(`/seller/scan/results?id=${r._id}`),
  });

  const hasInput = photos.length > 0 || !!sample;
  const poor = photos.find((p) => p.hint.dark || p.hint.blurry);

  if (cam) return <CameraCapture onCapture={addCanvas} onClose={() => setCam(false)} />;

  return (
    <>
      <PageHeader title={t('scan.title')} intro={t('scan.intro')} introKey="scan.intro" />

      <Card className={s.modeCard}>
        <div className={s.mode} role="group" aria-label={t('scan.mode.label')}>
          <button
            type="button"
            aria-pressed={!live}
            className={!live ? s.modeOn : ''}
            onClick={() => setLiveAi(false)}
          >
            <FlaskConical size={18} aria-hidden /> {t('scan.mode.demo')}
          </button>
          <button
            type="button"
            aria-pressed={live}
            className={live ? s.modeOn : ''}
            onClick={() => setLiveAi(true)}
            disabled={!status.data?.live}
          >
            <Sparkles size={18} aria-hidden /> {t('scan.mode.live')}
          </button>
        </div>
        <p className={s.modeNote}>
          {live ? t('scan.mode.liveNote', { provider: status.data?.live }) : t('scan.mode.demoNote')}
          {!status.data?.live && ` ${t('scan.mode.liveOff')}`}
        </p>
      </Card>

      <Card>
        <h2>{t('scan.guide.title')}</h2>
        <ul className={s.guide}>
          {GUIDE.map((k) => (
            <li key={k}>
              <span>{t(`scan.guide.${k}`)}</span>
              <SpeakButton k={`scan.guide.${k}`} size="sm" />
            </li>
          ))}
        </ul>
        <Button
          variant="secondary"
          onClick={() => {
            const lang = resolveKeyLanguage('scan.guide.place');
            speakText(GUIDE.map((k) => t(`scan.guide.${k}`, { lng: lang })).join(' '), lang);
          }}
          icon={<span aria-hidden>🔊</span>}
        >
          {t('scan.guide.readAll')}
        </Button>
      </Card>

      <h2 className={s.mt}>{t('scan.input.title')}</h2>
      <div className={s.inputs}>
        <button
          type="button"
          className={`${s.bigInput} ${s.primaryInput}`}
          onClick={() => setCam(true)}
          disabled={photos.length >= MAX_PHOTOS}
        >
          <Camera size={34} aria-hidden />
          <strong>{t('scan.input.camera')}</strong>
          <small>{t('scan.input.cameraHint')}</small>
        </button>
        <button
          type="button"
          className={s.bigInput}
          onClick={() => file.current?.click()}
          disabled={photos.length >= MAX_PHOTOS}
        >
          <Upload size={34} aria-hidden />
          <strong>{t('scan.input.upload')}</strong>
          <small>{t('scan.input.uploadHint')}</small>
        </button>
        <button
          type="button"
          className={s.bigInput}
          onClick={() => setShowSamples(!showSamples)}
          aria-expanded={showSamples}
          disabled={live}
        >
          <ImagePlus size={34} aria-hidden />
          <strong>{t('scan.input.sample')}</strong>
          <small>{live ? t('scan.input.sampleDemoOnly') : t('scan.input.sampleHint')}</small>
        </button>
        <input
          ref={file}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          hidden
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>

      {showSamples && !live && (
        <Card>
          <p>{t('scan.sample.note')}</p>
          <div className={s.samples}>
            {SAMPLES.map((id) => (
              <button
                type="button"
                key={id}
                className={`${s.sample} ${sample === id ? s.picked : ''}`}
                onClick={() => {
                  setSample(id);
                  setPhotos([]);
                }}
                aria-pressed={sample === id}
              >
                <img src={`/samples/${id}.png`} alt="" loading="lazy" />
                <span>{t(`scan.sample.${id}`)}</span>
              </button>
            ))}
          </div>
        </Card>
      )}

      {(photos.length > 0 || sample) && (
        <Card>
          <h2>{t('scan.preview.title')}</h2>
          <div className={s.thumbs}>
            {sample && (
              <figure>
                <img src={`/samples/${sample}.png`} alt={t(`scan.sample.${sample}`)} />
                <figcaption>{t('scan.preview.demoSample')}</figcaption>
              </figure>
            )}
            {photos.map((p, i) => (
              <figure key={p.url}>
                <img src={p.url} alt={t('scan.preview.photo', { n: i + 1 })} />
                <figcaption>
                  {p.hint.dark && <span className={s.warn}>{t('scan.quality.dark')}</span>}
                  {p.hint.blurry && <span className={s.warn}>{t('scan.quality.blurry')}</span>}
                  {!p.hint.dark && !p.hint.blurry && <span className={s.okTxt}>{t('scan.quality.ok')}</span>}
                  <button
                    type="button"
                    onClick={() => setPhotos((x) => x.filter((_, j) => j !== i))}
                    aria-label={t('scan.preview.remove')}
                  >
                    <Trash2 size={16} aria-hidden /> {t('scan.preview.retake')}
                  </button>
                </figcaption>
              </figure>
            ))}
          </div>
          {poor && <Notice tone="warn">{t('scan.quality.advice')}</Notice>}
          {photos.length > 0 && photos.length < MAX_PHOTOS && (
            <Button variant="secondary" onClick={() => setCam(true)} icon={<Plus size={18} aria-hidden />}>
              {t('scan.preview.addAngle')}
            </Button>
          )}{' '}
          <Button
            variant="ghost"
            onClick={() => {
              setPhotos([]);
              setSample(null);
            }}
            icon={<RotateCcw size={18} aria-hidden />}
          >
            {t('scan.preview.clear')}
          </Button>
        </Card>
      )}

      {scan.error && <Notice tone="bad">{errText(scan.error)}</Notice>}
      {scan.isPending && (
        <div className={s.analysing} role="status">
          <ScanLine aria-hidden /> {live ? t('scan.analysing.live') : t('scan.analysing.demo')}
        </div>
      )}
      <Explain id="analyse">
        <Button
          size="lg"
          block
          disabled={!hasInput}
          loading={scan.isPending}
          onClick={() => scan.mutate()}
          icon={<ScanLine size={22} aria-hidden />}
        >
          {t('scan.analyse')}
        </Button>
      </Explain>
    </>
  );
}
