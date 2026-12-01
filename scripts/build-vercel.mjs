// Builds BioSnap for Vercel using the Build Output API (https://vercel.com/docs/build-output-api/v3):
//   .vercel/output/static                 the Vite web build
//   .vercel/output/functions/api.func     the Express API bundled into one file (+ native deps such as sharp)
//   .vercel/output/config.json            routing: /api/* -> function, static files, SPA fallback, headers
// Run with `npm run build:vercel` (Vercel runs it through vercel.json).
import { build } from 'esbuild';
import { nodeFileTrace } from '@vercel/nft';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.vercel/output');
const fn = path.join(out, 'functions/api.func');
const log = (m) => console.log(`[build:vercel] ${m}`);

// Node runtime of the function. Must be a runtime Vercel supports (nodejs20.x | nodejs22.x | nodejs24.x).
const RUNTIME = process.env.VERCEL_NODE_RUNTIME ?? 'nodejs22.x';
// Keep the API close to the database. bom1 = Mumbai. Pick the Vercel region nearest your Atlas cluster.
const REGION = process.env.VERCEL_FUNCTION_REGION ?? 'bom1';

// 1. web app
log('building web app');
execFileSync('npm', ['run', 'build', '-w', 'apps/web'], { cwd: root, stdio: 'inherit' });

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(fn, { recursive: true });
fs.cpSync(path.join(root, 'apps/web/dist'), path.join(out, 'static'), { recursive: true });

// 2. API bundle (CommonJS, one file). Native / optional modules stay external and are copied by the tracer.
log('bundling API');
const bundle = path.join(fn, 'index.js');
await build({
  entryPoints: [path.join(root, 'apps/api/src/vercel.ts')],
  outfile: bundle,
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  sourcemap: false,
  minify: false,
  keepNames: true, // mongoose resolves schema types (ObjectId, ...) by constructor name
  legalComments: 'none',
  logLevel: 'warning',
  external: [
    'sharp',
    // optional MongoDB driver add-ons that are not installed
    'mongodb-client-encryption',
    'kerberos',
    '@mongodb-js/zstd',
    '@aws-sdk/credential-providers',
    'gcp-metadata',
    'snappy',
    'socks',
    'aws4',
  ],
  banner: {
    // Vercel does not guarantee NODE_ENV on every deployment type; the API must always run in production mode.
    js: "process.env.NODE_ENV = process.env.NODE_ENV || 'production';",
  },
  footer: { js: 'module.exports = module.exports.default || module.exports;' },
});

// 3. copy what the bundle still needs at runtime (sharp and its platform binaries)
log('tracing runtime dependencies');
const { fileList } = await nodeFileTrace([bundle], { base: root, processCwd: root });
let copied = 0;
const copyRel = (rel) => {
  const src = path.join(root, rel);
  if (!fs.existsSync(src) || !fs.statSync(src).isFile()) return;
  const dst = path.join(fn, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  copied++;
};
for (const rel of fileList) if (rel.startsWith('node_modules/')) copyRel(rel);
// sharp picks its prebuilt binary with a computed require(), which static tracing can miss: copy every
// installed @img/* package explicitly (npm only installs the ones matching the build machine's OS/CPU).
const img = path.join(root, 'node_modules/@img');
if (fs.existsSync(img)) {
  const walk = (d) =>
    fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(path.join(d, e.name)) : [path.relative(root, path.join(d, e.name))],
    );
  walk(img).forEach(copyRel);
}
log(`copied ${copied} runtime files`);

fs.writeFileSync(
  path.join(fn, '.vc-config.json'),
  JSON.stringify(
    {
      runtime: RUNTIME,
      handler: 'index.js',
      launcherType: 'Nodejs',
      shouldAddHelpers: false,
      maxDuration: 30,
      memory: 1024,
      regions: [REGION],
    },
    null,
    2,
  ),
);
fs.writeFileSync(path.join(fn, 'package.json'), JSON.stringify({ type: 'commonjs' }));

// 4. routing + headers for the static site (the API sets its own headers with helmet)
const security = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(self), geolocation=(self), microphone=(), payment=()',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'content-security-policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", // inline styles: framer-motion / Leaflet
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://tile.openstreetmap.org",
    "media-src 'self' blob:",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
};
fs.writeFileSync(
  path.join(out, 'config.json'),
  JSON.stringify(
    {
      version: 3,
      routes: [
        // API: everything under /api goes to the single Express function.
        { src: '^/api/(.*)$', dest: '/api?__path=$1' },
        { src: '^/(?!api/)(.*)$', headers: security, continue: true },
        { src: '^/assets/(.*)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
        { handle: 'filesystem' },
        // Single-page app: unknown paths serve index.html and React Router takes over.
        { src: '^/(?!api/)(.*)$', dest: '/index.html' },
      ],
    },
    null,
    2,
  ),
);
log(`done -> ${path.relative(root, out)}`);
