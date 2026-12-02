# Requirements traceability

How to read: **Feature** → **Route(s)** (web) → **Backend module** → **Tests**. Test legend: `ENG` = `apps/api/tests/engines.test.ts`, `API` = `apps/api/tests/api.test.ts`, `SH` = `packages/shared/src/shared.test.ts`, `TR` = `i18n/translations.test.ts`, `LANG` = `i18n/language.test.ts`, `VOICE` = `voice/speech.test.ts`, `FMT` = `lib/format.test.ts`, `E2E-n` = `tests/e2e/pitch-flow.spec.ts` flow *n* (desktop), `MOB` = `tests/e2e/mobile.spec.ts`. "Manual" = no automated test.
Status: ✅ implemented · 🟡 simulated/partial (see limitations) · ⛔ out of MVP scope by design.

## A. Pitch deck (3 pages: p.1 problem, p.2 solution + business model, p.3 image sources)

| # | Deck proposition | Status | Feature · routes | Backend | Tests |
|---|---|---|---|---|---|
| D1 | Clean-tech **mobile marketplace** bridging smallholders and industrial energy buyers | ✅ | seller (`/seller/*`) + buyer (`/consumer/*`) apps | all modules | E2E-1…6, MOB |
| D2 | **Computer-vision AI** for instant material quality & quantity assessment via mobile camera | ✅/🟡 | `/seller/scan`, `/seller/scan/results`; camera + upload + demo | `ai/providers`, `scanService`, `estimation` | ENG (schema, demo, estimation), API (scan), E2E-1, MOB |
| D3 | Problem: **zero market access** | ✅ | listing wizard `/seller/listings/new` | `listingService` | API, E2E-1 |
| D4 | Problem: **logistical barriers** | ✅/🟡 | pickups `/seller/pickups*`, `/broker/pickups`, `/broker/logistics`, `/broker/vehicles` | `pickupService`, vehicles | API (assign/dispatch/collect), E2E-2 |
| D5 | Problem: **environmental toll / stubble burning** | ✅/🟡 | `/impact`, `/broker/impact` (modelled, labelled) | `analyticsService.impactSummary`, `ImpactConfiguration` | Manual |
| D6 | Step 1 **Photo listing** (live photo, crop type & quantity) | ✅ | scan → results | `scanService` | E2E-1, MOB |
| D7 | Step 2 **Instant pricing**, fair & transparent | ✅ | results price card, wizard step 4, `/broker/market-prices` | `pricing.ts` | ENG, API, E2E-1 |
| D8 | Step 3 **On-demand pickup**: vehicle routes to farm, **weighs on site, instant digital payment** | ✅/🟡 | pickup timeline; broker verify + pay | `pickupService.verifyWeight`, `paymentService` | API, E2E-2, E2E-3 |
| D9 | Step 4 **Value conversion** to biomass pellets and CBG at a local hub | ✅ pellets/briquettes · 🟡 CBG (enquiry) | `/broker/processing-*`, `/consumer/*` CBG enquiry | `processingService`, quotations | API, E2E-4 |
| D10 | **Revenue**: B2B industrial sales / coal replacement | ✅ | consumer marketplace/orders; broker finance | `orderService`, `finance.ts`, `analyticsService` | API, ENG, E2E-5, E2E-6 |
| D11 | **Socio-economic impact**: second income, green jobs, no burning | ✅/🟡 | `/impact`, `/seller/earnings`, `/broker/impact` | `impactSummary` | Manual |
| D12 | Deck image / GCV table (sawdust, rice husk, bagasse) | ✅ | product specs shown as **demo data** | seed products | Manual |

## B. Master prompt

