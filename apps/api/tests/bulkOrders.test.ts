import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, login, world, type Client } from './helpers';
import * as M from '../src/models';
import { env } from '../src/config/env';
import { ensureItem, receive } from '../src/services/inventoryService';

// Demand-driven procurement: buyers request material, BioSnap sources and fulfils it. The old listing-based
// marketplace is OFF (FEATURE_LISTING_MARKETPLACE=false) in this suite.
let w: Awaited<ReturnType<typeof world>>;
let buyer: Client, buyer2: Client, broker: Client, seller: Client;
let lotA1: any, lotA2: any, lotB: any;

const body = (extra: object = {}) => ({
  category: 'wheat_straw',
  grade: 'A',
  quantityKg: 4000,
  preferredDate: new Date(Date.now() + 7 * 86400_000).toISOString(),
  fulfilment: 'DELIVERY',
  location: { district: 'Jaipur', state: 'Rajasthan', country: 'IN', label: 'Plant' },
  company: { name: 'Test Pellets Pvt Ltd' },
  contact: { name: 'Buyer', phone: '+91 90000 00000' },
  ...extra,
});
const flow = async (id: string, steps: [string, object?][]) => {
  for (const [step, payload] of steps) {
    const r = await broker.post(`/bulk-orders/${id}/${step}`, payload ?? {});
    expect(r.status, `${step}: ${JSON.stringify(r.body.error)}`).toBe(200);
  }
};

beforeAll(async () => {
  w = await world();
  env.FEATURE_LISTING_MARKETPLACE = 'false';
  // a second, unrelated buyer account (same password as the fixture users)
  const b1: any = await M.User.findOne({ email: 'b1@test.dev' }).select('+passwordHash');
  await M.User.create({
    name: 'Other buyer',
    email: 'b2@test.dev',
    role: 'consumer',
    passwordHash: b1.passwordHash,
  });
  [buyer, buyer2, broker, seller] = await Promise.all([
    login('b1@test.dev'),
    login('b2@test.dev'),
    login('admin@test.dev'),
    login('s1@test.dev'),
  ]);
  const hub2 = await M.ProcessingHub.create({ name: 'Second Hub', district: 'Kota', lat: 25.2, lng: 75.8 });
  lotA1 = await ensureItem({
    hub: w.hub._id,
    productType: 'RAW_BIOMASS',
    category: 'wheat_straw',
    grade: 'A',
  });
  lotA2 = await ensureItem({
    hub: hub2._id,
    productType: 'RAW_BIOMASS',
    category: 'wheat_straw',
    grade: 'A',
  });
  lotB = await ensureItem({
    hub: w.hub._id,
    productType: 'RAW_BIOMASS',
    category: 'wheat_straw',
    grade: 'B',
  });
  await receive(lotA1._id, 1500, 1500 * 450, 'RECEIVE_RAW');
  await receive(lotA2._id, 1000, 1000 * 500, 'RECEIVE_RAW');
  await receive(lotB._id, 3000, 3000 * 400, 'RECEIVE_RAW');
});
afterAll(() => {
  env.FEATURE_LISTING_MARKETPLACE = 'true';
});

