# Known limitations

Honest list of what this MVP does **not** do or only does partially.

## Simulated or illustrative

* **Payments** are simulated (reference `SIM-…`). No gateway, no real bank/UPI data, no KYC.
* **Vehicles**: no GPS; positions on the map are district-level demo points. Driver/vehicle details are fictional.
* **Processed fuels and manufacturing are switched off** (`FEATURE_PROCESSED_FUEL_SALES`, `FEATURE_MANUFACTURING`; see [FEATURE_FLAGS](FEATURE_FLAGS.md)). The dormant processing code is a state machine with configurable yields (pellet 85 %, briquette 88 %), not machine integration. CBG is an enquiry-only pathway.
* **Prices, densities, grade multipliers, moisture rules, contamination %, tax, transport rates, impact factors** are illustrative seed values, editable but not sourced from markets or labs. Environmental figures are *modelled*, never "verified" and are not carbon credits.
* **Product specifications** (moisture, calorific value, ash) are demonstration data.
* **Invoices** are demonstration HTML documents, not tax invoices.

## AI

* The **demo provider does not analyse images**; uploaded photos get a hash-selected sample result (clearly warned). Sample "photos" are generated illustrations.
* Live providers (Gemini/Anthropic/OpenAI) are implemented as REST adapters with schema validation but were **not exercised against the real services** in this build (no keys). Model IDs/prompts may need tuning.
* No calibration of qualitative confidence, no benchmark of accuracy, no model training.
* Pile-dimension estimates from a reference object depend entirely on the provider; the demo only returns canned values.

## Localization & voice

* Hindi/Gujarati/Marathi core strings were written by the AI assistant that built this MVP and **have not had native-speaker review**. Ten languages have only an essentials subset (63 of 559 core strings); nine scheduled languages (Sanskrit, Konkani, Sindhi, Kashmiri, Dogri, Maithili, Bodo, Manipuri, Santali) and all seven Rajasthan dialects have no translation and fall back.
* Consumer and broker screens are English-only (their navigation titles are keys, but most strings are not translated).
* Voices depend on the device. Many regional languages have none; recorded guidance and cloud TTS are interfaces only.
* The translation-provider endpoint has no bundled provider.
* The unit system (lb / short ton) is in the registry but the formatter only renders kg/quintal/tonne.

## Engineering

* API runs TypeScript via `tsx` (no compiled production build). Not load-tested.
* Inventory/payment safety uses atomic conditional updates and unique indexes rather than multi-document transactions; a crash mid-operation can leave a ledger row or a derived field behind (no repair job).
* Rate-limit and price caches are in-memory (single instance).
* CSRF defence = custom header + Origin allow-list + SameSite cookie; no token rotation. JWT is not revocable before expiry (7 days) except by suspending the account (role/status are re-read per request).
* Uploaded images are stored in MongoDB (suits a demo; not object storage) and are not virus-scanned. Rate limits are per serverless instance, not global.
* Notifications are in-app only (polling every 30 s); no email/SMS/push.
* Seed uses fixed pseudo-random data and back-dated timestamps; do not treat it as realistic volume.
* Broker pages have no export, bulk actions or saved filters; tables are paginated but not virtualised.
* Accessibility: no formal audit or assistive-tech user testing (see ACCESSIBILITY).
* No admin UI to create broker accounts (seed only); registration is for sellers and buyers.
* Real-time updates are not implemented (no websockets); screens refresh on action or navigation.

## Security items deliberately left for production

Secrets management, HTTPS/HSTS termination, dependency scanning, audit-log tamper protection, per-account lockout, password reset and email verification, field-level encryption for any real PII, data retention and privacy policy (placeholders only).

* **No sign-in for now (`AUTH_DISABLED=true`).** Anyone who can reach the app can act as a farmer, buyer or broker/admin on the shared demo accounts. Role rules are still enforced server-side, but identity is not verified. Use only with fictional data; set `AUTH_DISABLED=false` to restore sign-in.
* **Bulk order allocation is per stock lot** (hub, material, grade), not per individual farmer listing. The broker sees which farmer deliveries a lot is made of, but a lot is consumed as a whole, not listing by listing. Quote validity is checked at confirmation; there is no automatic expiry job. Bulk-order notifications are English only.
* The **listing-based marketplace** (browse, cart, checkout) is switched off with `FEATURE_LISTING_MARKETPLACE`; see [FEATURE_FLAGS](FEATURE_FLAGS.md).
