# BioSnap Markets - development guide

AI-powered circular-economy marketplace (MVP): farmers -> BioSnap (broker) -> processing hubs -> industrial buyers.
Primary spec: the pitch deck PDF + the master prompt. Requirement-to-code map: `docs/REQUIREMENTS_TRACEABILITY.md`.

## Layout (npm workspaces)
- `apps/api` Express + Mongoose + TypeScript (run with `tsx`). `src/{routes,services,models,middleware,ai,seed}`
- `apps/web` React + Vite + TypeScript + SCSS modules. `src/{features,components,layouts,i18n,voice,lib}`
- `packages/shared` constants, zod schemas, **state machines**, locale registry (consumed as TS source)
- `tests/e2e` Playwright; `scripts` asset + locale tooling; `docs` documentation

## Commands
- `npm run dev` API :4000 + web :5173 (needs MongoDB at `mongodb://127.0.0.1:27017`, or `docker compose up -d`)
- `npm run seed` / `npm run seed:reset` deterministic demo data (reset refuses non-dev/demo/test DBs and production)
- `npm test` shared + API (needs MongoDB; uses db `biosnap_test`) + web unit tests
- `npm run e2e` Playwright against an isolated seeded DB (`biosnap_e2e_test`, API :4100, web :5273)
- `npm run typecheck`, `npm run lint`, `npm run build`
- `npm run build:vercel` builds `.vercel/output` (web + bundled API function); `npm run preview:vercel` serves it locally; `npm run verify:deploy -- <url>` smoke-tests a deployment. Guide: `docs/DEPLOYMENT.md`
- **Sign-in is temporarily OFF** (`AUTH_DISABLED=true`, the default): no login/logout UI; the web sends `x-biosnap-role` (from the URL: /seller, /consumer, /broker) and the API acts as that role's seeded demo user. Role checks (`requireRole`, `assertOwnerOrBroker`) still apply. To bring sign-in back set `AUTH_DISABLED=false`: the JWT-cookie code and endpoints are intact; restore `Login`/`Register` pages from git history (`git log -- apps/web/src/features/public/Login.tsx`), re-add sign-out in `layouts/Chrome.tsx` and drop `lib/role.ts`.
- Demo logins for sign-in mode (password `Demo@1234`): farmer@/buyer@/admin@`demo.biosnap.test`

## Rules that matter (do not break)
1. **Money = integer paise, weight = kg.** Format only at the edge (`apps/web/src/lib/format.ts`).
2. **Business logic lives in `apps/api/src/services`**, never in route handlers or React components. The web only displays server results (even earnings previews call `/prices/estimate`).
3. **Every status change goes through `move()` + the shared state machines** (`packages/shared/src/constants.ts`). Add new transitions there first.
4. **Stock changes only via `inventoryService`** (atomic conditional updates). Never `$inc` inventory elsewhere.
5. **Prices are versioned, never edited.** Listings lock the rate at approval; orders snapshot price and cost.
6. **AI never invents data.** Live-provider failures surface as errors; the demo provider is always labelled "demo estimate". A photo never yields a weight without user-supplied size/bags/weight.
7. **No hard-coded UI strings** - add keys to `apps/web/src/i18n/locales/en/*.json`; `translations.test.ts` fails on missing keys. Core workflow keys must also exist in hi/gu/mr (100% enforced).
8. **Voice**: nothing plays without consent; text is only spoken with a voice matching its language (see `voice/speech.ts`).
9. Simulated things (payments, GPS, factory processing, prices, impact factors) must stay visibly labelled.
10. Authorization is server-side (`requireRole`, `assertOwnerOrBroker`); never rely on hidden UI.

## Business model and feature flags
BioSnap collects, segregates (by material AND quality grade), aggregates and sells **raw** agricultural waste in bulk to biogas/pellet manufacturers. Processed fuel sales (`FEATURE_PROCESSED_FUEL_SALES`) and manufacturing (`FEATURE_MANUFACTURING`) are OFF by default behind flags: never delete that code, gate new processed-fuel work with `requireFeature()` (API) and `FeatureGate`/`useFeature()` (web). `FEATURE_LISTING_MARKETPLACE` (also OFF) gates the old browse/cart/checkout marketplace: buyers place demand-driven **bulk orders** (`routes/bulkOrders.ts`, `services/bulkOrderService.ts`, lifecycle `BULK_ORDER_MACHINE`). Buyers must only ever receive `presentForBuyer()` output (allow-list): never listings, suppliers, hubs, costs or allocations; add new buyer-visible fields there deliberately. Inventory is one row per hub x type x category x grade. Details: `docs/FEATURE_FLAGS.md`. API tests run with both flags ON (original flows); `features.test.ts` covers OFF.

## UI conventions (responsive, see `apps/web/src/styles`)
Fluid type and gutter come from `tokens.scss`. `DataTable` renders stacked label/value cards on phones (<=700px) and drops `hideOnMobile` columns on tablets (<=900px): always give columns a `header`. Stat-card grids use `<Grid dense>` (two across on phones). `PageHeader` puts the listen button beside the title. The admin console menu is an off-canvas drawer below 900px; the buyer menu is a scrollable chip row; the public header never wraps (the "Open app" button moves into the menu under 520px). Buttons wrap long labels, so never set `white-space: nowrap` on them. `tests/e2e/responsive.spec.ts` fails if any key page scrolls sideways at 360/820/1024px.

## Gotchas
- Vercel: no writable disk, so photos live in MongoDB (`StoredImage`). Never write files at runtime. The API is bundled with esbuild (`keepNames` is required: mongoose resolves `ObjectId` by class name); `sharp` stays external.
- `sed -i` needs `-i ''` on macOS; prefer Python or the Edit tool for scripted edits.
- Node 18: keep Vite 5 / Vitest 2 / Playwright 1.49.
- zsh does not word-split `$VAR`; use arrays or `bash -c` in scripts.
- The seed runs the real services then back-dates timestamps; do not insert raw documents that bypass services.
- E2E tests change the persisted language of the shared demo farmer; tests switch to English via the picker.
