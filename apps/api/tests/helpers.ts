import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app';
import { connectDb } from '../src/config/db';
import * as M from '../src/models';
import { clearConfigCache } from '../src/services/platformConfig';
import { clearPriceCache, setMarketPrice } from '../src/services/pricing';

export const app = createApp();

export async function resetDb() {
  if (mongoose.connection.readyState === 0) await connectDb();
  if (!/test/.test(mongoose.connection.name)) throw new Error('tests must run on a *_test database');
  await mongoose.connection.dropDatabase();
  await Promise.all(
    Object.values(M)
      .filter((m: any) => m?.init)
      .map((m: any) => m.init()),
  );
  clearConfigCache();
  clearPriceCache();
}

/** Minimal world: categories, a price, a capable hub, a vehicle and one user per role. */
export async function world() {
  await resetDb();
  await M.ImpactConfiguration.create({ key: 'default' });
  await M.BiomassCategory.insertMany([
    {
      slug: 'wheat_straw',
      name: 'Wheat straw',
      densityKgM3: { min: 58, max: 70 },
      kgPerBag: { min: 15, max: 25 },
    },
    {
      slug: 'rice_husk',
      name: 'Rice husk',
      densityKgM3: { min: 90, max: 120 },
      kgPerBag: { min: 25, max: 35 },
    },
  ]);
  await setMarketPrice({
    category: 'wheat_straw',
    state: 'Rajasthan',
    procurementPaisePerKg: 400,
    effectiveFrom: new Date(Date.now() - 86400_000),
  });
  const hub = await M.ProcessingHub.create({
    name: 'Test Hub',
    district: 'Banswara',
    lat: 23.5,
    lng: 74.4,
    capabilities: ['PELLET', 'BRIQUETTE'],
  });
  const vehicle = await M.Vehicle.create({
    regNo: 'RJ 00 TEST 1',
    capacityKg: 2000,
    driver: { name: 'Test Driver', phone: '+91 90000 00001' },
  });
  const passwordHash = await bcrypt.hash('Passw0rd!', 4);
  const mk = (role: string, email: string) =>
    M.User.create({ name: `${role} user`, email, role, passwordHash });
  const [seller, seller2, buyer, broker] = await Promise.all([
    mk('seller', 's1@test.dev'),
    mk('seller', 's2@test.dev'),
    mk('consumer', 'b1@test.dev'),
    mk('broker', 'admin@test.dev'),
  ]);
  await M.ConsumerProfile.create({ user: buyer._id, companyName: 'Test Co' });
  return { hub, vehicle, seller, seller2, buyer, broker };
}

export async function login(email: string) {
  const agent = request.agent(app);
  const r = await agent
    .post('/api/v1/auth/login')
    .set('x-biosnap-csrf', '1')
    .send({ email, password: 'Passw0rd!' });
  if (r.status !== 200) throw new Error(`login failed for ${email}: ${r.status}`);
  const wrap = (m: 'get' | 'post' | 'patch' | 'delete') => (url: string, body?: unknown) => {
    const req = (agent as any)[m](`/api/v1${url}`).set('x-biosnap-csrf', '1');
    return body === undefined ? req : req.send(body);
  };
  return { get: wrap('get'), post: wrap('post'), patch: wrap('patch'), del: wrap('delete') };
}
export type Client = Awaited<ReturnType<typeof login>>;