| § | Requirement | Status | Where | Tests |
|---|---|---|---|---|
| 2 | Lifecycle Farmer → AI → price → listing → approval → pickup → weighing → payment → hub → pellets/CBG → buyer | ✅ | all roles | E2E-1…6 |
| 3 | MERN, TS, SCSS modules, Router, TanStack Query, Zustand, RHF+Zod, Recharts, Lucide, Framer Motion, i18next, Speech API, MediaDevices, Leaflet/OSM; Express, JWT cookies, bcrypt(js), Multer, zod, Helmet, CORS, rate limit, logging; Vitest/Supertest/Playwright; Docker Compose | ✅ | `package.json`s | all |
| 3 | AI provider independence (Gemini/Claude/OpenAI/demo) | ✅/🟡 live untested | `ai/providers.ts` | ENG |
| 4 | Three roles, separate routes/nav/dashboards; **server-side** authorization | ✅ | `RequireRole`, `requireRole`, `assertOwnerOrBroker` | API (role tests) |
| 5 | Route architecture (public 10, seller 12, consumer 12, broker 19) with nested layouts | ✅ | `apps/web/src/App.tsx` | E2E, MOB |
| 6.1 | Camera guidance + speakers, 3 input methods, rear camera, permission/insecure/unsupported handling | ✅ | `Scan.tsx`, `CameraCapture.tsx` | MOB (sample path); camera: Manual |
| 6.2 | Viewfinder, frame, capture, flash, preview, retake, extra angle, quality hints | ✅ | `CameraCapture`, `quality.ts` | Manual |
| 6.3 | Structured AI output; unclear/unsupported not forced | ✅ | `AiAnalysisSchema`, samples | ENG |
| 6.4 | Explainable quantity engine, range, formulas, density config, bags, known weight, "needs more info" | ✅ | `estimation.ts`, `EstimateForm` | ENG |
| 6.5 | Pricing engine, per kg/quintal/tonne, min/max, deductions, last-updated | ✅ | `pricing.ts` | ENG, API |
| 6.6 | Results page content, plain-language sentence, listen, retake, edit, sell, pickup, methodology, limits | ✅ | `ScanResults.tsx` | E2E-1, MOB, TR |
| 6.7 | Demo provider; no silent fallback; live/demo switch | ✅ | `providers.ts`, `scanService`, scan page toggle | ENG, API (409 not configured) |
| 7 | Seller dashboard, bottom nav, wizard (8 steps) + drafts, pickup timeline (8), reschedule/cancel, earnings/payments (UPI/bank/cash simulated) | ✅ | `features/seller/*` | API, E2E-1, MOB |
| 8 | Consumer marketplace: categories (raw/pellet/briquette/CBG), cards, filters, detail, spec labels, **self-pickup / delivery / recurring**, order fields, price calc, reservation, no overselling, quotations, tracking, invoices | ✅ | `features/consumer/*`, `orderService` | API (orders, oversell race, CBG), E2E-5 |
| 9 | Broker command centre: executive metrics from real records, seller mgmt, pricing mgmt (history preserved), logistics + map, weight verification + estimate-vs-actual, processing, finance, impact | ✅ | `features/broker/*`, `analyticsService` | API, ENG, E2E-2…6 |
| 9 | Finance definitions; zero-revenue safe; not "net profit" | ✅ | `finance.ts` | ENG, API |
| 10 | i18n: registry Country→State→Language, 22 scheduled + English, Rajasthan dialects, statuses, lazy files, persistence, detection, Intl formats, RTL, fonts, no hard-coded strings, translation-provider interface | ✅/🟡 coverage honest | `locales.ts`, `i18n/*`, `/about` coverage | SH, TR, LANG, FMT, MOB |
| 11 | Speaker buttons, explanations, controls, consent, dynamic voices, unsupported fallback, "Help me" | ✅/🟡 | `voice/*`, `Explain`, `SellerLayout` | VOICE, MOB |
| 11 | Accessibility (48 px, contrast, keyboard, labels, focus, not colour-only, reduced motion, dialogs) | ✅/🟡 no audit | components, `ACCESSIBILITY.md` | MOB (target size, overflow) |
| 12 | Brand identity, palette, typography, components, role-specific design | ✅ | `styles/tokens.scss`, `components/ui.tsx` | Manual |
| 13 | Landing page sections (hero text exact, 4 steps, stakeholders, tech, impact labelled, footer) | ✅ | `Landing.tsx` | Manual |
| 14 | 21 Mongoose models, paise/kg, indexes | ✅ | `models/*` | API (indexes via flows) |
| 15 | REST modules under `/api/v1/*` with layered structure and central errors | ✅ | `routes`, `services`, `middleware` | API |
| 16 | Explicit state machines; prevent unauthorized status updates, duplicate payments, negative inventory, duplicate reservations, overselling, collecting cancelled, pay-before-verify, cross-account access; audit trail | ✅ | `shared/constants.ts`, `transitions.ts`, `inventoryService` | SH, API (each guard) |
| 17 | Deterministic seed (25/8/3/6/10/30/15/10/12, prices history, payments, inventory), safe reset | ✅ | `seed/run.ts` | Manual (counts printed) |
| 18 | `/demo` with one-click roles + 7-scene walkthrough + guide | ✅ | `Demo.tsx`, `PITCH_DEMO_GUIDE.md` | E2E-1…6 |
| 19 | Security & privacy list | ✅/🟡 | `middleware/*`, `files.ts` | API (CSRF, roles, file type, cookie flags) |
| 20 | Performance & quality (strict TS, code-split, lazy locales, pagination, indexes, caches, debounce) | ✅ | build config, hooks | build + typecheck |
| 21 | Monorepo structure | ✅ | repo root | – |
| 22 | Automated tests list | ✅ | see test files | all |
| 23 | Documentation set (15 files + Mermaid) | ✅ | `docs/*`, `README.md` | – |
| 24 | Phased build with real test results | ✅ | this repository | – |
| 25 | MVP boundaries (simulate transparently; do not build gateway/GPS/IoT/ML/KYC/tax/credits) | ⛔ by design | `KNOWN_LIMITATIONS.md` | – |
| 26 | Acceptance criteria | ✅ except where marked 🟡 | see sections above | E2E |

