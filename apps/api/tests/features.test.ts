import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, login, world, type Client } from './helpers';
import * as M from '../src/models';
import { env } from '../src/config/env';
import { ensureItem, receive } from '../src/services/inventoryService';

// Current business model: BioSnap sells segregated RAW agricultural waste. Processed fuel sales and manufacturing are
// switched off by feature flags; the code stays in place and the flags can be turned back on (api.test.ts runs with
// them on). These tests run with both flags OFF.
let w: Awaited<ReturnType<typeof world>>;
let buyer: Client, broker: Client;
let rawA: any, rawB: any, rawProduct: any, rawProductB: any, pelletProduct: any;

beforeAll(async () => {
  w = await world();
  env.FEATURE_PROCESSED_FUEL_SALES = 'false';
  env.FEATURE_MANUFACTURING = 'false';
  [buyer, broker] = await Promise.all([login('b1@test.dev'), login('admin@test.dev')]);

  // two raw lots of the same material and hub: segregated by quality grade
  rawA = await ensureItem({
    hub: w.hub._id,
    productType: 'RAW_BIOMASS',
    category: 'wheat_straw',
    grade: 'A',
  });
  rawB = await ensureItem({
    hub: w.hub._id,
    productType: 'RAW_BIOMASS',
    category: 'wheat_straw',
    grade: 'B',
  });
  await receive(rawA._id, 3000, 3000 * 500, 'RECEIVE_RAW');
  await receive(rawB._id, 1000, 1000 * 450, 'RECEIVE_RAW');
  const mk = (grade: string, item: any, price: number) =>
    M.Product.create({
      name: `Wheat straw - Grade ${grade} (segregated)`,
      productType: 'RAW_BIOMASS',
      category: 'wheat_straw',
      qualityGrade: grade,
      pricePerTonnePaise: price,
      minOrderKg: 500,
      hub: w.hub._id,
      inventoryItem: item._id,
      deliveryOptions: ['SELF_PICKUP', 'DELIVERY'],
    });
  rawProduct = await mk('A', rawA, 600_000);
  rawProductB = await mk('B', rawB, 540_000);
  const pellets = await ensureItem({ hub: w.hub._id, productType: 'PELLET', category: 'wheat_straw' });
  await receive(pellets._id, 2000, 2000 * 900, 'PRODUCE');
  pelletProduct = await M.Product.create({
    name: 'Wheat straw pellets',
    productType: 'PELLET',
    category: 'wheat_straw',
    pricePerTonnePaise: 980_000,
    minOrderKg: 250,
    hub: w.hub._id,
    inventoryItem: pellets._id,
    deliveryOptions: ['SELF_PICKUP', 'DELIVERY'],
  });
});
afterAll(() => {
  env.FEATURE_PROCESSED_FUEL_SALES = 'true';
  env.FEATURE_MANUFACTURING = 'true';
});

const order = (productId: string, qty: number) => ({
  items: [{ productId, quantityKg: qty }],
  fulfilment: 'DELIVERY',
  company: { name: 'Test Pellet Co' },
  location: { district: 'Jaipur', state: 'Rajasthan', country: 'IN', label: 'Plant' },
  preferredDate: new Date(Date.now() + 3 * 86400_000).toISOString(),
  timeSlot: 'MORNING',
  contact: { name: 'Buyer', phone: '+91 90000 00000' },
});

