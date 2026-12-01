import { beforeAll, describe, expect, it } from 'vitest';
import { initI18n, setAppLanguage } from '@/i18n';
import { kgRange, money, moneyRange, num, weight } from './format';

beforeAll(async () => {
  await initI18n();
  await setAppLanguage('en');
});

describe('locale-aware formatting (paise in, rupees out)', () => {
  it('formats INR with Indian digit grouping', () => {
    expect(money(180000)).toBe('₹1,800');
    expect(money(12345678)).toBe('₹1,23,457');
    expect(money(null)).toBe('-');
  });
  it('formats money ranges without repeating the symbol', () =>
    expect(moneyRange(180000, 220000)).toBe('₹1,800–2,200'));
  it('formats weight ranges and picks tonnes for large amounts', () => {
    expect(kgRange(450, 550)).toBe('450–550 kg');
    expect(weight(2500)).toBe('2.5 tonne');
    expect(weight(450)).toBe('450 kg');
    expect(num(1234.5, 1)).toBe('1,234.5');
  });
});
