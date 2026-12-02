import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app, world } from './helpers';
import * as M from '../src/models';
import { env } from '../src/config/env';

// Temporary "no sign-in" mode (AUTH_DISABLED=true): every request acts as the demo user of the role named in the
// x-biosnap-role header, and the sign-in endpoints are switched off. Role rules are still enforced.
const call = (method: 'get' | 'post' | 'patch', url: string, role?: string) => {
  const r = (request(app) as any)[method](`/api/v1${url}`).set('x-biosnap-csrf', '1');
  return role ? r.set('x-biosnap-role', role) : r;
};

beforeAll(async () => {
  await world();
  await M.User.updateMany({}, { isDemo: true });
  env.AUTH_DISABLED = 'true';
});
afterAll(() => {
  env.AUTH_DISABLED = 'false';
});

describe('no sign-in mode', () => {
  it('serves authenticated endpoints without any cookie, acting as the requested role', async () => {
    for (const role of ['seller', 'consumer', 'broker']) {
      const r = await call('get', '/users/me', role);
      expect(r.status).toBe(200);
      expect(r.body.data.role).toBe(role);
    }
  });

  it('defaults to the farmer when no role is named, and rejects an unknown role', async () => {
    expect((await call('get', '/users/me')).body.data.role).toBe('seller');
    const bad = await call('get', '/users/me', 'root');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('BAD_ROLE');
  });

  it('still enforces role permissions on the server', async () => {
    expect((await call('get', '/analytics/dashboard', 'seller')).status).toBe(403);
    expect((await call('get', '/analytics/dashboard', 'broker')).status).toBe(200);
  });

  it('session probe returns null without a role and the demo user with one', async () => {
    expect((await call('get', '/auth/session')).body.data.user).toBeNull();
    expect((await call('get', '/auth/session', 'broker')).body.data.user.role).toBe('broker');
  });

  it('switches the sign-in endpoints off', async () => {
    for (const [url, body] of [
      ['/auth/login', { email: 's1@test.dev', password: 'Passw0rd!' }],
      ['/auth/register', { name: 'New', email: 'n@test.dev', password: 'Passw0rd!', role: 'seller' }],
      ['/auth/demo-login', { role: 'seller' }],
      ['/auth/logout', {}],
    ] as const) {
      const r = await call('post', url).send(body);
      expect(r.status, url).toBe(404);
      expect(r.body.error.code).toBe('AUTH_DISABLED');
    }
    expect((await call('get', '/auth/config')).body.data.authDisabled).toBe(true);
  });

  it('reports a clear error when the demo data has not been seeded', async () => {
    await M.User.updateMany({ role: 'broker' }, { isDemo: false });
    const r = await call('get', '/users/me', 'broker');
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('NOT_SEEDED');
  });
});
