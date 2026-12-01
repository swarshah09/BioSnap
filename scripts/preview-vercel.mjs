// Serves the production output of `npm run build:vercel` locally, applying .vercel/output/config.json
// (routes, headers, SPA fallback) and running the bundled API function. It is an approximation of the Vercel edge
// for smoke-testing the real build artefacts; it is not a substitute for a preview deployment.
//   MONGODB_URI=... JWT_SECRET=... node scripts/preview-vercel.mjs   (PORT defaults to 3000)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, '.vercel/output');
if (!fs.existsSync(out)) {
  console.error('Run `npm run build:vercel` first.');
  process.exit(1);
}
const config = JSON.parse(fs.readFileSync(path.join(out, 'config.json'), 'utf8'));
process.env.NODE_ENV ??= 'production';
const handler = createRequire(import.meta.url)(path.join(out, 'functions/api.func/index.js'));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};
const staticFile = (p) => {
  const f = path.join(out, 'static', decodeURIComponent(p));
  return f.startsWith(path.join(out, 'static')) && fs.existsSync(f) && fs.statSync(f).isFile() ? f : null;
};

http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    let pathname = url.pathname;
    let search = url.search;
    let filesystem = false;
    const headers = {};
    for (const r of config.routes) {
      if (r.handle === 'filesystem') {
        filesystem = true;
        const f = staticFile(pathname === '/' ? '/index.html' : pathname);
        if (f) return send(f);
        continue;
      }
      const m = new RegExp(r.src).exec(pathname.slice(0)) ;
      if (!m) continue;
      Object.assign(headers, r.headers);
      if (r.continue) continue;
      const dest = r.dest.replace(/\$(\d)/g, (_, i) => m[i] ?? '');
      if (dest.startsWith('/api')) {
        const d = new URL(dest, 'http://x');
        if (search) for (const [k, v] of new URLSearchParams(search)) d.searchParams.append(k, v);
        req.url = d.pathname + d.search;
        for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
        return handler(req, res);
      }
      pathname = dest;
      const f = staticFile(pathname);
      if (f) return send(f);
    }
    res.statusCode = 404;
    res.end('Not found');
    void filesystem;
    void search;
    function send(f) {
      for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
      res.setHeader('content-type', TYPES[path.extname(f)] ?? 'application/octet-stream');
      fs.createReadStream(f).pipe(res);
    }
  })
  .listen(Number(process.env.PORT ?? 3000), () =>
    console.log(`Production preview on http://localhost:${process.env.PORT ?? 3000}`),
  );
