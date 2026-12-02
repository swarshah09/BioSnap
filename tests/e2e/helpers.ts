import { expect, type Page } from '@playwright/test';

/** There is no sign-in for now: opening /<role>/dashboard enters that app as its demo user. */
export async function enterAs(
  page: Page,
  role: 'seller' | 'consumer' | 'broker',
  opts: { keepLanguage?: boolean } = {},
) {
  await page.goto(`/${role}/dashboard`);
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

/** Switch the pitch demo between roles without leaving the browser (same database). */
export async function switchRole(page: Page, role: 'seller' | 'consumer' | 'broker') {
  await enterAs(page, role);
}
