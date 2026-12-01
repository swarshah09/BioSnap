# Pricing engine

The AI names the material; **money comes only from database rows**. Code: `services/pricing.ts`, `models/catalog.ts` (`MarketPrice`, `ImpactConfiguration`), `routes/catalog.ts`.

## Rate lookup

`findRate(category, state, district, country, at?)` – most specific *active* row wins: **district → state-wide**, newest `effectiveFrom ≤ now`. Results are cached for 30 s and the cache is cleared whenever a price is written. If no rate exists the API says so (`NO_PRICE`) instead of inventing one.

## Versioning (history is never rewritten)

`POST /prices` does not edit a row. It marks the current active row for the same scope `SUPERSEDED` and inserts a new `ACTIVE` row (or `SCHEDULED` if `effectiveFrom` is in the future; scheduled rows are promoted lazily). The broker table shows every version.

## Estimate (before approval)

```
effective rate     = rate × (1 + seasonal adjustment %)
gross              = [kg_min , kg_max] × effective rate
contamination adj  = gross × configured % for the AI contamination level (none 0 · low 2 · medium 6 · high 12 · unknown 3)
pickup deduction   = configured flat amount (default ₹0)
estimated net      = gross − contamination adj − pickup deduction
```

Shown as per kg / per quintal / per tonne, gross and net ranges, deductions and the *price last updated* date. Moisture is **not** used here – it is not measurable from a photo.

## Locking at approval

When the broker approves a listing, the then-current rate and seasonal adjustment are copied onto the listing (`lockedRatePaisePerKg`, `lockedSeasonalAdjustmentPct`). **Later price changes never touch it** (tested: price raised ₹4 → ₹9 after approval, payout still uses ₹4).

## Final payout (after weighing) – `computeFinalPayout`

```
net weight    = gross − tare
value         = net × locked rate × (1 + seasonal %)
after grade   = value × grade multiplier        (A 1.00 · B 0.95 · C 0.88)
moisture ded. = after grade × min(50 %, (measured moisture − threshold) × 1.5 %/pt)   – only if moisture was MEASURED and above the threshold
payout        = max(0, after grade − moisture ded. − other deductions)
```

All amounts are integer paise (rounded once per step). The breakdown is stored and shown to the farmer and the broker.

**Example:** 540 kg gross − 40 kg tare = 500 kg × ₹4.00 = ₹2,000, grade A, moisture 12 % (below 15 % threshold) → payout ₹2,000.

## B2B order pricing (`orderService.priceOrder`)

`subtotal` = Σ qty/1000 × product price per tonne · `transport` (delivery only) = max(₹1,500, tonnes × road-km × rate per tonne-km) with road-km ≈ 1.3 × straight-line district distance (illustrative, no routing API) · `handling` = ₹50/tonne · `tax` = demonstration rate on (subtotal + transport + handling). Totals are always recomputed on the server.

All rates above live in `ImpactConfiguration` / `BiomassCategory` / `MarketPrice` and are editable in the broker UI; every change is audit-logged. Seed prices are **illustrative, not market rates**.
