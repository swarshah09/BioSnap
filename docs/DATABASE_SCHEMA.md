# Database schema

MongoDB via Mongoose (`apps/api/src/models`). Money = integer **paise**; weight = **kg**; every document has `createdAt`/`updatedAt`.

```mermaid
erDiagram
  User ||--o| SellerProfile : has
  User ||--o| ConsumerProfile : has
  User ||--o{ Address : saves
  User ||--o{ WasteScan : creates
  WasteScan ||--o| WasteListing : "basis of"
  User ||--o{ WasteListing : sells
  WasteListing ||--o| PickupRequest : "collected by"
  PickupRequest }o--o| Vehicle : uses
  PickupRequest }o--o| ProcessingHub : "delivered to"
  WasteListing ||--o| Payment : "paid by (unique)"
  ProcessingHub ||--o{ InventoryItem : stocks
  InventoryItem ||--o{ InventoryTransaction : ledger
  ProcessingHub ||--o{ ProcessingBatch : runs
  ProcessingBatch }o--|| InventoryItem : "consumes raw"
  ProcessingBatch }o--o| InventoryItem : "produces"
  Product }o--o| InventoryItem : "sells from"
  User ||--o{ B2BOrder : places
  B2BOrder }o--o{ Product : contains
  User ||--o{ Quotation : requests
  BiomassCategory ||--o{ MarketPrice : "priced by"
  User ||--o{ Notification : receives
  User ||--o{ AuditLog : "acts in"
  ImpactConfiguration ||--|| User : "edited by broker"
```

| Collection | Purpose | Notable fields / rules |
|---|---|---|
| **User** | login identity | `role` (seller/consumer/broker), `status`, `language`, `isDemo`; unique `email`; password hash `select:false` |
| **SellerProfile / ConsumerProfile** | role data | verification state, district, preferred (simulated) payment, company |
| **Address** | saved places | embedded `addressSub` is used inside listings/pickups/orders |
| **BiomassCategory** | the 10 materials + estimation assumptions | `densityKgM3{min,max}`, `kgPerBag`, shape factor, moisture threshold – broker-editable |
| **MarketPrice** | versioned price per category × country × state × district | `status` ACTIVE / SUPERSEDED / SCHEDULED, `effectiveFrom`; never edited in place |
| **WasteScan** | AI scan + estimate + price snapshot | `provider`, `isDemo`, validated `analysis`, `estimate{method,kg,assumptions}` |
| **WasteListing** | the sale | state machine; `estimatedRate`, **`lockedRatePaisePerKg`** (set at approval), `verification{gross,tare,net,grade,moisture,finalPayout…}`, `hubDelivery` (once) |
| **PickupRequest** | collection | partial-unique index: one *active* pickup per listing; vehicle, collector, distance, transport cost |
| **Vehicle** | collection vehicles | `AVAILABLE/ASSIGNED/MAINTENANCE`; claimed atomically on assignment |
| **ProcessingHub** | hubs + collection centres | capabilities PELLET / BRIQUETTE, lat/lng |
| **ProcessingBatch** | conversion *(dormant: FEATURE_MANUFACTURING)* | stage machine, `rawCostPaise`, expected/actual output, loss, costs |
| **InventoryItem** | stock per hub × product type × category × quality grade (segregated lots) | unique compound index; `quantityKg`, `reservedKg`, weighted `avgCostPaisePerKg` |
| **InventoryTransaction** | ledger | RECEIVE_RAW, CONSUME, PRODUCE, RESERVE, RELEASE, DISPATCH, ADJUST |
| **Product** | marketplace item | type RAW_BIOMASS / PELLET / BRIQUETTE / CBG_ENQUIRY; CBG has no inventory link. Only RAW_BIOMASS is sold unless FEATURE_PROCESSED_FUEL_SALES is on |
| **B2BOrder** | order | `flow` MARKETPLACE (cart, flag off) or BULK_REQUEST (demand-driven); line snapshots (price, landed cost, grade), `pricing{…}`, invoice no. Bulk orders add `quotation` (visible to buyer), `decisionNote`, `pickupPoint`, and **internal** `allocations[{inventoryItem,hub,kg,cost}]`, `sourcing`, `internalNote` that are never sent to buyers |
| **Quotation** | bulk / recurring / CBG / standing requirement | REQUESTED → QUOTED → ACCEPTED/REJECTED/EXPIRED |
| **Payment** | simulated farmer payout | **unique `listing`**; `simulated:true` |
| **Notification** | in-app, i18n key + params | translated by the client |
| **AuditLog** | append-only broker actions | actor, action, entity, meta |
| **ImpactConfiguration** | singleton settings | conversion yields, processing/transport/tax rates, grade multipliers, contamination %, modelled impact factors |

## Indexes (selection)

`User.role`, `User.email` (unique), `WasteListing.status/seller/category/district/createdAt`, `PickupRequest.status/scheduledDate/district` + partial-unique `listing`, `B2BOrder.status/buyer/createdAt`, `MarketPrice(category,country,state,district,effectiveFrom)`, `InventoryItem(hub,productType,category)` unique, `Payment.listing` unique, `Notification(user,read,createdAt)`, `AuditLog.createdAt/action`.

## Consistency rules enforced in code

* No payment before `WEIGHT_VERIFIED`; one payment per listing (unique index + status check).
* Raw material enters hub stock once per listing (atomic claim on `hubDelivery.at`).
* A batch consumes raw stock at creation (atomic); cancelling restores it; completing twice is refused.
* Reservations cannot exceed free stock; releases cannot go below zero; double-confirm and double-release are refused.
* Cancelled/rejected listings cannot be collected or paid (state machine).
