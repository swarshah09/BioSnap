# Deploying to Vercel

BioSnap deploys as **one Vercel project**: the React app is served as static files and the Express API runs as a single
serverless function under `/api`. Because both live on the same domain, the login cookie is first-party, no CORS is
involved, and CSRF protection works without extra configuration.

```mermaid
flowchart LR
  B[Browser] -->|"/ , /seller/..., /assets/*"| S[Static files<br/>Vite build]
  B -->|"/api/v1/*"| F[Serverless function<br/>Express bundled with esbuild]
  F --> M[(MongoDB Atlas)]
  F -.->|optional| AI[Gemini / Claude / OpenAI]
```

## What `npm run build:vercel` produces

`scripts/build-vercel.mjs` writes a [Build Output API](https://vercel.com/docs/build-output-api/v3) directory, `.vercel/output`:

| Path | Content |
| --- | --- |
| `static/` | the Vite production build (`apps/web/dist`) |
| `functions/api.func/` | the API in one bundled file, plus `sharp` and its native binary (traced with `@vercel/nft`) |
| `config.json` | routes: `/api/*` to the function, static files, single-page-app fallback, security headers incl. CSP |

`vercel.json` only sets the install and build commands. Routing and headers live in the generated `config.json`.

## Step by step

1. **Create the database (MongoDB Atlas).** Free M0 is enough for the demo.
   - Database access: create a user with read/write on the database.
   - Network access: allow `0.0.0.0/0`. Vercel functions have no fixed IPs; the connection is protected by the user's password and TLS.
   - Name the database with `demo` in it, for example `biosnap_demo`, so the seed's safety check accepts it.
   - Choose the Atlas region closest to the function region (default `bom1`, Mumbai; override with `VERCEL_FUNCTION_REGION` at build time).
   - Connection string: `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/biosnap_demo?retryWrites=true&w=majority`
2. **Load the demo data (once, from your machine).**
   ```bash
   MONGODB_URI='mongodb+srv://...biosnap_demo...' npm run seed        # empty database
   MONGODB_URI='mongodb+srv://...biosnap_demo...' npm run seed:reset  # wipe and rebuild (name must contain dev/demo/test)
   ```
   Run this with `NODE_ENV` unset (not `production`); the reset refuses production by design.
3. **Import the project into Vercel** (Add New → Project → pick the repository). Leave the root directory at the repo root.
   `vercel.json` supplies the commands; the Framework Preset can stay "Other". Set **Node.js Version to 22.x** under Settings → General.
4. **Set environment variables** (Settings → Environment Variables):

   | Variable | Value | Notes |
   | --- | --- | --- |
   | `MONGODB_URI` | the Atlas connection string | required; the server refuses to start in production without it |
   | `JWT_SECRET` | output of `openssl rand -hex 32` | required, at least 32 characters |
   | `AUTH_DISABLED` | `true` (default) while sign-in is off | no login: each app opens as its seeded demo user. Set `false` to require JWT-cookie sign-in |
   | `FEATURE_PROCESSED_FUEL_SALES`, `FEATURE_MANUFACTURING`, `FEATURE_LISTING_MARKETPLACE` | leave unset (`false`) | processed fuels, manufacturing and the old browse/cart/checkout marketplace are switched off (buyers use Place Bulk Order); set `true` to bring one back ([FEATURE_FLAGS](FEATURE_FLAGS.md)) |
   | `DEMO_MODE` | `true` for the pitch | only affects the demo-login endpoint, which is used when `AUTH_DISABLED=false` |
   | `AI_PROVIDER` | `demo` (default), `gemini`, `anthropic` or `openai` | live providers also need their `*_API_KEY` |
   | `CLIENT_ORIGINS` | optional | only needed to allow *other* origins; the deployment's own domain is accepted automatically |
   | `COOKIE_SECURE` | optional | defaults to `true` in production |

5. **Deploy**, then verify:
   ```bash
   npm run verify:deploy -- https://YOUR-APP.vercel.app
   ```
   It checks the web app, deep-link fallback, security headers, API health, database access (seeded categories) and the CSRF
   guard. With `AUTH_DISABLED=true` it also checks that each role works without credentials, that role permissions still
   apply and that the sign-in endpoints are off; with sign-in on it checks the auth guard and the cookie flags (`HttpOnly; Secure; SameSite=Lax`).

> **Upgrading an existing database?** Stock now has a quality grade. Run `seed:reset` against a demo database to load the
> revised demo data (the API also fixes the inventory index itself on startup).

## Preview the production build locally

```bash
npm run build:vercel
MONGODB_URI=mongodb://127.0.0.1:27017/biosnap_demo JWT_SECRET=$(openssl rand -hex 32) PORT=3100 npm run preview:vercel
npm run verify:deploy -- http://127.0.0.1:3100
```

`preview:vercel` replays `config.json` (routes, headers) and runs the bundled function. It approximates Vercel but is not
identical; a Vercel preview deployment is the authoritative check.

## How the app was adapted for serverless

| Concern | Solution |
| --- | --- |
| No writable disk | Uploaded photos are re-encoded by `sharp` and stored in MongoDB (`StoredImage`); they are still served only through the authenticated `/ai/files/:name` route |
| 4.5 MB request-body limit | Upload limit is 4 MB (the browser already downsizes photos to 1600 px JPEG, typically under 1 MB) |
| Cold starts and connections | The Express app is built once per instance; the MongoDB connection is cached across invocations, retried if it fails, and kept to a small pool |
| Cookies and CSRF | Same-origin deployment; the CSRF origin check accepts the request's own host automatically |
| Unsafe defaults | In production the API refuses to start without `MONGODB_URI` and a 32+ character `JWT_SECRET` |
| Native module (`sharp`) | Kept external and copied into the function with its platform binary |
| Static security headers | CSP, HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy` and `Permissions-Policy` (camera and geolocation allowed for the app) on all non-API routes |

## Things to know

- **Rate limiting is per function instance** (in-memory). It slows abuse but is not a global limit; use Vercel Firewall or a Redis-backed store for a real launch.
- **Function limits:** 30 s max duration, 1 GB memory (set in `build-vercel.mjs`). Live AI calls normally finish well within that. Hobby plans may cap duration lower; reduce `maxDuration` if Vercel rejects it.
- **Simulated features stay simulated** (payments, GPS, processing, prices, impact). Deploying does not change that.
- **While `AUTH_DISABLED=true` (the default), anyone with the URL can act as a farmer, buyer or broker/admin.** That is acceptable for an investor demo with fictional data; set `AUTH_DISABLED=false` before using real data or sharing the link widely.
- Image storage in MongoDB suits a demo (photos are 50 to 400 KB). For real volume move them to object storage (see [PRODUCTION_ROADMAP](PRODUCTION_ROADMAP.md)).
- To reset the live demo data, re-run `npm run seed:reset` against the Atlas URI.
