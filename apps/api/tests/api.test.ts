import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import { app, login, world, type Client } from './helpers';
import * as M from '../src/models';
import { availableKg, ensureItem, receive, reserve } from '../src/services/inventoryService';

let w: Awaited<ReturnType<typeof world>>;
let seller: Client, seller2: Client, buyer: Client, broker: Client;

beforeAll(async () => {
  w = await world();
  [seller, seller2, buyer, broker] = await Promise.all([
    login('s1@test.dev'),
    login('s2@test.dev'),
    login('b1@test.dev'),
    login('admin@test.dev'),
  ]);
});

async function scanAndList(client: Client, withPickup = true) {
  // multipart upload helper (the generic wrapper above is JSON-only)
  const agent = request.agent(app);
  const email = client === seller ? 's1@test.dev' : 's2@test.dev';
  await agent.post('/api/v1/auth/login').set('x-biosnap-csrf', '1').send({ email, password: 'Passw0rd!' });
  const sc = await agent
    .post('/api/v1/ai/scan')
    .set('x-biosnap-csrf', '1')
    .field('mode', 'demo')
    .field('sampleId', 'wheat_straw')
    .field('district', 'Banswara');
  expect(sc.status).toBe(201);
  expect(sc.body.data.isDemo).toBe(true);
  const scanId = sc.body.data._id;
  const draft = await client.post('/listings', {
    scanId,
    category: 'wheat_straw',
    estimatedKgMin: 450,
    estimatedKgMax: 550,
    contamination: 'none',
    address: { district: 'Banswara', state: 'Rajasthan', country: 'IN', label: 'Farm' },
  });
  expect(draft.status).toBe(201);
  const sub = await client.post(`/listings/${draft.body.data._id}/submit`, { requestPickup: withPickup });
  expect(sub.status).toBe(200);
  return sub.body.data;
}

