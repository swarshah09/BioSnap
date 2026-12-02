// Smoke-tests a deployed BioSnap instance.   npm run verify:deploy -- https://your-app.vercel.app
// Checks: web app served, SPA fallback, API health, security headers, CSRF guard, and the active auth mode
// (no sign-in: role header acts as the demo user | sign-in: auth guard + demo login cookie flags).
const base = (process.argv[2] ?? process.env.DEPLOY_URL ?? '').replace(/\/+$/, '');
if (!/^https?:\/\//.test(base)) {
  console.error('Usage: npm run verify:deploy -- https://your-app.vercel.app');
  process.exit(2);
}
let failed = 0;
const check = async (name, fn) => {
  try {
    const detail = await fn();
    console.log(`  ok    ${name}${detail ? ` - ${detail}` : ''}`);
  } catch (e) {
    failed++;
    console.log(`  FAIL  ${name} - ${e.message}`);
  }
};
const must = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
const H = { 'x-biosnap-csrf': '1', 'content-type': 'application/json', origin: base };
console.log(`Verifying ${base}`);

await check('web app is served', async () => {
  const r = await fetch(base + '/');
  must(r.ok && (await r.text()).includes('<div id="root">'), `status ${r.status}`);
});
await check('deep link falls back to the SPA', async () => {
  const r = await fetch(base + '/seller/scan');
  must(r.ok && (r.headers.get('content-type') ?? '').includes('html'), `status ${r.status}`);
});
await check('security headers on the web app', async () => {
  const r = await fetch(base + '/');
  must(r.headers.get('content-security-policy'), 'missing content-security-policy');
  must(r.headers.get('x-content-type-options') === 'nosniff', 'missing nosniff');
});
await check('API health', async () => {
  const r = await fetch(base + '/api/v1/health');
  const j = await r.json();
  must(r.ok && j.ok, `status ${r.status} ${JSON.stringify(j).slice(0, 120)}`);
});
await check('API reaches the database (categories)', async () => {
  const r = await fetch(base + '/api/v1/biomass');
  const j = await r.json();
  must(r.ok && Array.isArray(j.data) && j.data.length > 0, 'no categories - was the database seeded? (npm run seed)');
  return `${j.data.length} categories`;
});
await check('state-changing request without CSRF header is refused', async () => {
  const r = await fetch(base + '/api/v1/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: '{}',
  });
  must(r.status === 403, `expected 403, got ${r.status}`);
});
const cfg = await (await fetch(base + '/api/v1/auth/config')).json().catch(() => ({}));
if (cfg?.data?.authDisabled) {
  console.log('  info  AUTH_DISABLED=true: no sign-in, every request acts as the demo user of the x-biosnap-role header');
  await check('each role works without credentials', async () => {
    for (const role of ['seller', 'consumer', 'broker']) {
      const r = await fetch(base + '/api/v1/users/me', { headers: { 'x-biosnap-role': role } });
      const j = await r.json();
      must(r.ok && j.data?.role === role, `${role}: status ${r.status} ${JSON.stringify(j.error ?? '')}`);
    }
  });
  await check('role permissions are still enforced (farmer cannot open broker analytics)', async () => {
    const r = await fetch(base + '/api/v1/analytics/dashboard', { headers: { 'x-biosnap-role': 'seller' } });
    must(r.status === 403, `expected 403, got ${r.status}`);
  });
  await check('sign-in endpoints are switched off', async () => {
    const r = await fetch(base + '/api/v1/auth/login', { method: 'POST', headers: H, body: '{}' });
    must(r.status === 404, `expected 404, got ${r.status}`);
  });
} else {
  await check('unauthenticated access is refused', async () => {
    const r = await fetch(base + '/api/v1/auth/me');
    must(r.status === 401, `expected 401, got ${r.status}`);
  });
  if (cfg?.data?.demoMode) {
    await check('demo login sets a Secure HTTP-only cookie and the session works', async () => {
      const r = await fetch(base + '/api/v1/auth/demo-login', { method: 'POST', headers: H, body: '{"role":"seller"}' });
      must(r.ok, `status ${r.status}`);
      const cookie = r.headers.get('set-cookie') ?? '';
      must(/HttpOnly/i.test(cookie) && /Secure/i.test(cookie) && /SameSite=Lax/i.test(cookie), `cookie flags: ${cookie}`);
      const me = await fetch(base + '/api/v1/auth/me', { headers: { cookie: cookie.split(';')[0] } });
      const j = await me.json();
      must(me.ok && j.data?.role === 'seller', `session check failed (${me.status})`);
    });
  } else console.log('  skip  demo login (DEMO_MODE is off)');
}
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
