import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { LANGUAGE_MAP, resolveRenderLanguage } from '@biosnap/shared';
import i18n, { hasKey, loadLanguage, resolveKeyLanguage, fallbackChain } from '@/i18n';

// VOICE GUIDANCE (browser SpeechSynthesis).
// Rules: (1) nothing is spoken automatically unless the user opted in; (2) text is spoken ONLY with a voice that
// matches the text's language - if no such voice is installed we say so and offer choices instead of reading
// a regional language with an unrelated voice; (3) no cloud TTS / recordings are bundled (interfaces below).

export function pickVoice<V extends Pick<SpeechSynthesisVoice, 'lang' | 'voiceURI' | 'name'>>(
  voices: V[],
  speechTag: string,
  preferredURI?: string,
): V | undefined {
  const want = speechTag.toLowerCase().replace('_', '-');
  const base = want.split('-')[0];
  const norm = (v: { lang: string }) => v.lang.toLowerCase().replace('_', '-');
  const matches = voices.filter((v) => norm(v) === want || norm(v).split('-')[0] === base);
  if (!matches.length) return undefined;
  return (
    matches.find((v) => v.voiceURI === preferredURI) ?? matches.find((v) => norm(v) === want) ?? matches[0]
  );
}

/** Optional integrations. None ships in the MVP; the interfaces document where they plug in (docs/ACCESSIBILITY.md). */
export interface CloudTtsProvider {
  name: string;
  synthesize(text: string, lang: string): Promise<Blob>;
}
export interface RecordedGuidance {
  urlFor(key: string, lang: string): string | null;
}
export const recordedGuidance: RecordedGuidance = { urlFor: () => null };

export type SpeakStatus = 'idle' | 'speaking' | 'paused';
export interface VoiceNotice {
  kind: 'no-voice' | 'unsupported';
  lang: string;
  key?: string;
  params?: Record<string, unknown>;
  text?: string;
}

interface VoiceState {
  rate: number;
  voiceByLang: Record<string, string>;
  autoGuidance: boolean;
  status: SpeakStatus;
  current?: { text: string; lang: string };
  notice?: VoiceNotice;
  setRate: (r: number) => void;
  setVoice: (lang: string, uri: string) => void;
  setAuto: (v: boolean) => void;
  dismissNotice: () => void;
}
export const useVoice = create<VoiceState>()(
  persist(
    (set) => ({
      rate: 0.9,
      voiceByLang: {},
      autoGuidance: false, // explicit consent required
      status: 'idle',
      setRate: (rate) => set({ rate }),
      setVoice: (lang, uri) => set((s) => ({ voiceByLang: { ...s.voiceByLang, [lang]: uri } })),
      setAuto: (autoGuidance) => set({ autoGuidance }),
      dismissNotice: () => set({ notice: undefined }),
    }),
    {
      name: 'biosnap-voice',
      partialize: (s) => ({ rate: s.rate, voiceByLang: s.voiceByLang, autoGuidance: s.autoGuidance }),
    },
  ),
);

export const speechSupported = () =>
  typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
export const getVoices = () => (speechSupported() ? window.speechSynthesis.getVoices() : []);

/** Voices present on this device for a language (used to decide whether to speak or show fallbacks). */
export function voiceFor(lang: string) {
  const info = LANGUAGE_MAP[lang];
  if (!info) return undefined;
  return pickVoice(getVoices(), info.speechTag, useVoice.getState().voiceByLang[lang]);
}
/** Languages (with a text translation) that this device can actually speak - offered as fallbacks. */
export function speakableLanguages(key?: string) {
  return Object.values(LANGUAGE_MAP).filter(
    (l) => l.status !== 'unavailable' && (!key || hasKey(key, l.code)) && !!voiceFor(l.code),
  );
}

const chunk = (text: string) =>
  text
    .replace(/\s+/g, ' ')
    .match(/[^.!?।]+[.!?।]?/g)
    ?.map((s) => s.trim())
    .filter(Boolean) ?? [text];

let queue: SpeechSynthesisUtterance[] = [];
export function stop() {
  if (!speechSupported()) return;
  queue = [];
  window.speechSynthesis.cancel();
  useVoice.setState({ status: 'idle' });
}
export const pause = () => {
  if (speechSupported() && useVoice.getState().status === 'speaking') {
    window.speechSynthesis.pause();
    useVoice.setState({ status: 'paused' });
  }
};
export const resume = () => {
  if (speechSupported() && useVoice.getState().status === 'paused') {
    window.speechSynthesis.resume();
    useVoice.setState({ status: 'speaking' });
  }
};

/** Speak `text` written in `lang`. Returns false (and sets a notice) when no matching voice exists. */
export function speakText(
  text: string,
  lang: string,
  origin?: { key?: string; params?: Record<string, unknown> },
): boolean {
  if (!speechSupported()) {
    useVoice.setState({ notice: { kind: 'unsupported', lang } });
    return false;
  }
  const { render } = resolveRenderLanguage(lang);
  const voice = voiceFor(render);
  if (!voice) {
    useVoice.setState({ notice: { kind: 'no-voice', lang: render, ...origin, text } });
    return false;
  }
  window.speechSynthesis.cancel();
  const parts = chunk(text);
  queue = parts.map((p, i) => {
    const u = new SpeechSynthesisUtterance(p);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = useVoice.getState().rate;
    if (i === parts.length - 1) u.onend = () => useVoice.setState({ status: 'idle' });
    u.onerror = () => useVoice.setState({ status: 'idle' });
    return u;
  });
  useVoice.setState({ status: 'speaking', current: { text, lang: render }, notice: undefined });
  queue.forEach((u) => window.speechSynthesis.speak(u));
  return true;
}

/** Speak an i18n key in the best available language: selected language if the key exists there, else its fallback. */
export async function speakKey(
  key: string,
  params?: Record<string, unknown>,
  forceLang?: string,
): Promise<boolean> {
  const lang = forceLang ?? resolveKeyLanguage(key);
  // Translations are lazy-loaded: make sure the language we are about to speak is actually loaded, otherwise
  // i18next would silently return English text and we would read English with a Hindi (etc.) voice.
  await loadLanguage(lang);
  const text = i18n.t(key, { ...params, lng: lang, defaultValue: key }) as string;
  return speakText(text, lang, { key, params });
}
export const speakPlain = (text: string) => speakText(text, resolveRenderLanguage(i18n.language).render);
export const replay = () => {
  const c = useVoice.getState().current;
  if (c) speakText(c.text, c.lang);
};
export const fallbackLanguages = (lang: string) => fallbackChain(lang);
