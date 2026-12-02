# Product overview

**BioSnap Markets – Transforming Rural Waste into Green Energy.** An AI-assisted circular-economy marketplace for Rajasthan's biomass ecosystem (pitch deck, pages 1–2).

## The problem (deck p.1)

| Problem | What the app does about it |
|---|---|
| **Zero market access** – smallholders have no local network to sell heavy crop residue | Seller app: scan → price estimate → listing → BioSnap buys it |
| **Logistical barriers** – hauling bulky residue to distant plants is unviable | BioSnap aggregates by district, assigns vehicles, charges the cost to the supply chain, not the farmer |
| **Environmental toll** – no profitable alternative, so stubble is burned | A paid alternative; impact page shows *modelled* avoided burning, clearly labelled |
| **Unreliable industrial supply** (prompt) | Buyer marketplace with stock, MOQ, quotations and recurring supply requests |

## The 4-step workflow (deck p.2) → what exists

1. **Photo listing** – `/seller/scan`: camera / upload / demo sample; AI names the material and says what it cannot tell.
2. **Instant pricing** – price engine reads a configurable rate table → minimum–maximum earnings. *Estimate only.*
3. **On-demand pickup** – listing wizard requests a pickup; broker assigns a vehicle; the vehicle collects and **weighs on site**.
4. **Segregation and bulk resale** – verified waste enters a hub as a lot of its material and quality grade; manufacturers of biogas and biomass pellets place bulk orders by need and BioSnap fulfils them from stock or by sourcing more (pickup or delivery).

Revenue: *selling segregated agricultural waste in bulk to biogas and pellet manufacturers* → B2B orders. (The deck's processed-fuel line is switched off by feature flags; see [FEATURE_FLAGS](FEATURE_FLAGS.md).) Socio-economic impact → second income for farmers, impact dashboard.

## Three roles, one database

| Role | Purpose | Entry |
|---|---|---|
| **Seller** (farmer, supplier, household, FPO) | scan, list, track pickups, get paid | `/seller/*` – mobile-first, large buttons, voice help |
| **Consumer / B2B buyer** | place demand-driven bulk orders (material, grade, quantity), review quotations, confirm, track fulfilment, invoices | `/consumer/*` |
| **Broker = BioSnap admin** | approve, collect, weigh, pay, segregate, store, price, sell in bulk, analyse | `/broker/*` – desktop command centre |

## End-to-end supply chain

```mermaid
flowchart LR
  F[Farmer] --> S[AI waste scan]
  S --> E[Quantity + price estimate]
  E --> L[Listing]
  L --> A{BioSnap approval<br/>rate locked}
  A -- rejected --> X[Reason shown to farmer]
  A -- approved --> P[Pickup + vehicle]
  P --> W[On-site weighing<br/>gross - tare, grade, moisture]
  W --> PAY[Farmer payment<br/>simulated, once only]
  W --> H[Hub: segregate by<br/>material + grade]
  H --> FG[Aggregated lots<br/>in storage]
  FG --> O[Bulk order request<br/>quote, confirm, allocate or source]
  O --> D[Self-pickup or delivery]
  D --> I[Biogas / pellet manufacturer]
```

## Design principles

* **Honest AI.** The model identifies material; it never weighs. Quantity needs sizes, bags or a known weight, and is shown as a range with its maths.
* **The scale decides money.** Estimates are for planning; payment follows physically verified weight and quality at the rate locked on approval.
* **Transparency about simulation.** Payments, GPS, factory processing, prices, conversion yields and impact factors are simulated or illustrative and labelled so.
* **Built for low digital literacy.** Voice on every screen, 48 px targets, one task per screen, 30 languages in the picker with an honest status for each.

## MVP boundaries

Working: roles + auth, persistence, camera/upload, AI abstraction + demo provider, estimation, pricing, listings, pickups, B2B orders, processing, inventory, finance, language switching, speech, guided demo. Simulated: payments, vehicle movement, plant operations, market prices, yields, impact factors. Not built: payment gateway, live GPS, IoT scales, ML training, KYC, tax engine, carbon credits (see [KNOWN_LIMITATIONS](KNOWN_LIMITATIONS.md), [PRODUCTION_ROADMAP](PRODUCTION_ROADMAP.md)).
