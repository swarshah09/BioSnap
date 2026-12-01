import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pause, Play, RotateCcw, Square, Volume2, X, BookOpen } from 'lucide-react';
import { LANGUAGE_MAP } from '@biosnap/shared';
import { loadLanguage } from '@/i18n';
import {
  getVoices,
  pickVoice,
  pause,
  replay,
  resume,
  speakKey,
  speakText,
  speechSupported,
  speakableLanguages,
  stop,
  useVoice,
} from './speech';
import s from './voice.module.scss';

/** Re-render when the browser finishes loading its voice list (it is asynchronous). */
export function useVoiceList() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => getVoices());
  useEffect(() => {
    if (!speechSupported()) return;
    const h = () => setVoices(getVoices());
    h();
    window.speechSynthesis.addEventListener('voiceschanged', h);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', h);
  }, []);
  return voices;
}

/** Speaker button: reads an i18n key (with params) or raw text aloud. Always has a text label for screen readers. */
export function SpeakButton({
  k,
  params,
  text,
  label,
  size = 'md',
  className = '',
}: {
  k?: string;
  params?: Record<string, unknown>;
  text?: string;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  useVoiceList();
  const status = useVoice((x) => x.status);
  const onClick = () => {
    if (status === 'speaking') return stop();
    if (k) speakKey(k, params);
    else if (text) speakText(text, i18n.language);
  };
  const aria = label ?? t('voice.listen');
  return (
    <button
      type="button"
      className={`${s.speak} ${size === 'sm' ? s.sm : ''} ${className}`}
      onClick={onClick}
      aria-label={aria}
      title={aria}
    >
      <Volume2 aria-hidden size={size === 'sm' ? 18 : 22} />
    </button>
  );
}

/** Honest "no voice" message with the choices the prompt requires: pick a supported fallback, or dismiss. */
export function VoiceNotice() {
  const { t } = useTranslation();
  const notice = useVoice((x) => x.notice);
  const dismiss = useVoice((x) => x.dismissNotice);
  useVoiceList();
  const [, bump] = useState(0);
  // Lazy translations: load every available language so the fallback choices below reflect what can really be spoken.
  useEffect(() => {
    if (notice)
      Promise.all(
        Object.values(LANGUAGE_MAP)
          .filter((l) => l.status !== 'unavailable')
          .map((l) => loadLanguage(l.code)),
      ).then(() => bump((x) => x + 1));
  }, [notice]);
  if (!notice) return null;
  const name = LANGUAGE_MAP[notice.lang]?.name ?? notice.lang;
  const options = speakableLanguages(notice.key).filter((l) => l.code !== notice.lang);
  return (
    <div className={s.notice} role="alert">
      <p>{notice.kind === 'unsupported' ? t('voice.unsupported') : t('voice.noVoice', { language: name })}</p>
      {notice.kind === 'no-voice' && (
        <div className={s.noticeActions}>
          {options.slice(0, 4).map((l) => (
            <button
              key={l.code}
              type="button"
              className={s.chip}
              onClick={() =>
                notice.key
                  ? speakKey(notice.key, notice.params, l.code)
                  : speakText(notice.text ?? '', l.code)
              }
            >
              {t('voice.readIn', { language: l.name })}
            </button>
          ))}
          {!options.length && <span>{t('voice.noFallback')}</span>}
        </div>
      )}
      <p className={s.small}>{t('voice.recordedUnavailable')}</p>
      <button type="button" className={s.close} onClick={dismiss} aria-label={t('common.close')}>
        <X size={18} aria-hidden />
      </button>
    </div>
  );
}

/** Full voice controls: play/pause/stop/replay, speed, voice selection, consent for automatic guidance, read page. */
export function VoicePanel({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const v = useVoice();
  const voices = useVoiceList();
  const info = LANGUAGE_MAP[i18n.language];
  const options = info
    ? voices.filter((x) => x.lang.toLowerCase().startsWith(info.speechTag.split('-')[0].toLowerCase()))
    : [];
  const active = info ? pickVoice(voices, info.speechTag, v.voiceByLang[i18n.language]) : undefined;
  const readPage = () => {
    const main = document.getElementById('main-content');
    const text = (main?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 2500);
    if (text) speakText(text, i18n.language);
  };
  return (
    <div className={s.panel} role="dialog" aria-modal="false" aria-label={t('voice.title')}>
      <div className={s.panelHead}>
        <h2>{t('voice.title')}</h2>
        <button type="button" className={s.close} onClick={onClose} aria-label={t('common.close')}>
          <X size={20} aria-hidden />
        </button>
      </div>
      {!speechSupported() && <p className={s.warn}>{t('voice.unsupported')}</p>}
      {speechSupported() && !active && (
        <p className={s.warn}>{t('voice.noVoice', { language: info?.name ?? i18n.language })}</p>
      )}
      <div className={s.controls}>
        <button type="button" onClick={readPage} className={s.primary}>
          <BookOpen size={18} aria-hidden /> {t('voice.readPage')}
        </button>
        <div className={s.row}>
          <button
            type="button"
            onClick={() => (v.status === 'paused' ? resume() : replay())}
            aria-label={t('voice.play')}
          >
            <Play size={18} aria-hidden /> {t('voice.play')}
          </button>
          <button type="button" onClick={pause} aria-label={t('voice.pause')}>
            <Pause size={18} aria-hidden /> {t('voice.pause')}
          </button>
          <button type="button" onClick={stop} aria-label={t('voice.stop')}>
            <Square size={18} aria-hidden /> {t('voice.stop')}
          </button>
          <button type="button" onClick={replay} aria-label={t('voice.replay')}>
            <RotateCcw size={18} aria-hidden /> {t('voice.replay')}
          </button>
        </div>
        <label className={s.field}>
          {t('voice.speed')}: {v.rate.toFixed(1)}×
          <input
            type="range"
            min={0.6}
            max={1.4}
            step={0.1}
            value={v.rate}
            onChange={(e) => v.setRate(Number(e.target.value))}
          />
        </label>
        {options.length > 0 && (
          <label className={s.field}>
            {t('voice.voice')}
            <select
              value={active?.voiceURI ?? ''}
              onChange={(e) => v.setVoice(i18n.language, e.target.value)}
            >
              {options.map((o) => (
                <option key={o.voiceURI} value={o.voiceURI}>
                  {o.name} ({o.lang})
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={s.check}>
          <input type="checkbox" checked={v.autoGuidance} onChange={(e) => v.setAuto(e.target.checked)} />
          <span>
            {t('voice.auto')}
            <small>{t('voice.autoHint')}</small>
          </span>
        </label>
      </div>
    </div>
  );
}

/** Speaks the page introduction on mount - ONLY if the user switched on automatic guidance. */
export function useAutoGuidance(key: string) {
  const auto = useVoice((x) => x.autoGuidance);
  useEffect(() => {
    if (auto) speakKey(key);
    return () => stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, auto]);
}
