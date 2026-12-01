// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BIOMASS_SLUGS,
  LANGUAGES,
  LISTING_STATUSES,
  ORDER_STATUSES,
  PICKUP_STATUSES,
  BATCH_STAGES,
  PRODUCT_TYPES,
  QUOTATION_STATUSES,
} from '@biosnap/shared';
import { computeCoverage, flatten, isCoreKey } from './coverage';

const root = path.resolve(__dirname);
const load = (lang: string) => {
  const dir = path.join(root, 'locales', lang);
  if (!fs.existsSync(dir)) return {};
  let out: Record<string, string> = {};
  for (const f of fs.readdirSync(dir))
    out = { ...out, ...flatten(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) };
  return out;
};
const resources = Object.fromEntries(
  LANGUAGES.map((l) => [l.code, JSON.parse(JSON.stringify(nest(load(l.code))))]),
);
function nest(flat: Record<string, string>) {
  const o: any = {};
  for (const [k, v] of Object.entries(flat)) {
    let c = o;
    const p = k.split('.');
    p.slice(0, -1).forEach((x) => (c = c[x] ??= {}));
    c[p.at(-1)!] = v;
  }
  return o;
}
const en = load('en');

function walk(dir: string, out: string[] = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) {
      if (f.name !== 'locales') walk(p, out);
    } else if (/\.(ts|tsx)$/.test(f.name) && !/\.test\./.test(f.name)) out.push(p);
  }
  return out;
}
const src = walk(path.resolve(__dirname, '..'))
  .map((f) => fs.readFileSync(f, 'utf8'))
  .join('\n');

describe('translation key coverage', () => {
  it('every statically used t("key") exists in the English source', () => {
    const keys = new Set<string>();
    for (const m of src.matchAll(/\bt\(\s*(['"])([A-Za-z0-9_.]+)\1/g)) keys.add(m[2]);
    for (const m of src.matchAll(/\b(?:k|titleKey|introKey)=\{?(['"])([A-Za-z0-9_.]+)\1/g)) keys.add(m[2]);
    for (const m of src.matchAll(/(?:success|message)\s*:\s*'([A-Za-z0-9_.]+\.[A-Za-z0-9_.]+)'/g))
      keys.add(m[1]);
    const missing = [...keys].filter(
      (k) => k.includes('.') && !(k in en) && !Object.keys(en).some((e) => e.startsWith(k + '.')),
    );
    expect(missing).toEqual([]);
  });

  it('every dynamic key family is fully defined (statuses, flows, materials, product types ...)', () => {
    const need = [
      ...BIOMASS_SLUGS.map((s) => `biomass.${s}`),
      ...[...LISTING_STATUSES, ...PICKUP_STATUSES, ...ORDER_STATUSES, ...QUOTATION_STATUSES]
        .map((s) => `status.${s}`)
        .filter((k) => !['status.UNDER_REVIEW'].includes(k) || true),
      ...PICKUP_STATUSES.map((s) => `pickupFlow.${s}`),
      ...ORDER_STATUSES.map((s) => `orderFlow.${s}`),
      ...BATCH_STAGES.map((s) => `stage.${s}`),
      ...PRODUCT_TYPES.map((s) => `market.types.${s}`),
    ];
    const missing = need.filter((k) => !(k in en));
    expect(missing).toEqual([]);
  });

  it('Hindi, Gujarati and Marathi cover 100% of the core workflow', () => {
    const rows = computeCoverage(resources);
    for (const code of ['en', 'hi', 'gu', 'mr'])
      expect(rows.find((r) => r.code === code)!.corePct, code).toBe(100);
  });

  it('every language file keeps placeholders intact and never invents keys', () => {
    for (const l of LANGUAGES) {
      const tr = load(l.code);
      for (const [k, v] of Object.entries(tr)) {
        expect(k in en, `${l.code}:${k} not in English`).toBe(true);
        const ph = (s: string) => (s.match(/\{\{\w+\}\}/g) ?? []).sort().join();
        expect(ph(v), `${l.code}:${k}`).toBe(ph(en[k]));
      }
    }
  });

  it('registry status matches reality: translated languages are complete, unavailable ones have no file', () => {
    const rows = computeCoverage(resources);
    for (const l of LANGUAGES) {
      const r = rows.find((x) => x.code === l.code)!;
      if (l.status === 'translated') expect(r.corePct).toBe(100);
      if (l.status === 'machine') expect(r.keys).toBeGreaterThan(0);
      if (l.status === 'unavailable') expect(r.keys).toBe(0);
      if (l.status === 'unavailable') expect(l.fallback).toBeTruthy();
    }
  });

  it('isCoreKey keeps buyer/broker screens out of the farmer core set', () => {
    expect(isCoreKey('scan.result.found')).toBe(true);
    expect(isCoreKey('broker.nav.finance')).toBe(false);
    expect(isCoreKey('checkout.title')).toBe(false);
  });
});
