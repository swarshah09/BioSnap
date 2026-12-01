# Production roadmap

Interfaces already exist for the items marked ◦; the rest is net-new work.

## 0–3 months: pilot-ready
* Payments: payout provider (UPI/bank), reconciliation, KYC for farmers/buyers; keep the "simulated" switch for demos ◦ (`Payment` model, `RecordPaymentSchema`).
* Compiled API build + container images, CI (typecheck, unit, e2e), staging environment, secrets management, backups.
* MongoDB replica set + transactions for multi-document operations (hub delivery, batch completion, order completion); idempotency keys.
* Object storage (S3/R2/Vercel Blob) for images instead of MongoDB, malware scan, signed URLs.
* Global rate limiting (Vercel Firewall or Redis) instead of per-instance memory.
* Native-speaker review of hi/gu/mr; translate buyer and broker screens; first Rajasthan dialect pilots; recorded voice guidance for top flows ◦ (`RecordedGuidance`); cloud TTS fallback ◦ (`CloudTtsProvider`).
* Run the live AI providers against real photo sets; add a provider evaluation harness.

## 3–9 months: scale
* AI accuracy loop: calibrate density/shape factors from the estimate-vs-verified table; reference-object detection; photo-based volume model once labelled pairs exist.
* IoT/weighbridge integration and weighing-slip upload; moisture meter readings as structured data.
* Fleet: live GPS, route planning/clustering, partner transporters, cost model per route.
* Notifications: SMS/WhatsApp/IVR for low-literacy farmers; email for buyers.
* Compliance: GST-correct e-invoicing, TDS, data protection and retention policy.
* Quality: lab-test records per batch, certificates on products.

## 9–18 months: expand
* Multi-region pricing governance, approval workflows, role granularity (hub manager, driver app, finance).
* CBG pathway (digester partners, gas-grade specs, contracts).
* Carbon accounting: verified methodologies and third-party verification before any claim; keep modelled vs verified separation.
* Multi-country: tax engines, payment rails, languages, unit systems (registry already holds country metadata).
* Data products: supply forecasts per district/crop season for buyers.

## Technical debt to schedule
Websockets/real-time dashboards, virtualised tables and exports, formal accessibility audit, load testing, observability (traces/metrics), automated visual regression for the three layouts.
