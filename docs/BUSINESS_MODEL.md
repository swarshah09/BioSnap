# Business model

## How BioSnap makes money (from the deck)

BioSnap is the **intermediary**: it buys residue from farmers at a locked procurement rate, aggregates and transports it, converts it at partner hubs, and sells **processed eco-fuels (pellets, briquettes) to factories and gas networks that are mandated to replace coal**. Revenue is the spread between the farmer payout plus collection and processing costs, and the B2B sale price. CBG is a separate, longer-term line handled by enquiry.

| Revenue / margin lever | In the product |
|---|---|
| Procurement vs selling price | `MarketPrice` procurement and selling columns; product price per tonne |
| Logistics efficiency | aggregation by district; transport cost per pickup; grouping view |
| Processing yield & cost | conversion yields and ₹/kg processing cost (settings) |
| Quality grading | grade multiplier and measured moisture at weighing |
| Recurring supply | quotations of type RECURRING / REQUIREMENT |

## Financial definitions (implemented in `services/finance.ts`)

| Term | Definition |
|---|---|
| **Revenue** | completed B2B sales (product + transport + handling), **excluding** the pass-through demonstration tax |
| **Outstanding receivables** | confirmed-but-not-completed order value |
| **Farmer payments** | sum of recorded (simulated) payouts; *payable* = verified payouts − paid |
| **Procurement cost** | verified farmer payouts |
| **Direct operating cost** | procurement + logistics (pickup + delivery) + processing + other direct costs (a cash view) |
| **COGS (associated cost)** | landed cost of the stock actually **sold** (weighted average of raw cost + transport + processing, snapshotted on each order line) |
| **Gross contribution** | revenue − COGS − delivery cost |
| **Gross contribution margin** | gross contribution ÷ revenue × 100 (0 when revenue is 0) |
| **Inventory cost** | unsold stock held at weighted-average cost – *not* charged against margin |

> **Gross contribution is not net profit.** Salaries, overheads, platform costs, interest, tax and depreciation are excluded. The UI says so wherever it is shown.

## Illustrative unit economics (seeded demo data – fictional)

From the default seed: revenue **₹37,694** on 7 completed orders · COGS ₹22,939 · delivery cost ₹6,242 → gross contribution **₹8,513 (22.6 %)**; farmers have been paid ₹64,186 of ₹75,386 verified payouts; direct operating costs (cash view) ₹1,06,957 because 6.7 t of finished fuel and 4.5 t of raw stock are still in inventory (₹73,009 at cost). These figures show the *mechanics*; they are not forecasts.

## Why the numbers can be trusted by construction

* Every dashboard figure is an aggregation over stored records (`analyticsService`), never a hard-coded series.
* Costs flow from the same services that execute the work (pickup cost → landed cost → batch cost → order COGS).
* Existing transactions are immune to later price edits (locked rate; price and cost snapshots).

## What would change for production

Real payment rails and fees, GST, tax-correct invoicing, overheads, working-capital (receivables vs payables ageing), contracted offtake prices, and verified emissions accounting – see [PRODUCTION_ROADMAP](PRODUCTION_ROADMAP.md).