describe('authentication & role authorization', () => {
  it('registers, logs in and keeps the token in an HTTP-only cookie', async () => {
    const r = await request(app)
      .post('/api/v1/auth/register')
      .set('x-biosnap-csrf', '1')
      .send({ name: 'New Farmer', email: 'new@test.dev', password: 'Secret123', role: 'seller' });
    expect(r.status).toBe(201);
    const cookie = (r.headers['set-cookie'] as unknown as string[])[0];
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(JSON.stringify(r.body)).not.toMatch(/passwordHash/);
  });
  it('rejects wrong passwords with a generic message', async () => {
    const r = await request(app)
      .post('/api/v1/auth/login')
      .set('x-biosnap-csrf', '1')
      .send({ email: 's1@test.dev', password: 'nope-nope' });
    expect(r.status).toBe(401);
    expect(r.body.error.message).toBe('Email or password is incorrect');
  });
  it('requires the CSRF header on state-changing requests', async () => {
    const r = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 's1@test.dev', password: 'Passw0rd!' });
    expect(r.status).toBe(403);
  });
  it('blocks unauthenticated access', async () =>
    expect((await request(app).get('/api/v1/listings')).status).toBe(401));
  it('enforces roles on the server: sellers and buyers cannot use broker endpoints', async () => {
    expect((await seller.get('/analytics/dashboard')).status).toBe(403);
    expect((await buyer.get('/pickups')).status).toBe(200); // buyers see only their own (none)
    expect(
      (await buyer.post('/prices', { category: 'wheat_straw', state: 'Rajasthan', procurementPaisePerKg: 1 }))
        .status,
    ).toBe(403);
    expect((await seller.post('/processing/batches', {})).status).toBe(403);
    expect((await broker.get('/analytics/dashboard')).status).toBe(200);
  });
  it("a seller cannot read or cancel another seller's listing", async () => {
    const l = await scanAndList(seller, false);
    expect((await seller2.get(`/listings/${l._id}`)).status).toBe(403);
    expect((await seller2.post(`/listings/${l._id}/cancel`)).status).toBe(403);
  });
  it('rejects unsupported file types and keeps API keys out of responses', async () => {
    const agent = request.agent(app);
    await agent
      .post('/api/v1/auth/login')
      .set('x-biosnap-csrf', '1')
      .send({ email: 's1@test.dev', password: 'Passw0rd!' });
    const r = await agent
      .post('/api/v1/ai/scan')
      .set('x-biosnap-csrf', '1')
      .field('mode', 'demo')
      .attach('images', Buffer.from('not an image'), 'x.jpg');
    expect(r.status).toBe(400);
    const st = await seller.get('/ai/status');
    expect(JSON.stringify(st.body)).not.toMatch(/key/i);
  });
  it('stores uploaded photos in the database and serves them only to the owner or a broker', async () => {
    const sharp = (await import('sharp')).default;
    const png = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#7a8f3a' } })
      .png()
      .toBuffer();
    const owner = request.agent(app);
    await owner
      .post('/api/v1/auth/login')
      .set('x-biosnap-csrf', '1')
      .send({ email: 's1@test.dev', password: 'Passw0rd!' });
    const scan = await owner
      .post('/api/v1/ai/scan')
      .set('x-biosnap-csrf', '1')
      .field('mode', 'demo')
      .attach('images', png, 'pile.png');
    expect(scan.status).toBe(201);
    const name: string = scan.body.data.images[0];
    const got = await owner
      .get(`/api/v1/ai/files/${name}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(got.status).toBe(200);
    expect(got.headers['content-type']).toMatch(/image\/jpeg/);
    expect((got.body as Buffer).length).toBeGreaterThan(100); // a real JPEG, not an empty body
    expect((got.body as Buffer)[0]).toBe(0xff); // JPEG magic number
    expect((await request(app).get(`/api/v1/ai/files/${name}`)).status).toBe(401);
    expect((await buyer.get(`/ai/files/${name}`)).status).toBe(403);
  });

  it('live AI without a configured key is an explicit error, not a silent demo fallback', async () => {
    const agent = request.agent(app);
    await agent
      .post('/api/v1/auth/login')
      .set('x-biosnap-csrf', '1')
      .send({ email: 's1@test.dev', password: 'Passw0rd!' });
    const r = await agent
      .post('/api/v1/ai/scan')
      .set('x-biosnap-csrf', '1')
      .field('mode', 'live')
      .field('sampleId', 'wheat_straw');
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('LIVE_AI_NOT_CONFIGURED');
  });
});

describe('listing -> pickup -> weight verification -> payment', () => {
  let listing: any;
  it('creates a listing from a demo scan with an estimated earnings range', async () => {
    listing = await scanAndList(seller);
    expect(listing.status).toBe('SUBMITTED');
    expect(listing.pickup.status).toBe('REQUESTED');
    expect(listing.estimatedValuePaise).toBeTruthy();
  });
  it('payment is blocked before approval / weight verification', async () => {
    const r = await broker.post(`/payments/listings/${listing._id}`, { method: 'UPI' });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('PAYMENT_BEFORE_VERIFICATION');
  });
  it('rejects invalid transitions (cannot collect before assignment)', async () => {
    const r = await broker.post(`/pickups/${listing.pickup._id}/collect`);
    expect(r.status).toBe(409);
  });
  it('broker approval locks the rate; later price changes do not alter it', async () => {
    const a = await broker.post(`/listings/${listing._id}/approve`);
    expect(a.body.data.status).toBe('APPROVED');
    expect(a.body.data.lockedRatePaisePerKg).toBe(400);
    await broker.post('/prices', { category: 'wheat_straw', state: 'Rajasthan', procurementPaisePerKg: 900 });
    const again = await broker.get(`/listings/${listing._id}`);
    expect(again.body.data.lockedRatePaisePerKg).toBe(400);
    const history = await broker.get('/prices?category=wheat_straw');
    expect(history.body.data.map((p: any) => p.status)).toEqual(
      expect.arrayContaining(['ACTIVE', 'SUPERSEDED']),
    );
  });
  it('assigns a vehicle exactly once per vehicle', async () => {
    const r = await broker.post(`/pickups/${listing.pickup._id}/assign`, {
      vehicleId: String(w.vehicle._id),
      scheduledDate: new Date().toISOString(),
      estimatedDistanceKm: 40,
    });
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('VEHICLE_ASSIGNED');
    expect(r.body.data.transportCostPaise).toBeGreaterThanOrEqual(30000);
    const other = await scanAndList(seller2);
    await broker.post(`/listings/${other._id}/approve`);
    const clash = await broker.post(`/pickups/${other.pickup._id}/assign`, {
      vehicleId: String(w.vehicle._id),
      scheduledDate: new Date().toISOString(),
    });
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('VEHICLE_UNAVAILABLE');
  });
  it('seller can reschedule before dispatch, not after the vehicle is on the way', async () => {
    const date = new Date(Date.now() + 3 * 86400_000).toISOString();
    expect((await seller.post(`/pickups/${listing.pickup._id}/reschedule`, { date })).status).toBe(200);
    // rescheduling released the vehicle: broker assigns again
    expect(
      (
        await broker.post(`/pickups/${listing.pickup._id}/assign`, {
          vehicleId: String(w.vehicle._id),
          scheduledDate: date,
        })
      ).status,
    ).toBe(200);
    await broker.post(`/pickups/${listing.pickup._id}/dispatch`);
    expect((await seller.post(`/pickups/${listing.pickup._id}/cancel`)).status).toBe(409);
  });
  it('weight verification computes the payout and shows estimate vs actual', async () => {
    await broker.post(`/pickups/${listing.pickup._id}/collect`);
    const bad = await broker.post(`/pickups/${listing.pickup._id}/verify`, {
      grossKg: 100,
      tareKg: 200,
      grade: 'A',
    });
    expect(bad.status).toBe(400);
    const v = await broker.post(`/pickups/${listing.pickup._id}/verify`, {
      grossKg: 540,
      tareKg: 40,
      grade: 'A',
      moisturePct: 12,
    });
    expect(v.status).toBe(200);
    expect(v.body.data.breakdown.finalPayoutPaise).toBe(500 * 400); // 500 kg x locked Rs4, not the new Rs9 price
    expect(v.body.data.estimationDelta.verifiedKg).toBe(500);
  });
  it('records exactly one simulated payment; duplicates are refused', async () => {
    const [a, b] = await Promise.all([
      broker.post(`/payments/listings/${listing._id}`, { method: 'UPI' }),
      broker.post(`/payments/listings/${listing._id}`, { method: 'UPI' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await M.Payment.countDocuments({ listing: listing._id })).toBe(1);
    const final = await broker.get(`/listings/${listing._id}`);
    expect(final.body.data.status).toBe('SETTLED');
    expect(final.body.data.payment.simulated).toBe(true);
    const mine = await seller.get('/payments');
    expect(mine.body.data).toHaveLength(1);
    expect((await seller2.get('/payments')).body.data).toHaveLength(0);
  });
  it('cancelled listings can never be collected or paid', async () => {
    const l = await scanAndList(seller2);
    await broker.post(`/listings/${l._id}/approve`);
    expect((await seller2.post(`/listings/${l._id}/cancel`)).status).toBe(200);
    expect((await broker.post(`/pickups/${l.pickup._id}/collect`)).status).toBe(409);
    expect((await broker.post(`/payments/listings/${l._id}`, { method: 'UPI' })).status).toBe(409);
  });
});

describe('inventory, processing and B2B orders', () => {
  let rawItem: any, product: any;
  it('delivers verified raw material to a hub exactly once', async () => {
    const l = await scanAndList(seller);
    await broker.post(`/listings/${l._id}/approve`);
    await broker.post(`/pickups/${l.pickup._id}/assign`, {
      vehicleId: String(w.vehicle._id),
      scheduledDate: new Date().toISOString(),
    });
    await broker.post(`/pickups/${l.pickup._id}/dispatch`);
    await broker.post(`/pickups/${l.pickup._id}/collect`);
    await broker.post(`/pickups/${l.pickup._id}/verify`, { grossKg: 2100, tareKg: 100, grade: 'A' });
    expect(
      (await broker.post(`/pickups/${l.pickup._id}/deliver-to-hub`, { hubId: String(w.hub._id) })).status,
    ).toBe(200);
    expect(
      (await broker.post(`/pickups/${l.pickup._id}/deliver-to-hub`, { hubId: String(w.hub._id) })).status,
    ).toBe(409);
    rawItem = await M.InventoryItem.findOne({ productType: 'RAW_BIOMASS', category: 'wheat_straw' });
    expect(rawItem.quantityKg).toBe(2000);
    expect(rawItem.avgCostPaisePerKg).toBeGreaterThan(0);
  });
  it('processing consumes raw stock once and produces finished inventory by configured yield', async () => {
    const b = await broker.post('/processing/batches', {
      hubId: String(w.hub._id),
      category: 'wheat_straw',
      outputType: 'PELLET',
      inputKg: 1500,
    });
    expect(b.status).toBe(201);
    expect((await M.InventoryItem.findById(rawItem._id))!.quantityKg).toBe(500);
    const tooMuch = await broker.post('/processing/batches', {
      hubId: String(w.hub._id),
      category: 'wheat_straw',
      outputType: 'PELLET',
      inputKg: 1000,
    });
    expect(tooMuch.status).toBe(409);
    expect(tooMuch.body.error.code).toBe('INSUFFICIENT_STOCK');
    for (const to of ['SORTING', 'DRYING', 'SIZE_REDUCTION', 'PROCESSING', 'QUALITY_CHECK'])
      expect((await broker.post(`/processing/batches/${b.body.data._id}/advance`, { to })).status).toBe(200);
    expect(
      (await broker.post(`/processing/batches/${b.body.data._id}/advance`, { to: 'COMPLETED' })).status,
    ).toBe(400); // output weight required
    const done = await broker.post(`/processing/batches/${b.body.data._id}/advance`, {
      to: 'COMPLETED',
      actualOutputKg: 1270,
    });
    expect(done.body.data.lossKg).toBe(230);
    const pellets = await M.InventoryItem.findOne({ productType: 'PELLET' });
    expect(pellets!.quantityKg).toBe(1270);
    // cannot complete twice
    expect(
      (
        await broker.post(`/processing/batches/${b.body.data._id}/advance`, {
          to: 'COMPLETED',
          actualOutputKg: 1270,
        })
      ).status,
    ).toBe(409);
    expect((await M.InventoryItem.findById(pellets!._id))!.quantityKg).toBe(1270);
  });
  it('lists the product with live availability; raw and processed stay distinct', async () => {
    const pellets = await M.InventoryItem.findOne({ productType: 'PELLET' });
    product = await M.Product.create({
      name: 'Test pellets',
      productType: 'PELLET',
      category: 'wheat_straw',
      pricePerTonnePaise: 980000,
      minOrderKg: 250,
      hub: w.hub._id,
      inventoryItem: pellets!._id,
      deliveryOptions: ['SELF_PICKUP', 'DELIVERY'],
    });
    await M.Product.create({
      name: 'CBG enquiry',
      productType: 'CBG_ENQUIRY',
      category: 'mixed_biomass' as any,
      pricePerTonnePaise: 0,
    }).catch(() => undefined);
    const list = await request(app).get('/api/v1/products?type=PELLET');
    expect(list.body.data[0]).toMatchObject({
      availableKg: 1270,
      availability: 'IN_STOCK',
      productType: 'PELLET',
    });
  });
  const order = (qty: number, extra: object = {}) => ({
    items: [{ productId: String(product._id), quantityKg: qty }],
    fulfilment: 'DELIVERY',
    company: { name: 'Test Co' },
    location: { district: 'Jaipur', state: 'Rajasthan', country: 'IN', label: 'Plant' },
    preferredDate: new Date(Date.now() + 5 * 86400_000).toISOString(),
    timeSlot: 'MORNING',
    contact: { name: 'Buyer', phone: '+91 90001 00000' },
    ...extra,
  });
  it('prices orders on the server and refuses quantities above stock (suggesting a quotation)', async () => {
    const q = await buyer.post('/orders/quote', order(1000));
    expect(q.body.data.pricing.subtotalPaise).toBe(980000);
    expect(q.body.data.pricing.totalPaise).toBe(
      q.body.data.pricing.subtotalPaise +
        q.body.data.pricing.transportPaise +
        q.body.data.pricing.additionalPaise +
        q.body.data.pricing.taxPaise,
    );
    const over = await buyer.post('/orders', order(5000));
    expect(over.status).toBe(409);
    expect(over.body.error.details.suggestQuotation).toBe(true);
    expect((await buyer.post('/orders', order(100))).status).toBe(400); // below MOQ
    expect((await seller.post('/orders', order(1000))).status).toBe(403);
  });
  it('confirming reserves stock atomically; two orders cannot oversell', async () => {
    const o1 = (await buyer.post('/orders', order(800))).body.data;
    const o2 = (await buyer.post('/orders', order(800))).body.data;
    const [a, b] = await Promise.all([
      broker.post(`/orders/${o1._id}/advance`, { to: 'CONFIRMED' }),
      broker.post(`/orders/${o2._id}/advance`, { to: 'CONFIRMED' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const item = await M.InventoryItem.findById(product.inventoryItem);
    expect(item!.reservedKg).toBe(800);
    expect(availableKg(item!)).toBe(470);
    const winner = a.status === 200 ? o1 : o2;
    const loser = a.status === 200 ? o2 : o1;
    expect((await M.B2BOrder.findById(loser._id))!.status).toBe('PLACED'); // failed reservation leaves the order untouched
    // double-confirm and mismatched fulfilment are rejected
    expect((await broker.post(`/orders/${winner._id}/advance`, { to: 'CONFIRMED' })).status).toBe(409);
    await broker.post(`/orders/${winner._id}/advance`, { to: 'READY' });
    expect((await broker.post(`/orders/${winner._id}/advance`, { to: 'PICKUP_SCHEDULED' })).status).toBe(409);
    // another buyer's data is private
    expect((await seller2.get(`/orders/${winner._id}`)).status).toBe(403);
    // cancelling releases the reservation once
    expect((await buyer.post(`/orders/${winner._id}/cancel`)).status).toBe(200);
    expect((await M.InventoryItem.findById(product.inventoryItem))!.reservedKg).toBe(0);
    expect((await buyer.post(`/orders/${winner._id}/cancel`)).status).toBe(409);
  });
  it('completed orders dispatch stock, snapshot cost and appear in finance', async () => {
    const o = (await buyer.post('/orders', order(1000))).body.data;
    for (const to of ['CONFIRMED', 'READY', 'DISPATCHED', 'COMPLETED'])
      expect((await broker.post(`/orders/${o._id}/advance`, { to })).status).toBe(200);
    const item = await M.InventoryItem.findById(product.inventoryItem);
    expect(item).toMatchObject({ quantityKg: 270, reservedKg: 0 });
    const fin = (await broker.get('/analytics/finance')).body.data;
    expect(fin.completedOrders).toBe(1);
    expect(fin.revenuePaise).toBe(
      o.pricing.subtotalPaise + o.pricing.transportPaise + o.pricing.additionalPaise,
    );
    expect(fin.cogsPaise).toBeGreaterThan(0);
    expect(fin.grossContributionPaise).toBe(fin.revenuePaise - fin.cogsPaise - fin.deliveryLogisticsPaise);
    const inv = await buyer.get(`/orders/${o._id}/invoice`);
    expect(inv.text).toMatch(/DEMONSTRATION INVOICE/);
    // later price edits never touch an existing order
    await broker.patch(`/products/${product._id}`, { pricePerTonnePaise: 1 });
    expect((await buyer.get(`/orders/${o._id}`)).body.data.items[0].pricePerTonnePaise).toBe(980000);
  });
  it('CBG is enquiry-only, handled through quotations', async () => {
    const cbg = await M.Product.create({
      name: 'CBG',
      productType: 'CBG_ENQUIRY',
      category: 'mixed_biomass' as any,
      pricePerTonnePaise: 0,
    });
    const r = await buyer.post(
      '/orders',
      order(1000, { items: [{ productId: String(cbg._id), quantityKg: 1000 }] }),
    );
    expect(r.body.error.code).toBe('CBG_ENQUIRY_ONLY');
    const q = await buyer.post('/quotations', {
      type: 'CBG_ENQUIRY',
      quantityKg: 5000,
      frequency: 'MONTHLY',
    });
    expect(q.status).toBe(201);
    const quoted = await broker.post(`/quotations/${q.body.data._id}/quote`, { pricePerTonnePaise: 123456 });
    expect(quoted.body.data.status).toBe('QUOTED');
    expect(
      (await buyer.post(`/quotations/${q.body.data._id}/respond`, { to: 'ACCEPTED' })).body.data.status,
    ).toBe('ACCEPTED');
  });
});

describe('inventory primitives', () => {
  it('reserve() is a guarded compare-and-set: concurrent reservations cannot exceed stock', async () => {
    const item = await ensureItem({ hub: w.hub._id, productType: 'BRIQUETTE', category: 'wheat_straw' });
    await receive(item._id, 1000, 5_000_000, 'ADJUST');
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => reserve(item._id, 300)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    const after = await M.InventoryItem.findById(item._id);
    expect(after!.reservedKg).toBe(900);
    expect(after!.quantityKg).toBe(1000);
    void Types;
  });
});

describe('audit & notifications', () => {
  it('records broker actions and notifies the seller', async () => {
    const logs = await broker.get('/analytics/audit-logs');
    expect(logs.body.data.map((l: any) => l.action)).toEqual(
      expect.arrayContaining(['listing.approve', 'pickup.verifyWeight', 'payment.record']),
    );
    const n = await seller.get('/notifications');
    expect(n.body.data.length).toBeGreaterThan(0);
  });
});
