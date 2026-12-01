import { expect, type Page } from '@playwright/test';

/** One-click demo role entry (the /demo page is only available when the server runs with DEMO_MODE=true). */
export async function enterAs(
  page: Page,
  role: 'seller' | 'consumer' | 'broker',
  opts: { keepLanguage?: boolean } = {},
) {
  await page.goto('/demo');
  const idx = { seller: 0, consumer: 1, broker: 2 }[role];
  await page.getByRole('button', { name: 'Enter', exact: true }).nth(idx).click();
  await expect(page).toHaveURL(new RegExp(`/${role}/dashboard`));
  // The demo farmer's saved language is Hindi (pitch scene 1). Tests switch to English through the real language picker.
  if (!opts.keepLanguage) await setLanguage(page, 'English');
}

export async function setLanguage(page: Page, nativeName: string) {
  await page
    .getByRole('button', { name: /Change language|भाषा बदलें/ })
    .first()
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(`^${nativeName}`) })
    .first()
    .click();
  await page.keyboard.press('Escape');
}

export const rupees = (n: number) => new RegExp(`₹\\s?${n.toLocaleString('en-IN')}`);

/** Switch the pitch demo between roles without leaving the browser (same database, same session cookie swap). */
export async function switchRole(page: Page, role: 'seller' | 'consumer' | 'broker') {
  await page.request.post('/api/v1/auth/logout', { headers: { 'x-biosnap-csrf': '1' } });
  await enterAs(page, role);
}
