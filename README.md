# BioSnap Markets

**Transforming Rural Waste into Green Energy.** An AI-assisted circular-economy marketplace connecting farmers, BioSnap (the broker/operator, which collects, segregates, aggregates and stores the waste) and biogas / biomass-pellet manufacturers who buy it in bulk. This repository is a working, demonstration-ready MVP built from the *BioSnap Markets* pitch deck: three role-based apps over one MongoDB database, a voice-guided farmer experience, an honest AI scanner, and a broker command centre.

> **Everything shown is fictional demonstration data.** Payments, vehicle movement, factory processing, prices, conversion yields and impact factors are **simulated** and labelled as such in the UI. See [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md).

## Quick start

Prerequisites: Node ≥ 18.18, a MongoDB on `127.0.0.1:27017` (or `docker compose up -d`).

```bash
npm install
npm run seed          # deterministic demo data (25 farmers, 8 buyers, 30 listings, 12 orders …)
npm run dev           # API http://localhost:4000 · web http://localhost:5173
```

Open <http://localhost:5173/> and choose **Open app** (or <http://localhost:5173/demo> for the guided walkthrough). **There is no sign-in for now** (`AUTH_DISABLED=true`): each app opens directly as its seeded demo user, and the *Switch app* button moves between farmer, buyer and admin. Role permissions are still enforced by the API. To bring sign-in back, set `AUTH_DISABLED=false`; the demo accounts then use password `Demo@1234`:
`farmer@demo.biosnap.test` · `buyer@demo.biosnap.test` · `admin@demo.biosnap.test`.

No AI key and no internet connection to an AI provider are required: the app runs in *demonstration analysis* mode. To use a real vision model, copy `.env.example`, set `AI_PROVIDER=gemini|anthropic|openai` plus its key, and use the **Live AI** toggle on the scan page. Failures are shown as errors – never silently replaced by fake results.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | API + web with reload |
| `npm run seed` / `npm run seed:reset` | seed / rebuild demo data (**reset refuses production and any DB whose name lacks dev, demo or test**) |
| `npm test` | shared + API (needs MongoDB, uses `biosnap_test`) + web unit tests |
| `npm run e2e` | Playwright on an isolated seeded DB (`biosnap_e2e_test`, ports 4100/5273); first run: `npx playwright install chromium` |
| `npm run typecheck` · `npm run lint` · `npm run build` | static checks and production build of the web app |
| `python3 scripts/gen-docs.py` | regenerate `docs/API_REFERENCE.md` and the translation coverage table |
| `node scripts/generate-assets.mjs` | regenerate the illustrative sample/product images |

## What is inside

```
apps/api         Express + Mongoose (routes → services → models), AI provider abstraction, seed
apps/web         React + Vite + TS, SCSS modules, i18n (30 languages), voice, role layouts
packages/shared  state machines, zod schemas, locale registry (single source of truth)
tests/e2e        Playwright: the 7-scene pitch story on desktop + a mobile run
docs             architecture, schema, API, AI & pricing engines, business model, localization,
                 accessibility, pitch guide, Q&A, limitations, roadmap, traceability
```

### The three experiences

* **Seller** `/seller/*` – mobile-first, large buttons, bottom navigation, persistent *Help me*, a speaker on every screen. Scan waste (camera / upload / demo sample) → honest result → 7-step listing wizard with drafts → 8-step pickup timeline → verified weight and payout breakdown → earnings.
* **Consumer / B2B** `/consumer/*` (+ public `/marketplace`) – **Place Bulk Order** (waste type, grade, quantity, date, location, pickup or delivery; allowed even when out of stock), quotation review and confirmation, order tracking through the full lifecycle, recurring quotations, standing requirements, demo invoices.
* **Broker** `/broker/*` – desktop command centre: procurement approval (rate locked), pickups and vehicles, on-site weight verification, simulated payouts, segregated hub inventory (per material and grade), the collection-to-resale pipeline, the bulk-order queue (stock check, quotation, allocation across lots, sourcing of shortages, fulfilment), market prices (versioned), finance (gross contribution, *not* profit), analytics, impact (recorded vs modelled), audit log.