### Required automated tests (§22) → where

| Required test | Test |
|---|---|
| Authentication | API "registers, logs in…", "wrong passwords", CSRF, 401 |
| Role-based authorization | API "enforces roles…", "cannot read another seller's listing", order privacy |
| AI response schema validation | ENG "AI response schema" |
| Quantity estimation | ENG "quantity estimation" |
| Price calculation | ENG "pricing engine" |
| Listing creation | API "creates a listing from a demo scan…" |
| Pickup status transitions | SH + API "rejects invalid transitions", reschedule/cancel rules |
| Weight verification, final payout | ENG payout, API "weight verification computes the payout" |
| Inventory reservations | API oversell race, reserve primitive concurrency |
| B2B order creation | API "prices orders on the server…" |
| Duplicate payment prevention | API "records exactly one simulated payment" |
| Processing inventory calculations | API "processing consumes raw stock once…" |
| Financial calculations | ENG "financial calculations", API finance after order |
| Language switching | LANG, MOB, E2E |
| Translation key coverage | TR |
| Unsupported voice fallback | VOICE |
| E2E 1–6 (farmer → broker → payment → batch → buyer → dashboard) | `pitch-flow.spec.ts` tests 1–6; mobile + desktop viewports via `mobile.spec.ts` + desktop project |


## C. Demand-driven procurement (revision)

| # | Requirement | Status | Feature · routes | Backend | Tests |
|---|---|---|---|---|---|
| R1 | Replace the marketplace with **Place Bulk Order** (type, grade, quantity, date, location, pickup/delivery) | ✅ | `/consumer/orders/new` | `POST /bulk-orders`, `bulkOrderService.requestBulkOrder` | API (bulkOrders), E2E |
| R2 | Orders accepted regardless of inventory | ✅ | same | no stock check at request | API, E2E |
| R3 | Orders go to the broker for review, quotation, fulfilment | ✅ | `/broker/bulk-orders*`, dashboard | `GET /bulk-orders`, notifications | API |
| R4 | Broker checks inventory, allocates from several lots, finds shortages, arranges sourcing | ✅ (lot-level) | broker order detail | `availability`, `allocate`, `startSourcing`, `supplyGaps` | API (race, all-or-nothing) |
| R5 | Buyer reviews quotation, confirms, tracks | ✅ | `/consumer/orders/:id` | `respond`, tracker | API, E2E |
| R6 | Lifecycle Requested → Under Review → Quotation → Confirmed → Sourcing → Ready → Completed | ✅ | stage tracker | `BULK_ORDER_MACHINE` | API |
| R7 | Listings, suppliers, procurement prices, allocation private from buyers | ✅ | n/a | `presentForBuyer` allow-list, `/hubs` staff-only | API (privacy), E2E |
| R8 | Old listing marketplace disabled by feature flag, code kept | ✅ | routes redirect | `FEATURE_LISTING_MARKETPLACE`, `requireFeature` | API, E2E |
