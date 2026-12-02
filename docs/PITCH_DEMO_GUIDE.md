# Pitch demo guide (≈ 6 minutes)

**Setup (before the room fills):** `npm run seed:reset && npm run dev`, open `http://localhost:5173/demo`. Use a phone-size window (or a phone on the same network over https) for scenes 1–3 and a desktop window for 4–7. No AI key or internet is needed; the map needs internet for tiles but works without them. The demo farmer opens in **Hindi**.

| # | Time | Scene | Do | Say |
|---|---|---|---|---|
| 0 | 0:00 | Landing | show `/` | "Turn agricultural waste into real income." 20 s, point at the 4-step flow and the honest-tech box |
| 1 | 0:30 | **Farmer onboarding** | `/demo` → *Experience as a Farmer* (Hindi). Press 🔊 on the home page. Open the globe → show languages and their honest status (Marwari → Hindi fallback) | "Most farmers will not read paragraphs. Every screen speaks." If your device has no Hindi voice, point out that the app says so instead of mis-reading |
| 2 | 1:15 | **AI scan** | *Scan* → *Try a demo sample* → Wheat straw → *Analyse*. Result: **Wheat straw · 450–550 kg · ₹1,800–₹2,200**. Press Listen. Expand "How we estimated this" | "The AI names the material; it cannot weigh. Quantity comes from pile size with the formula shown – a range, never fake precision. This one is labelled *demo estimate*." |
| 3 | 2:15 | **Listing** | *Sell this waste* → Next ×6 → *Submit* → confirmation with listing code | "Every step has a speaker and a plain explanation. Payment depends on weighing – the screen says so." |
| 4 | 3:00 | **Broker ops** | Switch via `/demo` → *Administrator* → *Procurement* → **Approve** (rate locked) → *Pickups* → Assign vehicle → Dispatch → Collected → **Verify weight** (gross 540, tare 40, grade A) → note estimate vs actual → **Record payment** (simulated) → **Deliver to hub** | "Approval locks the price. The scale decides the payout: 500 kg × ₹4 = ₹2,000. Payment can't happen before weighing and can't happen twice." |
| 5 | 4:15 | **Segregation and storage** | Broker *Dashboard* → *Operations pipeline* (collected → segregated → aggregated → free to sell → sold), then *Inventory* | "Waste is sorted into lots by material **and** quality grade, so a manufacturer buys exactly the grade it needs." Mention that we sell raw waste; processing is not part of the current model |
| 6 | 4:50 | **Bulk order (buyer)** | *Consumer* → *Place Bulk Order* → Rice straw, Grade A, 1,000 kg, self-pickup → Submit. Open *Orders* to see the demo buyer's quoted order and **Confirm order** | "Buyers do not browse listings. They say what they need; they can order even when it is not in stock. BioSnap is the only intermediary." |
| 7 | 5:30 | **Quote, allocate, source (broker)** | *Administrator* → *Bulk orders* → open the 10-tonne Grade A wheat straw order (Sourcing): show **Stock check** (free stock 0, shortfall 8.45 t, farmer listings still to arrive) → allocate from lots → sourcing plan | "We check inventory, allocate from several lots, see the shortage and arrange more procurement. The buyer sees only the status and expected date, never suppliers, stock or cost." |
| 8 | 6:15 | **Business impact** | Broker *Dashboard* (bulk order queue, supply gaps) → *Finance* | "Revenue, direct costs, gross contribution – explicitly **not** net profit – and farmer earnings moved because of the orders we just made. Impact is split into recorded vs *modelled*." |

**Fallbacks:** if audio is unavailable, say so and continue (that *is* the designed behaviour). If the map tiles do not load, pins still render. To reset between runs: `npm run seed:reset` (refuses production and non dev/demo/test databases).

**Live AI (optional):** set `AI_PROVIDER` and the key, restart, and toggle *Live AI* on the scan page; failures are shown as errors, never silently replaced by demo data.

**Say what is simulated:** payments, vehicle positions, factory operations, prices, yields, impact factors – all labelled in the UI.
