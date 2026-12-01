import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, CircleHelp } from 'lucide-react';
import { SpeakButton } from '@/voice/components';
import { loadLanguage, resolveKeyLanguage } from '@/i18n';
import { speakText } from '@/voice/speech';
import s from './explain.module.scss';

const FIELDS = ['what', 'next', 'reversible', 'commitment', 'needs'] as const;

/**
 * Contextual explanation for a major action. Answers the five questions the prompt requires:
 * what the button does, what happens next, whether it is reversible, whether it is a financial commitment, and what is needed.
 * Each action id has translations under explain.<id>.*
 */
export function Explain({ id, children }: { id: string; children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const speakAll = async () => {
    const lang = resolveKeyLanguage(`explain.${id}.what`);
    await loadLanguage(lang);
    const text = FIELDS.map((f) => t(`explain.${id}.${f}`, { lng: lang })).join(' ');
    speakText(text, lang);
  };
  void i18n;
  return (
    <div className={s.wrap}>
      <div className={s.row}>
        <div className={s.main}>{children}</div>
        <SpeakButton k={`explain.${id}.what`} label={t('voice.explainAction')} />
        <button type="button" className={s.toggle} aria-expanded={open} onClick={() => setOpen(!open)}>
          <CircleHelp size={18} aria-hidden /> {t('common.whatHappens')}{' '}
          {open ? <ChevronUp size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}
        </button>
      </div>
      {open && (
        <dl className={s.panel}>
          {FIELDS.map((f) => (
            <div key={f}>
              <dt>{t(`explain.labels.${f}`)}</dt>
              <dd>{t(`explain.${id}.${f}`)}</dd>
            </div>
          ))}
          <button type="button" className={s.readAll} onClick={speakAll}>
            {t('voice.readAll')}
          </button>
        </dl>
      )}
    </div>
  );
}
