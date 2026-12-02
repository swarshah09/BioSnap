import { expect, test } from '@playwright/test';
import { enterAs } from './helpers';

// Sign-in is switched off for now: every app opens directly as its demo user.
test('no sign-in or sign-out anywhere, and every app works without authenticating', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: /sign in/i })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Open app' })).toBeVisible();

  // old links land on the app chooser
  for (const path of ['/login', '/register']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/select-role$/);
  }
  await expect(page.getByRole('link', { name: /sign in|create a (seller|buyer) account/i })).toHaveCount(0);

  // the chooser opens each app directly
  await page.getByRole('link', { name: /I buy agricultural waste/ }).click();
  await expect(page).toHaveURL(/\/consumer\/dashboard/);

  for (const role of ['seller', 'consumer', 'broker'] as const) {
    await enterAs(page, role);
    await expect(page.getByRole('button', { name: /sign out|log out/i })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Switch app' })).toBeVisible();
  }

  // the public marketplace and the direct API both work with no credentials at all
  await page.goto('/marketplace'); // the listing marketplace is off: it lands on the bulk-order form
  await expect(page).toHaveURL(/\/consumer\/orders\/new/);
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  const me = await page.request.get('/api/v1/users/me', { headers: { 'x-biosnap-role': 'broker' } });
  expect(me.ok()).toBe(true);
  expect((await me.json()).data.role).toBe('broker');
  expect(
    (
      await page.request.post('/api/v1/auth/login', { headers: { 'x-biosnap-csrf': '1' }, data: {} })
    ).status(),
  ).toBe(404);
});
