import { describe, expect, it } from 'vitest';
import {
  BATCH_MACHINE,
  LANGUAGE_MAP,
  LANGUAGES,
  COUNTRIES,
  LISTING_MACHINE,
  ORDER_MACHINE,
  PAYMENT_MACHINE,
  PICKUP_MACHINE,
  QUOTATION_MACHINE,
  resolveRenderLanguage,
  safePct,
  roundPaise,
} from './index';

describe('locale registry', () => {
  it('has unique language codes and includes all 22 scheduled languages, English and the Rajasthan set', () => {
    expect(new Set(LANGUAGES.map((l) => l.code)).size).toBe(LANGUAGES.length);
    for (const c of [
      'en',
      'hi',
      'gu',
      'mr',
      'pa',
      'bn',
      'ta',
      'te',
      'kn',
      'ml',
      'or',
      'as',
      'ur',
      'sa',
      'ne',
      'kok',
      'sd',
      'ks',
      'doi',
      'mai',
      'brx',
      'mni',
      'sat',
    ])
      expect(LANGUAGE_MAP[c], c).toBeTruthy();
    for (const c of ['mwr', 'mtr', 'bgq', 'dhd', 'hoj', 'wtm', 'shk'])
      expect(LANGUAGE_MAP[c], c).toBeTruthy();
  });
  it('every fallback exists and resolves to an available language (no loops)', () => {
    for (const l of LANGUAGES.filter((x) => x.status === 'unavailable')) {
      const r = resolveRenderLanguage(l.code);
      expect(LANGUAGE_MAP[r.render].status, l.code).not.toBe('unavailable');
      expect(r.fellBack).toBe(true);
    }
  });
  it('country and state language lists only reference registered languages', () => {
    for (const c of COUNTRIES)
      for (const code of [...c.languages, ...c.states.flatMap((s) => s.languages)])
        expect(LANGUAGE_MAP[code], `${c.code}:${code}`).toBeTruthy();
  });
  it('Rajasthan lists the regional languages alongside Hindi and English', () => {
    const raj = COUNTRIES.find((c) => c.code === 'IN')!.states.find((s) => s.code === 'RJ')!;
    expect(raj.languages).toEqual(
      expect.arrayContaining(['hi', 'en', 'mwr', 'mtr', 'bgq', 'dhd', 'hoj', 'wtm', 'shk']),
    );
  });
});

describe('state machines are closed and loop-safe', () => {
  const machines = {
    LISTING_MACHINE,
    PICKUP_MACHINE,
    ORDER_MACHINE,
    BATCH_MACHINE,
    PAYMENT_MACHINE,
    QUOTATION_MACHINE,
  };
  for (const [name, m] of Object.entries(machines)) {
    it(`${name}: every target is a defined state`, () => {
      for (const [from, tos] of Object.entries(m as Record<string, readonly string[]>))
        for (const to of tos) expect(to in (m as object), `${name}: ${from}->${to}`).toBe(true);
    });
  }
  it('terminal states have no exits (cancelled/rejected/settled are final)', () => {
    expect(LISTING_MACHINE.SETTLED).toEqual([]);
    expect(LISTING_MACHINE.CANCELLED).toEqual([]);
    expect(PICKUP_MACHINE.COMPLETED).toEqual([]);
    expect(PAYMENT_MACHINE.PAID).toEqual([]);
  });
});

describe('money helpers', () => {
  it('is safe with zero denominators and rounds to whole paise', () => {
    expect(safePct(10, 0)).toBe(0);
    expect(roundPaise(10.5)).toBe(11);
  });
});
