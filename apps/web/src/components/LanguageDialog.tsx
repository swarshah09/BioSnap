import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { COUNTRIES, COUNTRY_MAP, LANGUAGES, LANGUAGE_MAP, resolveRenderLanguage } from '@biosnap/shared';
import { Modal, Pill } from './ui';
import { setAppLanguage } from '@/i18n';
import { usePrefs } from '@/lib/prefs';
import { api } from '@/lib/api';
import { SpeakButton } from '@/voice/components';
import s from './lang.module.scss';

/**
 * Country -> State -> languages. The language list is independent of location: any available language can be chosen anywhere.
 * Each language shows its honest translation status (translated / machine-translated / not yet available).
 */
export function LanguageDialog({
  open,
  onClose,
  signedIn,
}: {
  open: boolean;
  onClose: () => void;
  signedIn: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { country, region, setLocation } = usePrefs();
  const [showAll, setShowAll] = useState(false);
  const c = COUNTRY_MAP[country];
  const st = c?.states.find((x) => x.code === region);
  const suggested = (st?.languages ?? c?.languages ?? ['en'])
    .map((code) => LANGUAGE_MAP[code])
    .filter(Boolean);
  const choose = async (code: string) => {
    await setAppLanguage(code);
    if (signedIn) api.patch('/users/me', { language: code }).catch(() => undefined);
  };
  const statusPill = (code: string) => {
    const info = LANGUAGE_MAP[code];
    if (info.status === 'translated') return <Pill tone="good">{t('lang.status.translated')}</Pill>;
    if (info.status === 'machine') return <Pill tone="warn">{t('lang.status.machine')}</Pill>;
    return (
      <Pill tone="neutral">
        {t('lang.status.unavailable', { fallback: LANGUAGE_MAP[info.fallback ?? 'en']?.name })}
      </Pill>
    );
  };
  const list = showAll ? LANGUAGES : suggested;
  return (
    <Modal open={open} onClose={onClose} title={t('lang.title')}>
      <p className={s.lead}>
        {t('lang.intro')} <SpeakButton k="lang.intro" size="sm" />
      </p>
      <div className={s.selects}>
        <label>
          {t('lang.country')}
          <select
            value={country}
            onChange={(e) => setLocation(e.target.value, COUNTRY_MAP[e.target.value]?.states[0]?.code ?? '')}
          >
            {COUNTRIES.map((x) => (
              <option key={x.code} value={x.code}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        {c && c.states.length > 0 && (
          <label>
            {t('lang.state')}
            <select value={region} onChange={(e) => setLocation(country, e.target.value)}>
              {c.states.map((x) => (
                <option key={x.code} value={x.code}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <h3>{showAll ? t('lang.all') : t('lang.suggested')}</h3>
      <ul className={s.list}>
        {list.map((l) => {
          const active = i18n.language === l.code;
          const { render, fellBack } = resolveRenderLanguage(l.code);
          return (
            <li key={l.code}>
              <button
                type="button"
                className={`${s.lang} ${active ? s.active : ''}`}
                onClick={() => choose(l.code)}
                aria-pressed={active}
                lang={render}
              >
                <span className={s.native}>{l.nativeName}</span>
                <span className={s.en}>
                  {l.name}
                  {fellBack ? ` → ${LANGUAGE_MAP[render]?.name}` : ''}
                </span>
                {statusPill(l.code)}
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className={s.more} onClick={() => setShowAll(!showAll)}>
        {showAll ? t('lang.showSuggested') : t('lang.showAll', { count: LANGUAGES.length })}
      </button>
      <p className={s.note}>{t('lang.note')}</p>
    </Modal>
  );
}
