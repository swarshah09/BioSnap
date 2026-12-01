import { expect, test } from '@playwright/test';
import { enterAs, switchRole } from './helpers';

// The full pitch story across all three roles against one database:
//   1 farmer scans + lists  2 broker approves + collects  3 broker verifies weight + pays
//   4 processing batch makes finished stock  5 buyer orders  6 broker dashboard reflects it all.
test.describe.configure({ mode: 'serial' });

let listingCode = '';
let revenueBefore = 0;
const num = (s: string) => Number(s.replace(/[^\d.]/g, ''));

test('1. farmer scans waste and creates a listing', async ({ page }) => {
  await enterAs(page, 'seller');
  await page.goto('/seller/scan');
  await page.getByRole('button', { name: /Try a demo sample/ }).click();
  await page.getByRole('button', { name: 'Wheat straw' }).first().click();
  await page.getByRole('button', { name: 'Analyse my waste' }).click();

  // The pitch example: wheat straw, 450-550 kg, Rs 4/kg => Rs 1,800-2,200, clearly marked as a demo estimate.
  await expect(page.getByText('Demo estimate.')).toBeVisible();
  await expect(page.getByText(/We found Wheat straw\. You may earn between ₹1,800 and ₹2,200/)).toBeVisible();
  await expect(page.getByText('450–550 kg').first()).toBeVisible();
  await expect(page.getByText(/Final payment is decided after BioSnap weighs/).first()).toBeVisible();

  await page.getByRole('link', { name: 'Sell this waste' }).click();
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Review and submit' })).toBeVisible();
  await page.getByRole('button', { name: 'Submit my listing' }).click();
  await expect(page.getByRole('heading', { name: 'Listing sent' })).toBeVisible();
  listingCode = (await page
    .getByText(/LST-\d{6}/)
    .first()
    .textContent())!.match(/LST-\d{6}/)![0];
});

test('2. broker approves, assigns a vehicle and completes collection', async ({ page }) => {
  await enterAs(page, 'broker');
  await page.goto('/broker/procurement');
  const row = page.getByRole('row').filter({ hasText: listingCode });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Approve' }).click();
  await page.goto('/broker/pickups');
  const pr = page.getByRole('row').filter({ hasText: listingCode });
  await pr.getByRole('button', { name: 'Assign vehicle' }).click();
  await page.getByLabel('Vehicle', { exact: true }).selectOption({ index: 1 });
  await page.getByRole('dialog').getByRole('button', { name: 'Assign vehicle' }).click();
  await expect(pr.getByRole('button', { name: 'Dispatch' })).toBeVisible();
  await pr.getByRole('button', { name: 'Dispatch' }).click();
  await pr.getByRole('button', { name: 'Mark collected' }).click();
  await expect(pr.getByRole('button', { name: 'Verify weight' })).toBeVisible();
});