describe('feature flags (processed fuels and manufacturing OFF)', () => {
  it('publishes the flags', async () => {
    const r = await request(app).get('/api/v1/features');
    expect(r.body.data).toEqual({
      processedFuelSales: false,
      manufacturing: false,
      listingMarketplace: true,
    });
  });

  it('stock is segregated by material AND quality grade', async () => {
    expect(String(rawA._id)).not.toBe(String(rawB._id));
    expect(rawA.grade).toBe('A');
    const again = await ensureItem({
      hub: w.hub._id,
      productType: 'RAW_BIOMASS',
      category: 'wheat_straw',
      grade: 'A',
    });
    expect(String(again._id)).toBe(String(rawA._id)); // same lot is reused, never duplicated
    const noGrade = await ensureItem({ hub: w.hub._id, productType: 'RAW_BIOMASS', category: 'wheat_straw' });
    expect(String(noGrade._id)).toBe(String(rawA._id)); // grade defaults to A
  });

  it('the marketplace lists only raw, segregated waste', async () => {
    const all = await request(app).get('/api/v1/products');
    expect(all.body.data.map((p: any) => p.productType)).toEqual(['RAW_BIOMASS', 'RAW_BIOMASS']);
    expect((await request(app).get('/api/v1/products?type=PELLET')).body.data).toEqual([]);
    expect((await request(app).get('/api/v1/products?grade=B')).body.data).toHaveLength(1);
    const detail = await request(app).get(`/api/v1/products/${pelletProduct._id}`);
    expect(detail.status).toBe(404); // direct access to a processed product is blocked too
    expect((await request(app).get(`/api/v1/products/${rawProduct._id}`)).status).toBe(200);
  });

  it('raw waste can still be bought in bulk, from a specific grade lot', async () => {
    expect((await buyer.post('/orders/quote', order(String(rawProduct._id), 1000))).status).toBe(200);
    const placed = await buyer.post('/orders', order(String(rawProduct._id), 1000));
    expect(placed.status).toBe(201);
    expect(placed.body.data.items[0]).toMatchObject({ productType: 'RAW_BIOMASS', quantityKg: 1000 });
    expect((await broker.post(`/orders/${placed.body.data._id}/advance`, { to: 'CONFIRMED' })).status).toBe(
      200,
    );
    expect((await M.InventoryItem.findById(rawA._id))!.reservedKg).toBe(1000);
    expect((await M.InventoryItem.findById(rawB._id))!.reservedKg).toBe(0); // other grade untouched
    // the grade-B lot only has 1,000 kg: more than that is refused with a quotation suggestion
    const over = await buyer.post('/orders', order(String(rawProductB._id), 1500));
    expect(over.status).toBe(409);
    expect(over.body.error.details.suggestQuotation).toBe(true);
  });

  it('processed fuels cannot be quoted or ordered', async () => {
    for (const path of ['/orders/quote', '/orders']) {
      const r = await buyer.post(path, order(String(pelletProduct._id), 500));
      expect(r.status, path).toBe(404);
      expect(r.body.error.code).toBe('FEATURE_DISABLED');
    }
  });

  it('quotations: raw waste yes, processed fuel and CBG enquiries no', async () => {
    const raw = await buyer.post('/quotations', {
      type: 'BULK',
      productId: String(rawProduct._id),
      quantityKg: 20000,
      frequency: 'MONTHLY',
    });
    expect(raw.status).toBe(201);
    expect(String(raw.body.data.product)).toBe(String(rawProduct._id));
    for (const body of [
      { type: 'CBG_ENQUIRY', quantityKg: 5000 },
      { type: 'BULK', productType: 'PELLET', quantityKg: 5000 },
      { type: 'BULK', productId: String(pelletProduct._id), quantityKg: 5000 },
    ]) {
      const r = await buyer.post('/quotations', body);
      expect(r.status, JSON.stringify(body)).toBe(404);
      expect(r.body.error.code).toBe('FEATURE_DISABLED');
    }
  });

  it('manufacturing endpoints are unreachable, brokers cannot list processed products', async () => {
    for (const r of [
      await broker.get('/processing/batches'),
      await broker.post('/processing/batches', {
        hubId: String(w.hub._id),
        category: 'wheat_straw',
        outputType: 'PELLET',
        inputKg: 500,
      }),
      await broker.post('/processing/batches/000000000000000000000000/advance', { to: 'SORTING' }),
    ]) {
      expect(r.status).toBe(404);
      expect(r.body.error.code).toBe('FEATURE_DISABLED');
    }
    const create = await broker.post('/products', {
      name: 'Sneaky pellets',
      productType: 'PELLET',
      category: 'wheat_straw',
      pricePerTonnePaise: 100,
    });
    expect(create.status).toBe(404);
    // stock is untouched and the raw stock list hides finished-fuel rows
    expect((await M.InventoryItem.findById(rawA._id))!.quantityKg).toBe(3000);
    const inv = await broker.get('/inventory');
    expect(inv.body.data.every((i: any) => i.productType === 'RAW_BIOMASS')).toBe(true);
    expect(inv.body.data.map((i: any) => i.grade).sort()).toEqual(['A', 'B']);
  });

  it('the broker dashboard reports the collection-to-resale pipeline', async () => {
    const d = (await broker.get('/analytics/dashboard')).body.data;
    expect(d.operations).toMatchObject({ storedKg: 4000, reservedKg: 1000, lots: 2 });
    expect(d.operations.byGrade.map((g: any) => g.grade)).toEqual(['A', 'B']);
  });

  it('turning the flags back on restores the processed-fuel flows', async () => {
    env.FEATURE_PROCESSED_FUEL_SALES = 'true';
    env.FEATURE_MANUFACTURING = 'true';
    try {
      expect((await request(app).get('/api/v1/products?type=PELLET')).body.data).toHaveLength(1);
      expect((await broker.get('/processing/batches')).status).toBe(200);
      expect((await buyer.post('/orders/quote', order(String(pelletProduct._id), 500))).status).toBe(200);
    } finally {
      env.FEATURE_PROCESSED_FUEL_SALES = 'false';
      env.FEATURE_MANUFACTURING = 'false';
    }
  });
});
