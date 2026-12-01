# AI & quantity estimation engine

## What the AI actually does

The vision model is used for **one job: identifying what the material looks like** and describing what is visible. It returns a structured object (validated by `AiAnalysisSchema`):

| Field | Meaning |
|---|---|
| `category` | one of the 10 supported materials, or `unclear`, or `unsupported` – the model is told **not** to force a category |
| `alternatives` | up to 3 other possibilities with qualitative likelihood |
| `confidence` | `low / medium / high` – **qualitative**, because model self-reported probabilities are not calibrated |
| `condition`, `dryness`, `contamination`, `foreignMaterials` | visible impressions only. Dryness is an *impression*; **moisture is never estimated from a photo** |
| `referenceObjectDetected`, `pileDimensions` | only filled if a known-size object makes the estimate defensible, otherwise `null` |
| `suggestedInfo`, `recommendedApplications`, `warnings`, `needsRetake`, `retakeReason` | guidance and limitations |

It does **not** output weight, price or moisture percentage. If the photo is blurry or the material is unsupported, the result says so and the app asks to retake or lets the farmer pick the material – nothing is forced into a category.

```mermaid
flowchart LR
  IMG[Photos 1-4<br/>validated, re-encoded, EXIF stripped] --> MODE{Mode}
  MODE -- Demonstration --> DEMO[Deterministic demo provider<br/>sample id or content hash]
  MODE -- Live AI --> LIVE[Gemini / Claude / OpenAI<br/>via REST, key server-side]
  DEMO --> VAL[zod: AiAnalysisSchema]
  LIVE --> VAL
  VAL -- invalid --> ERR[Visible error - no silent fallback]
  VAL --> CAT{Supported material?}
  CAT -- unclear / unsupported --> RETAKE[Retake or choose material]
  CAT -- yes --> DIM{Pile size known?}
  DIM -- AI reference object --> EST[Quantity engine<br/>range + assumptions]
  DIM -- user gives size / bags / weight --> EST
  DIM -- nothing --> NEED[Need more info - no weight invented]
  EST --> PRICE[Pricing engine<br/>DB rate table]
  PRICE --> RES[Result page + spoken sentence]
```

### Providers

`AI_PROVIDER=demo|gemini|anthropic|openai`. Live providers are plain REST calls (no SDK), 40 s timeout, JSON-only prompt (`ai/providers.ts`). Only the configured provider's key is read, and only on the server. Choosing "Live AI" without a key returns `409 LIVE_AI_NOT_CONFIGURED`; a provider error returns `502` – **the app never swaps in fabricated demo results**.

**Demonstration provider.** Deterministic, offline. With a bundled sample it returns that sample's canned analysis. With an *uploaded* photo it cannot look at pixels, so it picks a sample by content hash and adds the warning *"Demonstration mode does not analyse your photograph; this is a sample result"*; the UI marks every such result "Demo estimate". The sample pictures are procedurally generated illustrations (`scripts/generate-assets.mjs`), labelled "not a real photograph".

## Quantity estimation (`services/estimation.ts`)

A photograph cannot give a mass. The engine turns *user-supplied or reference-derived* numbers into a **range**:

```
volume   = length × width × height × shape factor          (shape ≈ 0.5 for a heap, 1 for a box)
weight   = volume × [density_min , density_max]            (loose-pile kg/m³, per material)
weight   = bags × kg-per-bag [min,max]  or  bags × declared kg/bag
weight   = declared weight                                  (exact)
```

Ranges are rounded **outwards** (5 kg steps below 200 kg, otherwise 10 kg) so the UI never shows false precision. Missing information is an explicit state (`needsMoreInfo`), not a guess.

**Worked example (the pitch demo):** wheat straw, 4 m × 3 m × 1.3 m, shape 0.5 → 7.8 m³ × 58–70 kg/m³ = 452–546 kg → **450–550 kg** → × ₹4/kg = **₹1,800–₹2,200** (asserted in unit *and* browser tests).

### Configurable assumptions (broker → Settings, stored on `BiomassCategory`)

| Material | Density kg/m³ (loose) | Bag kg | | Material | Density kg/m³ | Bag kg |
|---|---|---|---|---|---|---|
| Wheat straw | 58–70 | 15–25 | | Groundnut shells | 100–140 | 20–30 |
| Rice straw | 45–65 | 12–20 | | Rice husk | 90–120 | 25–35 |
| Mustard stalks | 90–130 | 20–30 | | Sawdust | 150–220 | 28–40 |
| Cotton stalks | 110–150 | 20–30 | | Mixed biomass | 70–110 | 15–28 |
| Sugarcane bagasse | 80–120 | 15–25 | | Maize residue | 70–100 | 15–25 |

These are **illustrative starting assumptions, not measured values**. Compacted or baled material is denser than loose piles; the first thing real data should fix.

## Why the estimate differs from the weighed amount

Pile shape (the 0.5 factor), compaction, moisture, soil/stones, bag fill, and user measurement error all move the real weight. The model of density as a range absorbs some of this; the rest is why **payment uses the scale**.

## How physical verification improves future estimates

Every weighed listing stores both numbers. The broker screens already compute **estimate vs verified** per listing (`estimationDelta`) and the analytics page charts accuracy:

* *average accuracy* = mean of `100 − |verified − estimate midpoint| / verified × 100`
* *within range* = share of listings whose verified weight fell inside the estimated range

On the seeded demo data this reads ~91 % average accuracy and 70 % within range over 10 weighed listings (fictional data engineered to look realistic, **not** a claim about the real system). The documented path to better accuracy (see roadmap): per-material and per-district density calibration from this table, shape-factor learning from pile photos, reference-object detection, and finally a trained volume-estimation model once enough labelled (photo + weight) pairs exist.

### Data needed to improve accuracy

Weighed-listing pairs with: material, pile dimensions (or reference object), compaction (loose/stacked/baled), moisture measured at weighing, season/region, photo(s) from multiple angles. A few thousand clean pairs per material would support an honest calibration; far fewer only support tuning the density ranges.

## Known limits

Demo provider ≠ vision. Live providers are not benchmarked here. Contamination → price adjustment uses configurable percentages (not a model output). No calibration of the qualitative confidence. See [KNOWN_LIMITATIONS](KNOWN_LIMITATIONS.md).
