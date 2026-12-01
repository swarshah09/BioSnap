import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Bell, Globe, LogOut, Volume2 } from 'lucide-react';
import { LANGUAGE_MAP } from '@biosnap/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { LanguageDialog } from '@/components/LanguageDialog';
import { Toaster } from '@/components/feedback';
import { VoiceNotice, VoicePanel } from '@/voice/components';
import { useVoice } from '@/voice/speech';
import { dateTime } from '@/lib/format';
import { useUi } from '@/lib/ui';
import s from './layout.module.scss';

export function useChrome() {
  const { langOpen: lang, setLang, voiceOpen: voice, setVoice } = useUi();
  return { lang, setLang, voice, setVoice };
}

export function SkipLink() {
  const { t } = useTranslation();
  return (
    <a className="skip-link" href="#main-content">
      {t('common.skip')}
    </a>
  );
}

export function NotificationBell() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const q = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.list<any>('/notifications'),
    refetchInterval: 30_000,
  });
  const items = q.data?.data ?? [];
  const unread = q.data?.meta?.unread ?? 0;
  const label = (n: any): string =>
    t(n.titleKey, {
      ...n.params,
      status: n.params?.status ? t(`status.${n.params.status}`) : undefined,
      amount: undefined,
      defaultValue: n.titleKey,
    }) as string;
  return (
    <div className={s.bellWrap}>
      <button
        type="button"
        className={s.iconBtn}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={t('notify.title', { count: unread })}
      >
        <Bell size={22} aria-hidden />
        {unread > 0 && <span className={s.badge}>{unread}</span>}
      </button>
      {open && (
        <div className={s.popover} role="dialog" aria-label={t('notify.heading')}>
          <div className={s.popHead}>
            <strong>{t('notify.heading')}</strong>
            <button type="button" onClick={() => api.post('/notifications/read-all').then(() => q.refetch())}>
              {t('notify.markRead')}
            </button>
          </div>
          {items.length === 0 && <p className={s.muted}>{t('notify.empty')}</p>}
          <ul>
            {items.slice(0, 8).map((n: any) => (
              <li key={n._id} className={n.read ? '' : s.unread}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    api.post(`/notifications/${n._id}/read`).then(() => q.refetch());
                    if (n.link) nav(n.link);
                  }}
                >
                  <span>{label(n)}</span>
                  <small>{dateTime(n.createdAt)}</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Language + voice + (when signed in) notifications and sign-out. Shared by all four layouts. */
export function HeaderControls({
  chrome,
  signedIn = false,
  compact = false,
}: {
  chrome: ReturnType<typeof useChrome>;
  signedIn?: boolean;
  compact?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { signOut } = useAuth();
  const nav = useNavigate();
  const status = useVoice((v) => v.status);
  const cur = LANGUAGE_MAP[i18n.language];
  return (
    <div className={s.controls}>
      <button
        type="button"
        className={s.ctrl}
        onClick={() => chrome.setLang(true)}
        aria-label={t('lang.change')}
      >
        <Globe size={20} aria-hidden />
        {!compact && <span>{cur?.nativeName ?? 'English'}</span>}
      </button>
      <button
        type="button"
        className={`${s.ctrl} ${status !== 'idle' ? s.live : ''}`}
        onClick={() => chrome.setVoice(!chrome.voice)}
        aria-expanded={chrome.voice}
        aria-label={t('voice.title')}
      >
        <Volume2 size={20} aria-hidden />
        {!compact && <span>{t('voice.short')}</span>}
      </button>
      {signedIn && <NotificationBell />}
      {signedIn && (
        <button
          type="button"
          className={s.ctrl}
          onClick={async () => {
            await signOut();
            nav('/');
          }}
          aria-label={t('nav.logout')}
        >
          <LogOut size={20} aria-hidden />
          {!compact && <span>{t('nav.logout')}</span>}
        </button>
      )}
    </div>
  );
}

export function ChromeOverlays({
  chrome,
  signedIn,
}: {
  chrome: ReturnType<typeof useChrome>;
  signedIn: boolean;
}) {
  return (
    <>
      <LanguageDialog open={chrome.lang} onClose={() => chrome.setLang(false)} signedIn={signedIn} />
      {chrome.voice && <VoicePanel onClose={() => chrome.setVoice(false)} />}
      <Toaster />
    </>
  );
}

export const NoticeSlot = () => (
  <div className={s.noticeSlot}>
    <VoiceNotice />
  </div>
);
export { Link };
