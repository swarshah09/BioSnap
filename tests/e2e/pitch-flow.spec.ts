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
  await page.getByLabel('Hub', { exact: true }).selectOption({ label: 'Banswara Storage Hub (Demo)' });
  await page.getByRole('dialog').getByRole('button', { name: 'Deliver to hub' }).click();
  await expect(pr.getByText('At hub')).toBeVisible();

  // farmer sees the verified weight and the payment
  await switchRole(page, 'seller');
  await page.goto('/seller/earnings');
  await expect(page.getByRole('link', { name: 'Wheat straw' }).first()).toBeVisible();
});

test('4. delivered waste is segregated by material and grade into storage lots', async ({ page }) => {
  await enterAs(page, 'broker');
  await page.goto('/broker/dashboard');
  await expect(page.getByRole('heading', { name: 'Operations pipeline' })).toBeVisible();
  for (const stage of ['Collected', 'Segregated at hubs', 'Aggregated stock', 'Free to sell', 'Sold in bulk'])
    await expect(page.getByText(stage, { exact: true })).toBeVisible();
  await expect(page.getByText(/^Grade A stock$/)).toBeVisible();
  await page.goto('/broker/inventory');
  await expect(page.getByRole('tab', { name: 'Segregated waste' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Quality grade' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Processed fuel' })).toHaveCount(0); // finished-fuel stock is switched off
});

test('5. manufacturer places a bulk order; BioSnap quotes, allocates and fulfils it', async ({ page }) => {
  await enterAs(page, 'broker');
  await page.goto('/broker/finance');
  await expect(page.getByText('Revenue').first()).toBeVisible();
  revenueBefore = num(
    (await page
      .getByText(/^₹[\d,]+$/)
      .first()
      .textContent()) ?? '0',
  );

  // buyer: demand-driven request (no listings to browse, no stock check)
  await switchRole(page, 'consumer');
  await page.goto('/consumer/orders/new');
  await page.getByLabel('Agricultural waste type').selectOption('rice_straw');
  await page.getByLabel('Quality grade').selectOption('A');
  await page.getByLabel('Required quantity (kg)').fill('800');
  await page.getByRole('radio', { name: /Self-pickup/ }).click();
  await page.getByLabel('Preferred collection district').fill('Kota');
  await page.getByLabel('Company name').fill('Demo Pellets Pvt Ltd');
  await page.getByLabel('Contact person').fill('Buyer Contact');
  await page.getByLabel('Phone (optional)').fill('+91 90001 12345');
  await page.getByRole('button', { name: 'Submit bulk order request' }).click();
  await expect(page.getByRole('heading', { name: /Order ORD-/ })).toBeVisible();
  await expect(page.getByText('Order requested').first()).toBeVisible();
  const code = (await page.getByRole('heading', { name: /Order ORD-/ }).textContent())!.match(
    /ORD-\d{6}/,
  )![0];
  const id = page.url().split('/').pop()!;

  // broker: review -> stock check -> quotation
  await switchRole(page, 'broker');
  await page.goto(`/broker/bulk-orders/${id}`);
  await page.getByRole('button', { name: 'Start review' }).click();
  await expect(page.getByRole('heading', { name: 'Stock check' })).toBeVisible();
  await page.getByLabel('Price per tonne (₹)').fill('6200');
  await page.getByRole('button', { name: 'Send quotation' }).click();
  await expect(page.getByText('Waiting for the buyer to confirm')).toBeVisible();

  // buyer: reviews the quotation and confirms
  await switchRole(page, 'consumer');
  await page.goto(`/consumer/orders/${id}`);
  await expect(page.getByRole('heading', { name: 'Quotation' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm order' }).click();
  await expect(page.getByText('Thank you for confirming').first()).toBeVisible();

  // broker: allocate from stock, mark ready, hand over
  await switchRole(page, 'broker');
  await page.goto(`/broker/bulk-orders/${id}`);
  await page.getByRole('button', { name: 'Auto-allocate' }).click();
  await expect(page.getByText('800 kg of 800 kg allocated.')).toBeVisible();
  await page.getByRole('button', { name: 'Mark ready for pickup / delivery' }).click();
  await page.getByRole('button', { name: 'Mark collected / delivered' }).click();
  await expect(page.getByText('Completed', { exact: true }).first()).toBeVisible();

  // buyer sees the completed order and invoice, with no supplier or stock details
  await switchRole(page, 'consumer');
  await page.goto('/consumer/orders');
  await expect(page.getByRole('row').filter({ hasText: code })).toContainText('Completed');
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
