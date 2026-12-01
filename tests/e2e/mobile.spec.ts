import { expect, test } from '@playwright/test';
import { enterAs, setLanguage } from './helpers';

// Mobile (Pixel 5) check of the farmer's primary demo flow, plus responsive layout guarantees.
test('farmer flow works on a phone viewport without horizontal scrolling', async ({ page }) => {
  await enterAs(page, 'seller');
  await expect(page.getByRole('link', { name: /Scan My Waste/ })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  // bottom navigation + persistent Help me
  for (const name of ['Home', 'Scan', 'My Waste', 'Earnings', 'Help'])
    await expect(
      page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name }),
    ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Help me' })).toBeVisible();

  await page
    .getByRole('link', { name: /Scan My Waste/ })
    .first()
    .click();
  await page.getByRole('button', { name: /Try a demo sample/ }).click();
  await page.getByRole('button', { name: 'Wheat straw' }).first().click();
  await page.getByRole('button', { name: 'Analyse my waste' }).click();
  await expect(page.getByText(/We found Wheat straw/)).toBeVisible();
  // primary touch targets are at least 48px tall
  const h = await page
    .getByRole('link', { name: 'Sell this waste' })
    .evaluate((e) => e.getBoundingClientRect().height);
  expect(h).toBeGreaterThanOrEqual(48);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBeLessThanOrEqual(1);
});

test('language switching: Hindi UI, English UI, and honest fallback for an unavailable dialect (pitch scene 1)', async ({
  page,
}) => {
  await enterAs(page, 'seller', { keepLanguage: true });
  await setLanguage(page, 'हिन्दी');
  await expect(page.getByRole('link', { name: /मेरा कचरा स्कैन करें/ })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await setLanguage(page, 'English');
  await expect(page.getByRole('link', { name: /Scan My Waste/ })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  // Marwari has no translation yet: the UI falls back to Hindi and the picker says so.
  await page.getByRole('button', { name: 'Change language' }).first().click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Show all/ })
    .click();
  await expect(
    page
      .getByRole('dialog')
      .getByText(/Not yet available – shows Hindi/)
      .first(),
  ).toBeVisible();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Marwari/ })
    .click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await page.keyboard.press('Escape');
  await setLanguage(page, 'English');
});