describe('demand-driven bulk orders', () => {
  it('the listing marketplace is switched off: buyers cannot browse or check out products', async () => {
    for (const r of [
      await request(app).get('/api/v1/products'),
      await buyer.get('/products'),
      await buyer.post('/orders/quote', { items: [], fulfilment: 'DELIVERY' }),
      await buyer.post('/orders', {}),
    ]) {
      expect(r.status).toBe(404);
      expect(r.body.error.code).toBe('FEATURE_DISABLED');
    }
    expect((await buyer.get('/hubs')).status).toBe(403); // where stock sits is not for buyers
  });

  it('accepts an order for more than is in stock, and validates the request', async () => {
    const r = await buyer.post('/bulk-orders', body({ quantityKg: 10000 })); // stock is only 2,500 kg of grade A
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ flow: 'BULK_REQUEST', status: 'REQUESTED' });
    expect(r.body.data.pricing).toBeUndefined(); // no price before BioSnap quotes
    expect((await buyer.post('/bulk-orders', body({ quantityKg: 100 }))).status).toBe(400); // below the bulk minimum
    expect((await buyer.post('/bulk-orders', body({ grade: 'D' }))).status).toBe(400);
    expect((await buyer.post('/bulk-orders', body({ category: 'plastic' }))).status).toBe(400);
    expect((await seller.post('/bulk-orders', body())).status).toBe(403); // farmers cannot place bulk orders
    expect((await broker.post('/bulk-orders', body())).status).toBe(403);
  });

  let id: string;
  it('runs the full lifecycle: requested -> review -> quotation -> confirmed -> sourcing -> ready -> completed', async () => {
    id = (await buyer.post('/bulk-orders', body({ quantityKg: 4000 }))).body.data._id;
    // a broker sees it in the queue
    const queue = await broker.get('/bulk-orders?status=REQUESTED');
    expect(queue.body.data.some((o: any) => o._id === id)).toBe(true);
    // buyer cannot skip steps, and cannot act as broker
    expect((await buyer.post(`/bulk-orders/${id}/quote`, { pricePerTonnePaise: 500000 })).status).toBe(403);
    expect((await buyer.post(`/bulk-orders/${id}/respond`, { action: 'ACCEPT' })).status).toBe(409);
    expect((await broker.post(`/bulk-orders/${id}/quote`, { pricePerTonnePaise: 500000 })).status).toBe(409); // not under review yet

    await flow(id, [['review']]);
    // availability: 2,500 kg of grade A across two hubs -> shortfall of 1,500 kg; other grades are listed separately
    const av = (await broker.get(`/bulk-orders/${id}/availability`)).body.data;
    expect(av).toMatchObject({ requestedKg: 4000, freeKg: 2500, shortfallKg: 1500 });
    expect(av.lots).toHaveLength(2);
    expect(av.otherGrades).toEqual([{ grade: 'B', availableKg: 3000 }]);

    const quoted = await broker.post(`/bulk-orders/${id}/quote`, {
      pricePerTonnePaise: 600000,
      validDays: 7,
      note: 'Valid for 7 days',
    });
    expect(quoted.status).toBe(200);
    expect(quoted.body.data.status).toBe('QUOTED');
    expect(quoted.body.data.pricing.subtotalPaise).toBe(2_400_000); // 4 t x 6,000
    // the buyer reviews the quotation and confirms
    const mine = (await buyer.get(`/bulk-orders/${id}`)).body.data;
    expect(mine.quotation.pricePerTonnePaise).toBe(600000);
    expect((await buyer.post(`/bulk-orders/${id}/respond`, { action: 'ACCEPT' })).body.data.status).toBe(
      'CONFIRMED',
    );
    expect((await buyer.post(`/bulk-orders/${id}/respond`, { action: 'ACCEPT' })).status).toBe(409); // once only

    // cannot be ready before the full quantity is allocated
    expect((await broker.post(`/bulk-orders/${id}/ready`)).status).toBe(409);
    // allocate from several lots at once (auto: largest first)
    const alloc = await broker.post(`/bulk-orders/${id}/allocate`, { auto: true });
    expect(alloc.status).toBe(200);
    expect(alloc.body.data.allocations.map((a: any) => a.kg).sort()).toEqual([1000, 1500]);
    expect((await M.InventoryItem.findById(lotA1._id))!.reservedKg).toBe(1500);
    expect((await M.InventoryItem.findById(lotA2._id))!.reservedKg).toBe(1000);
    // still short by 1,500 kg: start sourcing
    expect((await broker.post(`/bulk-orders/${id}/ready`)).status).toBe(409);
    const src = await broker.post(`/bulk-orders/${id}/sourcing`, {
      plan: 'Procure 1.5 t from Banswara farmers',
      expectedBy: new Date(Date.now() + 5 * 86400_000).toISOString(),
    });
    expect(src.body.data).toMatchObject({ status: 'SOURCING', sourcing: { shortfallKg: 1500 } });
    // the supplier delivers the missing material into stock, then the broker tops the allocation up
    await receive(lotA1._id, 2000, 2000 * 460, 'RECEIVE_RAW');
    expect(
      (await broker.post(`/bulk-orders/${id}/allocate`, { auto: true })).body.data.allocations,
    ).toBeDefined();
    const ready = await broker.post(`/bulk-orders/${id}/ready`);
    expect(ready.body.data.status).toBe('READY');
    const done = await broker.post(`/bulk-orders/${id}/complete`);
    expect(done.body.data.status).toBe('COMPLETED');
    // stock dispatched, reservations cleared, cost of goods recorded from the allocated lots
    expect(await M.InventoryItem.findById(lotA2._id)).toMatchObject({ quantityKg: 0, reservedKg: 0 });
    expect(done.body.data.cogsPaise).toBeGreaterThan(0);
    expect(done.body.data.paymentStatus).toBe('PAID');
    expect((await broker.post(`/bulk-orders/${id}/complete`)).status).toBe(409);
    // finance recognises the revenue
    const fin = (await broker.get('/analytics/finance')).body.data;
    expect(fin.completedOrders).toBe(1);
    expect(fin.revenuePaise).toBeGreaterThan(2_400_000);
  });

  it('keeps farmer listings, suppliers, procurement cost and allocation private from buyers', async () => {
    const mine = (await buyer.get(`/bulk-orders/${id}`)).body.data;
    const text = JSON.stringify(mine);
    for (const secret of [
      'allocations',
      'sourcing',
      'inventoryItem',
      'costPaise',
      'cogsPaise',
      'logisticsCostPaise',
      'internalNote',
      'avgCost',
      'Second Hub',
      'Test Hub',
      'seller',
    ])
      expect(text, secret).not.toContain(secret);
    expect(mine.history.every((h: any) => Object.keys(h).sort().join() === 'at,status')).toBe(true);
    // the same holds in the list and on the generic order endpoints
    const list = JSON.stringify((await buyer.get('/bulk-orders')).body.data);
    const generic = JSON.stringify((await buyer.get('/orders')).body.data);
    const generic1 = JSON.stringify((await buyer.get(`/orders/${id}`)).body.data);
    for (const t of [list, generic, generic1]) {
      expect(t).not.toContain('allocations');
      expect(t).not.toContain('cogsPaise');
      expect(t).not.toContain('sourcing');
    }
    // the broker sees everything
    const full = (await broker.get(`/bulk-orders/${id}`)).body.data;
    expect(full.allocations.length).toBeGreaterThan(0);
    expect(full.cogsPaise).toBeGreaterThan(0);
    // other buyers and farmers cannot read the order at all
    expect((await buyer2.get(`/bulk-orders/${id}`)).status).toBe(403); // another buyer cannot read this order
    expect((await buyer2.get('/bulk-orders')).body.data).toEqual([]); // nor see it in a list
    expect((await buyer2.post(`/bulk-orders/${id}/cancel`)).status).toBe(403);
    expect((await seller.get(`/bulk-orders/${id}`)).status).toBe(403);
    expect((await seller.get(`/bulk-orders/${id}/availability`)).status).toBe(403);
    expect((await buyer.get(`/bulk-orders/${id}/availability`)).status).toBe(403);
    // generic broker-only endpoints refuse bulk orders (they would bypass the lifecycle)
    expect((await broker.post(`/orders/${id}/advance`, { to: 'COMPLETED' })).status).toBe(400);
    expect((await buyer.post(`/orders/${id}/cancel`)).status).toBe(400);
  });

  it('allocation is all-or-nothing and cannot oversell stock', async () => {
    const o = (await buyer.post('/bulk-orders', body({ grade: 'B', quantityKg: 2000 }))).body.data._id;
    await flow(o, [['review'], ['quote', { pricePerTonnePaise: 520000 }]]);
    await buyer.post(`/bulk-orders/${o}/respond`, { action: 'ACCEPT' });
    // wrong grade lot is refused; over-allocation is refused
    expect(
      (
        await broker.post(`/bulk-orders/${o}/allocate`, {
          allocations: [{ inventoryItemId: String(lotA1._id), kg: 100 }],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await broker.post(`/bulk-orders/${o}/allocate`, {
          allocations: [{ inventoryItemId: String(lotB._id), kg: 2500 }],
        })
      ).status,
    ).toBe(400);
    // two orders racing for the same lot: reservations are atomic compare-and-set
    const o2 = (await buyer.post('/bulk-orders', body({ grade: 'B', quantityKg: 2500 }))).body.data._id;
    await flow(o2, [['review'], ['quote', { pricePerTonnePaise: 520000 }]]);
    await buyer.post(`/bulk-orders/${o2}/respond`, { action: 'ACCEPT' });
    const [a, b] = await Promise.all([
      broker.post(`/bulk-orders/${o}/allocate`, {
        allocations: [{ inventoryItemId: String(lotB._id), kg: 2000 }],
      }),
      broker.post(`/bulk-orders/${o2}/allocate`, {
        allocations: [{ inventoryItemId: String(lotB._id), kg: 2500 }],
      }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const lot = await M.InventoryItem.findById(lotB._id);
    expect(lot!.reservedKg).toBeLessThanOrEqual(lot!.quantityKg);
    // cancelling releases the reservation exactly once
    const winner = a.status === 200 ? o : o2;
    const reserved = (await M.InventoryItem.findById(lotB._id))!.reservedKg;
    expect(
      (await broker.post(`/bulk-orders/${winner}/cancel`, { reason: 'Buyer plans changed' })).status,
    ).toBe(200);
    expect((await M.InventoryItem.findById(lotB._id))!.reservedKg).toBe(0);
    expect(reserved).toBeGreaterThan(0);
    expect((await broker.post(`/bulk-orders/${winner}/cancel`)).status).toBe(409);
    await broker.post(`/bulk-orders/${a.status === 200 ? o2 : o}/cancel`);
  });

  it('buyer can ask for a revised quotation, decline, or cancel; expired quotes cannot be accepted', async () => {
    const o = (await buyer.post('/bulk-orders', body({ grade: 'B', quantityKg: 1000 }))).body.data._id;
    await flow(o, [['review'], ['quote', { pricePerTonnePaise: 520000 }]]);
    const rev = await buyer.post(`/bulk-orders/${o}/respond`, {
      action: 'REVISE',
      note: 'Can you do 4,800 per tonne?',
    });
    expect(rev.body.data.status).toBe('UNDER_REVIEW');
    expect((await broker.get(`/bulk-orders/${o}`)).body.data.quotation.buyerNote).toMatch(/4,800/);
    await flow(o, [['quote', { pricePerTonnePaise: 500000 }]]);
    await M.B2BOrder.updateOne({ _id: o }, { 'quotation.validUntil': new Date(Date.now() - 1000) });
    expect((await buyer.get(`/bulk-orders/${o}`)).body.data.quotation.expired).toBe(true);
    const late = await buyer.post(`/bulk-orders/${o}/respond`, { action: 'ACCEPT' });
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('QUOTE_EXPIRED');
    expect((await buyer.post(`/bulk-orders/${o}/respond`, { action: 'DECLINE' })).body.data.status).toBe(
      'CANCELLED',
    );
    // buyer cancel is allowed early, not once sourcing/ready; broker rejection needs a reason
    const o2 = (await buyer.post('/bulk-orders', body({ quantityKg: 800 }))).body.data._id;
    expect((await buyer.post(`/bulk-orders/${o2}/cancel`)).body.data.status).toBe('CANCELLED');
    const o3 = (await buyer.post('/bulk-orders', body({ quantityKg: 800 }))).body.data._id;
    expect((await broker.post(`/bulk-orders/${o3}/reject`, {})).status).toBe(400);
    const rej = await broker.post(`/bulk-orders/${o3}/reject`, {
      reason: 'We do not supply this region yet',
    });
    expect(rej.body.data.status).toBe('REJECTED');
    expect((await buyer.get(`/bulk-orders/${o3}`)).body.data.decisionNote).toMatch(/region/);
  });

  it('broker dashboard shows the queue and the supply gaps', async () => {
    await buyer.post('/bulk-orders', body({ category: 'wheat_straw', grade: 'A', quantityKg: 9000 }));
    const gapOrder = (
      await buyer.post('/bulk-orders', body({ category: 'wheat_straw', grade: 'A', quantityKg: 9000 }))
    ).body.data._id;
    await flow(gapOrder, [['review']]);
    const d = (await broker.get('/analytics/dashboard')).body.data.bulkOrders;
    expect(d.requested).toBeGreaterThanOrEqual(1);
    expect(d.completed).toBe(1);
    const gaps = (await broker.get('/bulk-orders/supply-gaps')).body.data;
    expect(gaps[0]).toMatchObject({ category: 'wheat_straw', grade: 'A' });
    expect(gaps[0].shortfallKg).toBeGreaterThan(0);
    expect((await buyer.get('/bulk-orders/supply-gaps')).status).toBe(403);
  });

  it('notifies the buyer of progress and the brokers of new requests', async () => {
    const buyerNotes = await M.Notification.find({ user: w.buyer._id }).lean();
    expect(buyerNotes.map((n: any) => n.titleKey)).toEqual(
      expect.arrayContaining(['bulkNotify.quoted', 'bulkNotify.ready', 'bulkNotify.completed']),
    );
    expect(
      await M.Notification.countDocuments({ user: w.broker._id, titleKey: 'bulkNotify.newRequest' }),
    ).toBeGreaterThan(0);
  });
});
