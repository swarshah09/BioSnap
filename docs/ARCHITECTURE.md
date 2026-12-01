# Architecture

A simple npm-workspace monorepo. No microservices: one Express API, one React SPA, one MongoDB.

```mermaid
flowchart TB
  subgraph Browser["Browser (React + Vite + TS)"]
    UI[Role layouts + pages<br/>SCSS modules]
    RQ[TanStack Query]
    I18N[i18next lazy locales]
    VOICE[SpeechSynthesis + voice policy]
    CAM[MediaDevices camera]
    MAP[Leaflet / OSM]
  end
  subgraph API["Express API (TypeScript)"]
    MW[helmet · CORS · rate limit · CSRF · JWT cookie · role guard]
    RT[routes - thin]
    SV[services - all business logic]
    AI[AI vision abstraction<br/>demo · gemini · anthropic · openai]
    MD[Mongoose models]
  end
  DB[(MongoDB)]
  FS[(private image store)]
  EXT[(Live AI provider<br/>optional)]
  UI --> RQ --> MW --> RT --> SV --> MD --> DB
  SV --> AI -.-> EXT
  SV --> FS
  CAM --> UI
  UI --- I18N
  UI --- VOICE
  UI --- MAP
  SH[[packages/shared<br/>state machines · schemas · locale registry]] --- UI
  SH --- SV
```

## Layers and where things live

| Concern | Location |
|---|---|
| Routes (parse, authorise, call a service, wrap result) | `apps/api/src/routes/*` |
| Business logic | `apps/api/src/services/*` – `estimation`, `pricing`, `scanService`, `listingService`, `pickupService`, `paymentService`, `processingService`, `inventoryService`, `orderService`, `quotationService`, `finance`, `analyticsService`, `audit`/notify |
| AI providers | `apps/api/src/ai/*` – provider interface, demo samples |
| Models | `apps/api/src/models/*` (21 collections) |
| Validation | zod: `packages/shared/src/schemas.ts` + per-route schemas |
| State machines | `packages/shared/src/constants.ts` (used by API *and* UI) |
| Frontend features | `apps/web/src/features/{public,seller,consumer,broker}` |
| Shared UI | `apps/web/src/components`, layouts in `src/layouts` |
| Localization / voice | `apps/web/src/i18n`, `apps/web/src/voice` |

## Key decisions (and why)

1. **State machines in a shared package.** Listing, pickup, batch, payment, order and quotation transitions are tables. `move()` validates every change server-side; the UI reads the same tables to decide which buttons to show. Illegal transitions return `409 INVALID_TRANSITION`.
2. **Atomic inventory without replica-set transactions.** Each stock change is one `findOneAndUpdate` whose *filter* contains the safety condition (`quantity − reserved ≥ requested`). Two concurrent reservations can never both succeed (tested). Multi-line orders reserve all lines or roll back the ones already taken. Every change also writes an `InventoryTransaction` ledger row. *Trade-off:* a crash between the stock update and the ledger row could leave a missing ledger entry; production would use transactions on a replica set (see roadmap).
3. **Duplicate-payment prevention by index.** `Payment.listing` is unique, so even a race between two clicks is rejected by MongoDB (tested with concurrent requests). Payment is only possible from `WEIGHT_VERIFIED`.
4. **Money as integer paise, weights in kg.** Formatting happens only in `apps/web/src/lib/format.ts`.
5. **Price versioning and locking.** `MarketPrice` rows are superseded, never edited. A listing locks the rate at approval; an order snapshots price and landed cost. Later price edits cannot change confirmed transactions.
6. **AI behind an interface.** `VisionProvider.analyze()` returns untrusted JSON that must pass `AiAnalysisSchema`; otherwise the request fails visibly. A failing live provider is *never* silently replaced by demo data.
7. **Cookie auth + CSRF header.** JWT in an HTTP-only SameSite=Lax cookie, a required `x-biosnap-csrf` header and an Origin allow-list. The role is re-read from the database on every request, never trusted from the token.
8. **Run TypeScript with `tsx`.** Fewer moving parts for an MVP. The roadmap adds a compiled build.
9. **Seed through the services.** The demo data is produced by the same code paths as real usage, then back-dated, so dashboards are internally consistent.

## Workflows

### Seller

```mermaid
flowchart LR
  S1[Scan: camera / upload / demo sample] --> S2[AI result + honesty notes]
  S2 --> S3[Edit: material, pile size / bags / weight]
  S3 --> W1[Wizard 1 photo] --> W2[2 type] --> W3[3 quantity] --> W4[4 earnings] --> W5[5 location] --> W6[6 pickup date] --> W7[7 submit]
  W7 --> D[Confirmation + listing code]
  D --> T[Pickup timeline: 8 steps]
  T --> V[Verified weight + payout breakdown]
  V --> C[Farmer confirms weight]
  C --> M[Payment shown in Earnings]
```

### Broker (administrator)

```mermaid
flowchart TB
  Q[Procurement queue] -->|review| U[Under review]
  U -->|approve: rate locked| AP[Approved]
  U -->|reject + reason| RJ[Rejected]
  AP --> AS[Assign vehicle<br/>distance + transport cost]
  AS --> DP[Dispatch] --> CO[Mark collected]
  CO --> VW[Verify weight<br/>gross · tare · grade · moisture]
  VW --> PM[Record simulated payment]
  VW --> HB[Deliver to hub<br/>raw stock +, exactly once]
  HB --> BA[Processing batch<br/>raw stock −, stages, output +]
  BA --> INV[Finished inventory]
  INV --> OR[B2B orders: confirm · reserve · ready · dispatch/pickup · complete]
  OR --> FIN[Finance + analytics + impact]
```

### B2B procurement

```mermaid
flowchart LR
  B1[Browse marketplace] --> B2[Product detail]
  B2 -->|qty ≤ stock| B3[Cart] --> B4[Checkout: self-pickup / delivery]
  B2 -->|qty > stock| Q[Bulk quotation]
  B4 --> R[Recurring? → quotation, no order]
  B4 --> O1[PLACED]
  O1 --> O2[CONFIRMED → INVENTORY_RESERVED]
  O2 --> O3[READY]
  O3 --> O4[PICKUP_SCHEDULED or DISPATCHED]
  O4 --> O5[COMPLETED + invoice]
```

## Security summary

Helmet, restricted CORS, rate limits (auth, AI, global), zod validation everywhere, bcrypt password hashing (`bcryptjs`, cost 10), upload content sniffing + re-encode + EXIF strip (sharp), photos stored in MongoDB behind a private image route with ownership check, safe logging (cookie/password redaction), no AI keys in the browser, demo login only when `DEMO_MODE=true`, seed reset refuses production and non dev/demo/test databases. See [KNOWN_LIMITATIONS](KNOWN_LIMITATIONS.md) for what a production hardening pass still needs.


## Deployment

The same code runs as a long-lived Node server (`npm run dev` / `npm start -w apps/api`) or as a Vercel serverless function (`apps/api/src/vercel.ts`). See [DEPLOYMENT](DEPLOYMENT.md).
