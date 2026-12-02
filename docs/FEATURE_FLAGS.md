# Business model and feature flags

## Current model

BioSnap **collects agricultural waste** from farmers, **segregates** it by material type and quality grade,
**aggregates** it into lots at storage hubs and **sells it in bulk** to biogas and biomass-pellet manufacturers.
BioSnap does **not** manufacture or sell processed fuels (pellets, briquettes, CBG) for now.

```mermaid
flowchart LR
  F[Farmers] --> C[Collection<br/>pickup + on-site weighing]
  C --> S[Segregation<br/>material + quality grade]
  S --> A[Aggregation + storage<br/>lots per hub, material, grade]
  A --> R[Bulk resale<br/>raw waste]
  R --> M[Biogas and pellet manufacturers]
  A -. switched off .-> P[Processing batches<br/>pellets / briquettes]
  P -. switched off .-> X[Processed fuel sales + CBG enquiries]
```

* **Segregation by material and quality** is real in the data: stock is one `InventoryItem` per
  *(hub, product type, material, quality grade)*. The grade comes from the on-site weight verification (A, B or C), so a
  delivery of Grade B wheat straw never mixes with Grade A wheat straw at the same hub.
* The marketplace shows one product per lot ("Wheat straw - Grade A (segregated)") with live availability, priced per
  tonne with a minimum bulk order.
* Bulk purchasing, quotations (bulk, recurring, standing requirements), inventory, and B2B pickup or delivery are unchanged.

## Feature flags

Three flags hold the dormant capabilities. Both default to **off**. Nothing was deleted: the code, routes, schemas and
screens remain and are reachable again when a flag is turned on.

| Flag (API environment variable) | Covers | When OFF |
|---|---|---|
| `FEATURE_PROCESSED_FUEL_SALES` | Pellets, briquettes and CBG in the marketplace, orders and quotations | `GET /products` returns raw waste only; `GET /products/:id` for a processed product is 404; creating a processed product, quoting or ordering one, and `CBG_ENQUIRY` quotations return 404 `FEATURE_DISABLED`; the type filter, CBG form option and coal-displacement impact figures are hidden |
| `FEATURE_MANUFACTURING` | Processing batches (raw to finished fuel), hub pellet/briquette capabilities, conversion yields and processing costs | every `/processing/batches*` endpoint returns 404 `FEATURE_DISABLED`; the *Processing batches* menu item and `/broker/processing-batches` route redirect to the dashboard; processing cost and finished-fuel stock disappear from the dashboard, finance, inventory, hubs, settings and impact screens |

| `FEATURE_LISTING_MARKETPLACE` | The old listing-based marketplace: browse products, cart and checkout, public `/marketplace`, the broker's cart-order screen and the product price table | `/products*`, `POST /orders/quote` and `POST /orders` return 404 `FEATURE_DISABLED`; `/consumer/marketplace`, `/cart`, `/checkout`, `/products/:id`, `/marketplace` and `/broker/orders` redirect to the bulk-order screens; the Marketplace link and cart icon disappear. Buyers use **Place Bulk Order** (see below) |

* The **API enforces** the flags (the real boundary). The web app reads them from `GET /api/v1/features` to hide
  navigation and block direct routes (`FeatureGate` in `apps/web/src/lib/features.tsx`).
* Flags are read at request time. On Vercel set them under Settings → Environment Variables and redeploy.
* Shared definitions: `packages/shared/src/features.ts`. API gate: `apps/api/src/config/features.ts` (`requireFeature`).
* Finished-fuel inventory rows are listed only when either flag is on. Existing processed orders or batches in a database
  stay readable.

### Re-enabling a feature

1. Set `FEATURE_MANUFACTURING=true` and/or `FEATURE_PROCESSED_FUEL_SALES=true` (both for the full original flow).
2. Redeploy or restart the API. No code change and no migration are needed.
3. Optional: `npm run seed:reset` with the flags set also seeds the legacy demo (batches, pellets, briquettes, CBG enquiry).
4. Translated labels for the processed-fuel screens still exist in the locale files.

The automated tests run the original flows with both flags on (`apps/api/vitest.config.ts`) and
`apps/api/tests/features.test.ts` verifies the off state, so re-enabling is covered by tests.

## Demand-driven bulk orders (the current buyer flow)

Industrial buyers do **not** browse farmer listings. They state a need and BioSnap, as the sole intermediary, sources,
aggregates, segregates and fulfils it.

```mermaid
flowchart TB
  B["Industrial buyer<br/>Requests 10 tonnes of Grade A wheat straw"] --> M["BioSnap Markets<br/>Order management, pricing, sourcing"]
  M --> I["Existing inventory<br/>Allocate available stock"]
  M --> S["Additional sourcing<br/>Procure from farmers"]
  I --> Q["Segregation and quality verification<br/>Aggregate the required quantity"]
  S --> Q
  Q --> F["Order fulfilment<br/>B2B pickup or delivery"]
```

**Lifecycle** (`BULK_ORDER_MACHINE` in `packages/shared/src/constants.ts`):
`Order Requested` → `Under Review` → `Quotation Provided` → `Confirmed` → `Sourcing` → `Ready for Pickup/Delivery` → `Completed`
(plus `Cancelled` and `Not accepted`). Sourcing is used only when there is a shortage; a fully stocked order goes straight from
Confirmed to Ready. A buyer can also ask for a revised quotation (back to Under Review) or decline.

| Step | Who | What |
|---|---|---|
| Request | Buyer | material, grade A/B/C, quantity (min 500 kg), preferred date, location, pickup or delivery. **Never blocked by stock** |
| Review | Broker | `GET /bulk-orders/:id/availability`: matching lots per hub, the farmer deliveries they are made of, other grades, incoming farmer listings, competing demand and the shortfall |
| Quotation | Broker | price per tonne; transport, handling and tax are computed server-side; validity and expected date |
| Confirm | Buyer | accept, ask for a revision, or decline (an expired quotation cannot be accepted) |
| Allocate | Broker | after confirmation, reserve stock from one or several lots (auto or manual); all-or-nothing and race-safe |
| Source | Broker | for any shortage: plan, expected date; the buyer is told it is being sourced |
| Ready, Complete | Broker | full quantity allocated, pickup point set; completion dispatches stock, records cost of goods and revenue |

**Privacy.** Buyers receive an allow-list view (`presentForBuyer`): no farmer listings, suppliers, hubs holding stock, procurement
cost, allocations or sourcing plan, on `/bulk-orders` and on the generic `/orders` endpoints. Buyers cannot call `/hubs`.
Only the pickup point of a ready self-pickup order and an expected date are disclosed. Covered by `apps/api/tests/bulkOrders.test.ts`.

Bulk orders are stored in the `B2BOrder` collection with `flow: 'BULK_REQUEST'`, so finance and analytics include them.

## Database change: quality grade on inventory

`InventoryItem` gained a `grade` field and its unique index is now `(hub, productType, category, grade)`. On startup the
API runs `InventoryItem.syncIndexes()`, which replaces the old index automatically. Existing stock rows default to
grade `A`. To get the new demo data, run `npm run seed:reset` (development / demo databases only).
