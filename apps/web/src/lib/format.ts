import i18n from '@/i18n';
import { COUNTRY_MAP, LANGUAGE_MAP, resolveRenderLanguage } from '@biosnap/shared';
import { usePrefs } from './prefs';

// Locale-aware numbers, currency, dates and weights. Money arrives in minor units (paise).

export function intlLocale(): string {
  const { render } = resolveRenderLanguage(i18n.language || 'en');
  const country = usePrefs.getState().country;
  // Language + country gives e.g. hi-IN; fall back to the bare language if the runtime lacks the combination.
  const tag = `${render}-${country}`;
  try {
    return Intl.NumberFormat.supportedLocalesOf([tag]).length
      ? tag
      : Intl.NumberFormat.supportedLocalesOf([render]).length
        ? render
        : 'en-IN';
  } catch {
    return 'en-IN';
  }
}
const currency = () => COUNTRY_MAP[usePrefs.getState().country]?.currency ?? 'INR';

export const money = (paise: number | null | undefined, opts: Intl.NumberFormatOptions = {}) =>
  paise == null
    ? '-'
    : new Intl.NumberFormat(intlLocale(), {
        style: 'currency',
        currency: currency(),
        maximumFractionDigits: 0,
        ...opts,
      }).format(paise / 100);
export const moneyPrecise = (paise: number | null | undefined) =>
  money(paise, { maximumFractionDigits: 2, minimumFractionDigits: 2 });
export const num = (n: number | null | undefined, max = 1) =>
  n == null ? '-' : new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: max }).format(n);
export const range = (a?: number, b?: number, f: (n: number) => string = num) =>
  a == null || b == null ? '-' : a === b ? f(a) : `${f(a)}–${f(b)}`;

export const date = (
  d?: string | Date | null,
  opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' },
) => (d ? new Intl.DateTimeFormat(intlLocale(), opts).format(new Date(d)) : '-');
export const dateTime = (d?: string | Date | null) =>
  date(d, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Weight shown in the unit the country prefers: kg below 1000, tonnes above (India also uses quintals in the field). */
export function weight(kg: number | null | undefined, unit?: 'kg' | 'quintal' | 'tonne') {
  if (kg == null) return '-';
  const u = unit ?? (kg >= 1000 ? 'tonne' : 'kg');
  const v = u === 'tonne' ? kg / 1000 : u === 'quintal' ? kg / 100 : kg;
  return `${num(v, u === 'kg' ? 0 : 2)} ${i18n.t(`units.${u}`)}`;
}
export const kgRange = (min?: number, max?: number) =>
  min == null || max == null
    ? '-'
    : min === max
      ? weight(min, 'kg')
      : `${num(min, 0)}–${num(max, 0)} ${i18n.t('units.kg')}`;
export const moneyRange = (min?: number, max?: number) =>
  min == null || max == null
    ? '-'
    : min === max
      ? money(min)
      : `${money(min)}–${money(max).replace(/^[^\d]*/, '')}`;

export const isRtl = (code: string) => !!LANGUAGE_MAP[resolveRenderLanguage(code).render]?.rtl;
