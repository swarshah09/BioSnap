import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { LANGUAGE_MAP, LANGUAGES, resolveRenderLanguage } from '@biosnap/shared';
import { usePrefs } from '@/lib/prefs';

// Locale JSON lives in locales/<code>/<feature>.json and is lazy-loaded per language (Vite code-splits each file).
const loaders = import.meta.glob('./locales/*/*.json');

const loaded = new Set<string>();
export async function loadLanguage(code: string) {
  if (loaded.has(code)) return;
  loaded.add(code);
  const files = Object.entries(loaders).filter(([p]) => p.startsWith(`./locales/${code}/`));
  const modules = await Promise.all(
    files.map(([, load]) => load() as Promise<{ default: Record<string, unknown> }>),
  );
  // deep-merge every feature file into one bundle (e.g. the `explain` group is spread over several files)
  for (const m of modules) i18n.addResourceBundle(code, 'translation', m.default, true, true);
}

/** Fallback chain for a selected language: its registry fallback (e.g. Marwari -> Hindi), then English. */
export const fallbackChain = (code: string): string[] => {
  const info = LANGUAGE_MAP[code];
  return [...new Set([info?.fallback, 'en'].filter((x): x is string => !!x && x !== code))];
};

// Browser language detection: first navigator language we know about (e.g. "hi-IN" -> "hi").
function detect(): string {
  const stored = usePrefs.getState().language;
  if (stored && LANGUAGE_MAP[stored]) return stored;
  for (const l of navigator.languages ?? [navigator.language]) {
    const base = l.toLowerCase().split('-')[0];
    if (LANGUAGE_MAP[base] && LANGUAGE_MAP[base].status !== 'unavailable') return base;
  }
  return 'en';
}

const FONT_FAMILIES: Record<string, string> = {
  Devanagari: 'Noto+Sans+Devanagari',
  Gujarati: 'Noto+Sans+Gujarati',
  Gurmukhi: 'Noto+Sans+Gurmukhi',
  Bengali: 'Noto+Sans+Bengali',
  Tamil: 'Noto+Sans+Tamil',
  Telugu: 'Noto+Sans+Telugu',
  Kannada: 'Noto+Sans+Kannada',
  Malayalam: 'Noto+Sans+Malayalam',
  Odia: 'Noto+Sans+Oriya',
  Arabic: 'Noto+Naskh+Arabic',
  'Ol Chiki': 'Noto+Sans+Ol+Chiki',
};
/** Only the font for the active script is requested - never all of them at once. */
function loadFont(script: string) {
  const fam = FONT_FAMILIES[script];
  if (!fam || document.getElementById(`font-${fam}`)) return;
  const link = document.createElement('link');
  link.id = `font-${fam}`;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${fam}:wght@400;600;700&display=swap`;
  document.head.appendChild(link);
}

export async function setAppLanguage(code: string) {
  const { render } = resolveRenderLanguage(code);
  await Promise.all([...new Set([code, render, ...fallbackChain(code), 'en'])].map(loadLanguage));
  await i18n.changeLanguage(code);
  usePrefs.getState().setLanguage(code);
  const info = LANGUAGE_MAP[render];
  document.documentElement.lang = render;
  document.documentElement.dir = info?.rtl ? 'rtl' : 'ltr';
  document.documentElement.dataset.script = info && info.script !== 'Latin' ? 'indic' : 'latin';
  if (info) loadFont(info.script);
}

export async function initI18n() {
  await i18n.use(initReactI18next).init({
    lng: 'en',
    fallbackLng: (code: string) => fallbackChain(code),
    resources: {},
    defaultNS: 'translation',
    interpolation: { escapeValue: false },
    returnNull: false,
    supportedLngs: false,
  });
  await setAppLanguage(detect());
}

/** The language a key is ACTUALLY available in, starting from the selected one. Used so speech never reads text with the wrong voice. */
export function resolveKeyLanguage(key: string, lng = i18n.language): string {
  for (const l of [lng, ...fallbackChain(lng)])
    if (i18n.getResource(l, 'translation', key) !== undefined) return l;
  return 'en';
}
export const hasKey = (key: string, lng: string) => i18n.getResource(lng, 'translation', key) !== undefined;
export const registryLanguages = LANGUAGES;
export default i18n;