test('3. broker verifies weight and records a simulated payment', async ({ page }) => {
  await enterAs(page, 'broker');
  await page.goto('/broker/pickups');
  const pr = page.getByRole('row').filter({ hasText: listingCode });
  await pr.getByRole('button', { name: 'Verify weight' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Total weight with vehicle/bags').fill('540');
  await dlg.getByLabel('Weight of bags/vehicle').fill('40');
  await dlg.getByRole('button', { name: 'Verify and calculate payout' }).click();
  await expect(
    dlg.getByText('Weight verified. The payout was calculated from the physical weight.'),
  ).toBeVisible();
  await expect(dlg.locator('strong', { hasText: '₹2,000' })).toBeVisible(); // 500 kg x locked Rs 4/kg, grade A
  await dlg.getByRole('button', { name: 'Close' }).last().click(); // footer button
  await pr.getByRole('button', { name: 'Record payment' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Record payment' }).click();
  await expect(pr.getByRole('button', { name: 'Deliver to hub' })).toBeVisible();
  await pr.getByRole('button', { name: 'Deliver to hub' }).click();
  await page.getByLabel('Hub', { exact: true }).selectOption({ label: 'Banswara Biomass Hub (Demo)' });
  await page.getByRole('dialog').getByRole('button', { name: 'Deliver to hub' }).click();
  await expect(pr.getByText('At hub')).toBeVisible();

  // farmer sees the verified weight and the payment
  await switchRole(page, 'seller');
  await page.goto('/seller/earnings');
  await expect(page.getByRole('link', { name: 'Wheat straw' }).first()).toBeVisible();
});

test('4. processing batch turns raw stock into finished inventory', async ({ page }) => {
  await enterAs(page, 'broker');
  await page.goto('/broker/inventory');
  await expect(page.getByRole('tab', { name: 'Raw biomass' })).toBeVisible();
  await page.goto('/broker/processing-batches');
  await page.getByRole('button', { name: 'New batch' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Hub', { exact: true }).selectOption({ label: 'Banswara Biomass Hub (Demo)' });
  await dlg.getByLabel('Waste type').selectOption('wheat_straw');
  await dlg.getByLabel('Input (kg)').fill('400');
  await dlg.getByRole('button', { name: 'Start batch' }).click();
  await expect(page.getByRole('row').nth(1)).toContainText('400 kg'); // wait for the refreshed table
  // newest batch is the first data row; address it by its code because its stage text changes as we advance it
  const code = (await page.getByRole('row').nth(1).locator('td').first().textContent())!.trim();
  const newest = page.getByRole('row').filter({ hasText: code });
  for (let i = 0; i < 5; i++) {
    await newest.getByRole('button', { name: /^Move to:/ }).click();
    await page.waitForTimeout(300);
  }
  await newest.getByRole('button', { name: 'Complete batch' }).click();
  await page.getByRole('dialog').getByLabel('Actual output (kg)').fill('340');
  await page.getByRole('dialog').getByRole('button', { name: 'Complete batch' }).click();
  await expect(newest.getByText('Finished inventory available')).toBeVisible();
});

test('5. industrial buyer purchases available stock', async ({ page }) => {
  await enterAs(page, 'broker');
  await page.goto('/broker/finance');
  await expect(page.getByText('Revenue').first()).toBeVisible();
  revenueBefore = num(
    (await page
      .getByText(/^₹[\d,]+$/)
      .first()
      .textContent()) ?? '0',
  );

  await switchRole(page, 'consumer');
  await page.goto('/consumer/marketplace?type=PELLET');
  await page
    .getByRole('link', { name: /Wheat straw biomass pellets/ })
    .first()
    .click();
  await expect(page.getByText('Specification values are illustrative demonstration data.')).toBeVisible();
  await page.getByLabel('Quantity (kg)').fill('500');
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await page.getByRole('button', { name: 'Go to checkout' }).click();
  await page.getByRole('radio', { name: /Self-pickup/ }).click();
  await page.getByLabel('Company name').fill('Demo Boilers Pvt Ltd');
  await page.getByLabel('Collection centre district').fill('Banswara');
  await page.getByLabel('Contact person').fill('Buyer Contact');
  await page.getByLabel('Phone (optional)').fill('+91 90001 12345');
  await page.getByRole('button', { name: 'Place order' }).click();
  await expect(page.getByRole('heading', { name: /Order ORD-/ })).toBeVisible();
  await expect(page.getByText('Order placed').first()).toBeVisible();

  // broker confirms (reserves stock), readies, schedules pickup and completes
  const code = (await page.getByRole('heading', { name: /Order ORD-/ }).textContent())!.match(
    /ORD-\d{6}/,
  )![0];
  await switchRole(page, 'broker');
  await page.goto('/broker/orders');
  const or = page.getByRole('row').filter({ hasText: code });
  await or.getByRole('button', { name: 'Confirm & reserve stock' }).click();
  await or.getByRole('button', { name: 'Mark ready' }).click();
  await or.getByRole('button', { name: 'Schedule pickup' }).click();
  await or.getByRole('button', { name: 'Complete' }).click();
  await expect(or.getByText('Collected / delivered – order completed')).toBeVisible();
});

test('6. broker dashboard reflects the updated transactions', async ({ page }) => {
  await enterAs(page, 'broker');
  await page.goto('/broker/finance');
  await expect(page.getByText('Revenue').first()).toBeVisible();
  const after = num(
    (await page
      .getByText(/^₹[\d,]+$/)
      .first()
      .textContent()) ?? '0',
  );
  expect(after).toBeGreaterThan(revenueBefore); // the new order's revenue is recognised
  await expect(page.getByText(/not net profit|NOT net profit/).first()).toBeVisible();
  await page.goto('/broker/dashboard');
  await expect(page.getByText('Farmer earnings generated')).toBeVisible();
  await page.goto('/broker/audit-logs');
  await expect(page.getByText('payment.record').first()).toBeVisible();
});
