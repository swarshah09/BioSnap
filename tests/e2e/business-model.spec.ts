import { expect, test } from '@playwright/test';
import { enterAs, setLanguage } from './helpers';

// Revised model: BioSnap collects, segregates, aggregates and sells RAW agricultural waste to biogas and pellet
// manufacturers. Buyers do not browse listings: they place demand-driven bulk orders and BioSnap sources them.
test('role chooser and the bulk order form reflect the demand-driven model', async ({ page }) => {
  await page.goto('/select-role');
  await expect(page.getByRole('link', { name: /I buy agricultural waste/ })).toBeVisible();
  await expect(page.getByText(/biomass fuel/i)).toHaveCount(0);
  await expect(
    page.getByText(
      'Manufacturers and industrial buyers: purchase segregated agricultural waste in bulk, schedule pickup or delivery, and track orders.',
    ),
  ).toBeVisible();

  await enterAs(page, 'consumer');
  await page.goto('/consumer/orders/new');
  await expect(page.getByRole('heading', { name: 'Place Bulk Order' })).toBeVisible();
  await expect(page.getByText(/even if the material is not available today/)).toBeVisible();
  // no marketplace or cart in the buyer menu
  await expect(page.getByRole('link', { name: /^Marketplace$/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^Cart/ })).toHaveCount(0);

  // below the bulk minimum is refused with a clear message
  await page.getByLabel('Required quantity (kg)').fill('100');
  await page.getByRole('radio', { name: /Self-pickup/ }).click();
  await page.getByLabel('Preferred collection district').fill('Kota');
  await page.getByLabel('Company name').fill('Demo Pellets Pvt Ltd');
  await page.getByLabel('Contact person').fill('Buyer');
  await page.getByLabel('Phone (optional)').fill('+91 90001 12345');
  await page.getByRole('button', { name: 'Submit bulk order request' }).click();
  await expect(page.getByText('Bulk orders start at 500 kg').first()).toBeVisible();

  // a request far above any stock is accepted: availability never blocks an order
  await page.getByLabel('Required quantity (kg)').fill('50000');
  await page.getByRole('button', { name: 'Submit bulk order request' }).click();
  await expect(page.getByRole('heading', { name: /Order ORD-/ })).toBeVisible();
  await expect(page.getByText('BioSnap has received your request').first()).toBeVisible();
  await expect(page.getByText(/Awaiting quotation/).first()).toBeVisible();

  // the buyer-facing API carries no listing, supplier, stock or cost data
  const id = page.url().split('/').pop()!;
  const mine = await page.request.get(`/api/v1/bulk-orders/${id}`, {
    headers: { 'x-biosnap-role': 'consumer' },
  });
  const text = JSON.stringify(await mine.json());
  for (const secret of ['allocations', 'sourcing', 'inventoryItem', 'cogsPaise', 'seller'])
    expect(text).not.toContain(secret);
});

test('listing marketplace, manufacturing and processed fuels are unreachable by menu, route and API', async ({
  page,
}) => {
  await enterAs(page, 'consumer');
  for (const path of [
    '/consumer/marketplace',
    '/consumer/cart',
    '/consumer/checkout',
    '/consumer/products/abc',
    '/marketplace',
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/consumer\/orders\/new/);
  }
  await enterAs(page, 'broker');
  await expect(page.getByRole('link', { name: /Processing batches/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^B2B orders$/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /^Bulk orders$/ })).toBeVisible();
  for (const [path, to] of [
    ['/broker/processing-batches', /\/broker\/dashboard/],
    ['/broker/orders', /\/broker\/bulk-orders/],
  ] as const) {
    await page.goto(path);
    await expect(page).toHaveURL(to);
  }

  const flags = await (await page.request.get('/api/v1/features')).json();
  expect(flags.data).toEqual({ processedFuelSales: false, manufacturing: false, listingMarketplace: false });
  const h = { 'x-biosnap-csrf': '1', 'x-biosnap-role': 'broker' };
  for (const path of ['/api/v1/processing/batches', '/api/v1/products']) {
    const r = await page.request.get(path, { headers: h });
    expect(r.status(), path).toBe(404);
    expect((await r.json()).error.code).toBe('FEATURE_DISABLED');
  }
  const cbg = await page.request.post('/api/v1/quotations', {
    headers: { ...h, 'x-biosnap-role': 'consumer' },
    data: { type: 'CBG_ENQUIRY', quantityKg: 1000 },
  });
  expect(cbg.status()).toBe(404);
});

test('landing page and demo walkthrough describe the new model', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(/segregates it by material and quality/).first()).toBeVisible();
  await page.getByRole('link', { name: /Buy Agri-Waste/ }).click();
  await expect(page).toHaveURL(/\/consumer\/orders\/new/);
  await page.goto('/demo');
  await expect(page.getByText('Segregation and storage')).toBeVisible();
  await expect(page.getByText('Place a bulk order')).toBeVisible();
  await setLanguage(page, 'हिन्दी');
  await page.goto('/select-role');
  await expect(page.getByText('मैं कृषि कचरा खरीदता हूँ')).toBeVisible();
  await setLanguage(page, 'English');
});