### Business model and feature flags

BioSnap sells **segregated raw agricultural waste** in bulk to biogas and pellet manufacturers. Processed-fuel sales and manufacturing are built but switched off with `FEATURE_PROCESSED_FUEL_SALES` and `FEATURE_MANUFACTURING` and `FEATURE_LISTING_MARKETPLACE` (all default `false`). Buyers do not browse listings: they **place demand-driven bulk orders** (type, grade, quantity, date, place) and BioSnap quotes, allocates stock, sources any shortage and fulfils the order. See [docs/FEATURE_FLAGS.md](docs/FEATURE_FLAGS.md).

### Design decisions worth knowing

* The AI **identifies material; it never weighs.** Quantity is a range from pile size / bags / declared weight × a configurable density range, with the maths shown. **The scale decides payment.** → [docs/AI_ESTIMATION_ENGINE.md](docs/AI_ESTIMATION_ENGINE.md)
* Prices are **versioned and locked at approval**; orders snapshot price and landed cost. → [docs/PRICING_ENGINE.md](docs/PRICING_ENGINE.md)
* State machines are shared by API and UI; stock and payments are protected by atomic conditional updates and unique indexes (race-tested). → [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
* Voice never plays without consent and never reads a language with a mismatched voice. → [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md)
* 30 languages in the picker with honest status (translated / machine-translated / not yet available + fallback). → [docs/LOCALIZATION.md](docs/LOCALIZATION.md)

## Test status

Run on this repository (Node 18, local MongoDB 6, Chromium via Playwright):

| Suite | Result |
|---|---|
| `packages/shared` (Vitest) | 12 / 12 passing |
| `apps/api` unit + integration (Vitest + Supertest, real MongoDB) | 46 / 46 passing |
| `apps/web` unit (Vitest + jsdom) | 23 / 23 passing |
| Playwright e2e (desktop pitch flow ×6, mobile ×2) | 8 / 8 passing |
| `tsc --noEmit` (all workspaces), ESLint (`--max-warnings=0`), `vite build` | clean |

Not covered by automation: live camera capture (needs a device camera), real AI providers, real browser voices, formal accessibility audit.

## Documentation

[Product overview](docs/PRODUCT_OVERVIEW.md) · [Architecture](docs/ARCHITECTURE.md) · [Database schema](docs/DATABASE_SCHEMA.md) · [API reference](docs/API_REFERENCE.md) · [AI estimation engine](docs/AI_ESTIMATION_ENGINE.md) · [Pricing engine](docs/PRICING_ENGINE.md) · [Business model](docs/BUSINESS_MODEL.md) · [Localization](docs/LOCALIZATION.md) · [Accessibility](docs/ACCESSIBILITY.md) · [Pitch demo guide](docs/PITCH_DEMO_GUIDE.md) · [Pitch Q&A](docs/PITCH_QUESTIONS_AND_ANSWERS.md) · [Known limitations](docs/KNOWN_LIMITATIONS.md) · [Production roadmap](docs/PRODUCTION_ROADMAP.md) · [Deployment](docs/DEPLOYMENT.md) · [Business model and feature flags](docs/FEATURE_FLAGS.md) · [Requirements traceability](docs/REQUIREMENTS_TRACEABILITY.md)

## Deploying

One Vercel project serves the web app (static) and the API (serverless function) from the same domain, with MongoDB Atlas as the database.
See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for the step-by-step guide. In short: create an Atlas database, `MONGODB_URI=... npm run seed`, import the repo into Vercel, set `MONGODB_URI`, `JWT_SECRET` and `DEMO_MODE`, deploy, then `npm run verify:deploy -- https://your-app.vercel.app`.
