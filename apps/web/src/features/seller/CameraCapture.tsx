import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, Zap, ZapOff, X } from 'lucide-react';
import { Button, Notice } from '@/components/ui';
import { SpeakButton } from '@/voice/components';
import s from './seller.module.scss';

type CamError = 'insecure' | 'unsupported' | 'denied' | 'notfound' | 'inuse' | 'other';

/**
 * Live camera via getUserMedia (rear camera preferred on phones). Camera permission is requested ONLY after the user
 * presses "Start camera" (explicit consent), and every failure mode has its own plain-language message.
 */
export function CameraCapture({
  onCapture,
  onClose,
}: {
  onCapture: (c: HTMLCanvasElement) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [error, setError] = useState<CamError | null>(null);
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState<{ supported: boolean; on: boolean }>({ supported: false, on: false });

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((tr) => tr.stop());
    stream.current = null;
    setReady(false);
  }, []);
  useEffect(() => stop, [stop]);

  const start = async () => {
    setError(null);
    if (!window.isSecureContext) return setError('insecure');
    if (!navigator.mediaDevices?.getUserMedia) return setError('unsupported');
    try {
      const st = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      stream.current = st;
      if (video.current) {
        video.current.srcObject = st;
        await video.current.play();
      }
      const caps = (st.getVideoTracks()[0]?.getCapabilities?.() ?? {}) as any;
      setTorch({ supported: !!caps.torch, on: false });
      setReady(true);
    } catch (e: any) {
      const n = e?.name;
      setError(
        n === 'NotAllowedError' || n === 'SecurityError'
          ? 'denied'
          : n === 'NotFoundError' || n === 'OverconstrainedError'
            ? 'notfound'
            : n === 'NotReadableError'
              ? 'inuse'
              : 'other',
      );
    }
  };

  const toggleTorch = async () => {
    const tr = stream.current?.getVideoTracks()[0];
    if (!tr) return;
    const on = !torch.on;
    try {
      await tr.applyConstraints({ advanced: [{ torch: on } as any] });
      setTorch({ supported: true, on });
    } catch {
      setTorch({ supported: false, on: false });
    }
  };

  const snap = () => {
    const v = video.current!;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    stop();
    onCapture(c);
  };

  return (
    <div className={s.camera}>
      <div className={s.camTop}>
        <strong>{t('scan.camera.title')}</strong>
        <button
          type="button"
          className={s.camClose}
          onClick={() => {
            stop();
            onClose();
          }}
          aria-label={t('common.close')}
        >
          <X aria-hidden />
        </button>
      </div>
      {!ready && !error && (
        <div className={s.consent}>
          <Camera size={40} aria-hidden />
          <p>
            {t('scan.camera.consent')} <SpeakButton k="scan.camera.consent" size="sm" />
          </p>
          <Button size="lg" onClick={start}>
            {t('scan.camera.start')}
          </Button>
        </div>
      )}
      {error && (
        <div className={s.consent}>
          <Notice tone="bad">{t(`scan.camera.err.${error}`)}</Notice>
          <SpeakButton k={`scan.camera.err.${error}`} />
          {error !== 'insecure' && error !== 'unsupported' && (
            <Button onClick={start}>{t('common.retry')}</Button>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              stop();
              onClose();
            }}
          >
            {t('scan.camera.useUpload')}
          </Button>
        </div>
      )}
      <div className={s.viewfinder} hidden={!ready}>
        <video ref={video} playsInline muted aria-label={t('scan.camera.viewfinder')} />
        <div className={s.frame} aria-hidden>
          <i />
          <i />
          <i />
          <i />
        </div>
        <p className={s.camHint}>{t('scan.camera.hint')}</p>
      </div>
      {ready && (
        <div className={s.camBar}>
          {torch.supported ? (
            <button
              type="button"
              className={s.round}
              onClick={toggleTorch}
              aria-pressed={torch.on}
              aria-label={t('scan.camera.flash')}
            >
              {torch.on ? <Zap aria-hidden /> : <ZapOff aria-hidden />}
            </button>
          ) : (
            <span className={s.round} style={{ visibility: 'hidden' }} />
          )}
          <button type="button" className={s.shutter} onClick={snap} aria-label={t('scan.camera.capture')} />
          <span className={s.round} style={{ visibility: 'hidden' }} />
        </div>
      )}
    </div>
  );
}
