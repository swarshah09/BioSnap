# Pitch Q&A preparation

Answers are written to be *true to this MVP*. Where something is a plan, it says so.

**1. Why will farmers use BioSnap?**
It turns a cost (residue they burn or abandon) into cash with almost no effort: take a photo, see a price range, BioSnap collects and pays after weighing. The interface is voice-guided, big-button and local-language so low literacy is not a barrier. Trust comes from transparency: the rate is locked at approval and the weighing breakdown is shown. *(Farmer adoption is unproven – needs field pilots.)*

**2. How is this different from a conventional marketplace?**
BioSnap is not a listing board; it is the **intermediary that performs the hard parts**: procurement, aggregation, pricing, transport, weighing, payment, segregation by material and quality, storage and bulk distribution. Farmers deal with one counterparty and never negotiate or arrange freight.

**3. How does BioSnap make money?**
The spread between the locked farmer rate plus collection and storage costs, and the bulk price at which segregated waste is sold to biogas and pellet manufacturers. BioSnap does not manufacture fuel in this model. The finance page shows revenue, COGS, delivery cost and **gross contribution** (not net profit). Demo numbers are fictional.

**4. How accurate is the AI scanner?**
The AI identifies *material*, not weight. Weight is a range from pile size/bags/known weight × a density range, and payment uses the scale, so estimate error never decides a payout. On the fictional seed data the estimate averages ~91 % accuracy with 70 % of weights inside the range – that illustrates the tracking, not real performance. No live-model benchmark is included.

**5. What happens when AI predictions are wrong?**
Low-confidence, blurry or unsupported photos trigger "retake or choose the material yourself"; the farmer can always edit the material and quantity; the broker sees estimate vs actual and can correct at weighing; the money follows the verified weight and quality grade. Live-provider failures are shown as errors, never replaced by fake results.

**5b. What if the model returns garbage?** Output must pass a strict schema; otherwise the request fails with a clear message.

**6. How will transportation remain profitable?**
By aggregation: pickups are grouped by district, vehicles are assigned against capacity, and a hub network shortens hauls. The app already records distance and transport cost per pickup and shows spend per district. Route optimisation, backhaul and partner fleets are roadmap items; real freight economics must be validated in a pilot.

**7. How will BioSnap aggregate fragmented supply?**
Many small listings → district-level pickups → hub stock segregated into lots by material and quality grade → bulk orders. The marketplace buys from farmers, FPOs, suppliers and households alike, and the data (district supply, categories) shows where to place collection centres.

**8. How are farmers paid?**
After on-site weighing the broker records the payout (UPI / bank transfer / cash). **In this MVP payments are simulated – no money moves and no bank details are collected.** Production needs a payout provider and KYC (roadmap). Duplicate payments are prevented, and payment before weighing is impossible.

**9. How are industrial buyers acquired?**
Targets: boilers, brick kilns, textile/paper/food plants and gas distributors facing coal-replacement mandates. The product supports a free-to-browse public marketplace, bulk quotations and recurring supply requests, which suit enterprise sales. Go-to-market is not implemented.

**10. How is product quality verified?**
At the farm: grade (A/B/C), measured moisture and deductions at weighing. At the hub: a quality-verification stage before stock becomes available. Specs shown on products (moisture, calorific value, ash) are **illustrative demonstration data**; real lab testing would be integrated later.

**11. How does multilingual support work?**
A locale registry (30 languages incl. Rajasthan dialects), lazy-loaded translation files, locale-aware formatting, RTL and per-script fonts. Hindi, Gujarati, Marathi and English are complete for the core flow (native review pending); ten more have a machine-translated essentials set; others fall back with a visible note. Voice uses the browser's voices and refuses to read a language with a mismatched voice.

**12. How will the platform scale beyond Rajasthan?**
Prices, hubs, languages and units are data, not code: add a state/country in the registry, price rows and hubs. The state machines, inventory and finance logic are region-agnostic. Scaling needs real logistics partners, compliance (tax, payments) per country and localized translations.

**13. Which features are live, simulated or planned?**

| Live (real logic, real DB) | Simulated (clearly labelled) | Planned |
|---|---|---|
| Roles/auth, listings, pickups, weighing, payout calculation, hub stock, batches, B2B orders, quotations, finance, analytics, language switching, speech, camera/upload | Payments, vehicle movement, factory operations, market prices, conversion yields, impact factors, demo AI provider, invoices | Payment gateway + KYC, live fleet tracking, native-reviewed translations, recorded voice, calibrated AI, lab quality data, CBG pathway, verified carbon accounting |

**Likely hard questions**
* *"Is the AI real?"* – Live providers (Gemini/Claude/OpenAI) are wired through a validated interface; the demo provider is a labelled stand-in so the demo works offline.
* *"Are these customers real?"* – No. All identities, companies, phones and prices are fictional.
* *"Can a farmer cheat the estimate?"* – It does not matter: the scale decides, and the audit log and estimate-vs-actual track discrepancies.
