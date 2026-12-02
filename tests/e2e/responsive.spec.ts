import { expect, test } from '@playwright/test';

// Layout guard: no page may scroll sideways at phone, tablet or laptop widths, and the admin menu must be reachable on a phone.
const WIDTHS = [
  { name: 'small phone', width: 360, height: 740 },
  { name: 'tablet', width: 820, height: 1100 },
  { name: 'laptop', width: 1024, height: 768 },
];
const PAGES = [
  '/',
  '/select-role',
  '/how-it-works',
  '/impact',
  '/demo',
  '/seller/dashboard',
  '/seller/scan',
  '/seller/listings/new',
  '/consumer/dashboard',
  '/consumer/orders/new',
  '/consumer/orders',
  '/broker/dashboard',
  '/broker/bulk-orders',
  '/broker/inventory',
  '/broker/listings',
  '/broker/finance',
  '/broker/settings',
];

for (const w of WIDTHS) {
  test(`no horizontal scrolling at ${w.name} (${w.width}px)`, async ({ page }) => {
    await page.setViewportSize({ width: w.width, height: w.height });
    const bad: string[] = [];
    for (const path of PAGES) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (over > 0) bad.push(`${path} (+${over}px)`);
    }
    expect(bad, bad.join(', ')).toEqual([]);
  });
}

test('admin console menu opens as a drawer on a phone and closes after navigating', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/broker/dashboard');
  const menu = page.getByRole('button', { name: /sidebar|menu/i }).first();
  await expect(menu).toBeVisible();
  await expect(page.getByRole('link', { name: 'Bulk orders' })).not.toBeInViewport();
  await menu.click();
  await expect(page.getByRole('link', { name: 'Bulk orders' })).toBeInViewport();
  await page.getByRole('link', { name: 'Bulk orders' }).click();
  await expect(page).toHaveURL(/\/broker\/bulk-orders/);
  await expect(page.getByRole('link', { name: 'Inventory' })).not.toBeInViewport();
});

test('buyer menu is a scrollable row of links on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/consumer/dashboard');
  const menu = page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Place Bulk Order' });
  await expect(menu).toBeVisible();
  await menu.click();
  await expect(page).toHaveURL(/\/consumer\/orders\/new/);
});
