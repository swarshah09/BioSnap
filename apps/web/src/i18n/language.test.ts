import { beforeAll, describe, expect, it } from 'vitest';
import i18n, { initI18n, resolveKeyLanguage, setAppLanguage } from './index';

beforeAll(async () => {
  await initI18n();
});

describe('language switching', () => {
  it('switches to a translated language and updates <html lang>', async () => {
    await setAppLanguage('hi');
    expect(i18n.t('nav.home')).toBe('होम');
    expect(document.documentElement.lang).toBe('hi');
    await setAppLanguage('gu');
    expect(i18n.t('nav.home')).toBe('હોમ');
    await setAppLanguage('mr');
    expect(i18n.t('seller.scanMyWaste')).toBe('माझा कचरा स्कॅन करा');
    await setAppLanguage('en');
    expect(i18n.t('seller.scanMyWaste')).toBe('Scan My Waste');
  });

  it('interpolates the farmer-facing result sentence in each language', async () => {
    await setAppLanguage('hi');
    const s = i18n.t('scan.result.found', { material: 'गेहूँ का भूसा', min: '₹1,800', max: '₹2,200' });
    expect(s).toContain('₹1,800');
    expect(s).toContain('₹2,200');
    expect(s).toContain('गेहूँ का भूसा');
  });

  it('an unavailable dialect (Marwari) renders Hindi, then English for keys Hindi lacks', async () => {
    await setAppLanguage('mwr');
    expect(i18n.t('nav.home')).toBe('होम'); // Hindi fallback
    expect(i18n.t('broker.nav.finance')).toBe('Finance'); // not in Hindi -> English
    expect(document.documentElement.lang).toBe('hi');
  });

  it('machine-translated languages fall back to English for missing keys, and report where text really came from', async () => {
    await setAppLanguage('ta');
    expect(i18n.t('nav.home')).toBe('முகப்பு');
    expect(resolveKeyLanguage('nav.home')).toBe('ta');
    expect(resolveKeyLanguage('seller.sellMyWaste')).toBe('ta');
    expect(resolveKeyLanguage('seller.payments')).toBe('en'); // not translated into Tamil yet
  });

  it('right-to-left scripts switch the document direction', async () => {
    await setAppLanguage('ur');
    expect(document.documentElement.dir).toBe('rtl');
    await setAppLanguage('en');
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('loads fonts only for the active script', async () => {
    document.querySelectorAll('link[id^="font-"]').forEach((n) => n.remove());
    await setAppLanguage('gu');
    expect(document.getElementById('font-Noto+Sans+Gujarati')).toBeTruthy();
    expect(document.getElementById('font-Noto+Sans+Tamil')).toBeFalsy();
  });
});
