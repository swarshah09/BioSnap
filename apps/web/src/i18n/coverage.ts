import { LANGUAGES } from '@biosnap/shared';

/** Flatten nested translation JSON into dot-keys. */
export function flatten(obj: Record<string, any>, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') Object.assign(out, flatten(v, key));
    else out[key] = String(v);
  }
  return out;
}

export interface CoverageRow {
  code: string;
  name: string;
  status: string;
  keys: number;
  total: number;
  pct: number;
  coreKeys: number;
  coreTotal: number;
  corePct: number;
}

/**
 * The "core" workflow = what a farmer needs end to end: navigation, scanner, listing wizard, pickups, earnings,
 * payments, help, voice, language picker, statuses, errors, plus the landing hero and sign-in/role screens.
 * Consumer marketplace and broker command-centre screens are English-only for now ("all screens" coverage shows that).
 */
const CORE_TOP = new Set([
  'common',
  'nav',
  'brand',
  'units',
  'validation',
  'errors',
  'notify',
  'lang',
  'voice',
  'status',
  'pickupFlow',
  'biomass',
  'seller',
  'help',
  'explain',
  'wizard',
  'scan',
  'auth',
  'role',
]);
export const isCoreKey = (k: string) =>
  (CORE_TOP.has(k.split('.')[0]) &&
    !k.startsWith('explain.placeOrder') &&
    !k.startsWith('explain.cancelOrder')) ||
  k.startsWith('landing.hero.');

export function computeCoverage(resources: Record<string, Record<string, any>>): CoverageRow[] {
  const en = flatten(resources.en ?? {});
  const enKeys = Object.keys(en);
  const coreKeys = enKeys.filter(isCoreKey);
  return LANGUAGES.map((l) => {
    const flat = flatten(resources[l.code] ?? {});
    const have = enKeys.filter((k) => flat[k] !== undefined && flat[k] !== '').length;
    const haveCore = coreKeys.filter((k) => flat[k] !== undefined && flat[k] !== '').length;
    return {
      code: l.code,
      name: l.name,
      status: l.status,
      keys: have,
      total: enKeys.length,
      pct: Math.round((have / enKeys.length) * 100),
      coreKeys: haveCore,
      coreTotal: coreKeys.length,
      corePct: Math.round((haveCore / coreKeys.length) * 100),
    };
  });
}
