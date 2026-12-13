# 18 Dec walkthrough (cale-ice dress rehearsal), 13 Dec 2026

Walked on the local Supabase stack (all 2,104 migrations replayed, the rehearsal fixture seeded) with the app built in
production mode (`pnpm build` + `next start`), in Playwright at 375 px and 1280 px, light and dark. Production was
touched only by signed-out GETs (`/api/health`, `/cale-ice`: 200, "Indalecio & Claire").

**The day was simulated** by moving the local fixture event (and its schedule rows) to today; RSVP was walked with the
event 5 days out (like 18 Dec), because replies close on the day.

**Fix kinds:** **App** = a real break, fixed with a guard test. **Drift** = a rehearsal test or fixture that fell behind
the app, fixed in the test. **Open** = found and not fixed here (reason given).

## Pass / fail

| # | Step | Result | Screenshot | Notes |
|---|---|---|---|---|
| **A** | **The couple** | | | |
| A1 | Sign in, land on the event | PASS | `A01-couple-home-*` | Drift fixed: journey looked for heading "Sign in to Setnayan." (now "Sign in"). |
| A1b | Home "to pay" | PASS after Drift fix | `A01-couple-home-*` | With `NEXT_PUBLIC_BUDGET_TRUTH_ENABLED` off (rehearsal `flags.env`), every Home said "Your payments couldn't load" and showed ₱175,000 vs Suppliers ₱92,000. Production has had it on since 2 Sep, so `flags.env` now matches; Home, Suppliers and Budget then agree (₱92,000). |
| A1c | A guided tour covers Home | PASS after Drift fix | — | Fixture's hand-kept tour list was 22 keys behind; now read from `TOUR_KEYS`. |
| A2 | Guest list | PASS | `A02-guests-*` | |
| A3 | Seat plan | PASS with a defect | `A03`, `A34`–`A37` | Add a table works and auto-seats; **React #418 hydration error** on `/guests?gview=seats` (React recovers). Open: needs a dev build to read the mismatch. |
| A4 | Event Hub Maker | PASS (manual) | `A04-maker`, `A04b`, `A39` | Opens; Look › Background, Done (Apply) present. Journey chapter B drift **Open**: the Stages/Studio switch and Studio tiles are gone (redesign); the steps need rewriting against the new Maker. |
| A5 | Suppliers › My list | PASS | `A05-*`, `A07` | |
| A6 | Add a supplier yourself (4 steps) | PASS | `A08`–`A11` | |
| A7 | Open the record | PASS | `A15`–`A18` | Price + payment plan save (checked in DB). |
| A8 | Share the invite link | PASS | `A12` | Message, link and QR card go to the share sheet. |
| A9 | Record a payment | **FAIL → App fix** | `A32`, `A33`, `A30`, `A31` | Nothing on a self-added record could record a payment (the walk has no money step by design; the add sheet with "Already paid" is behind a kill switch). So a hand-added supplier was never "booked if paid", and the supplier never reached their day room. Fixed: **Record a payment** in the record's Payment plan fold opens the shipped Log a payment. Verified: ₱2,000 logged, then Approve booked the record (`contracted`). |
| A10 | Approve the supplier's claim | PASS after App fix | `A21`–`A23`, `A38` | Card said "Miscellaneous · … what a booked miscellaneous sees" for a Food Carts record. Fixed: names the picked tile ("Food Carts"). |
| A11 | Approve **before** any payment, then pay | **Open** | `A25`–`A29` | Approve without a payment leaves the record unbooked, and a payment logged after does not book it, so that supplier sees "No events yet" and no scanner. Needs a ruling: should a payment on an approved hand-added record book it? (Workaround for the 18th: record the reservation fee **before** approving.) |
| **B** | **The supplier** | | | |
| B1 | (i) New person opens the couple's link | PASS | `B01` | |
| B2 | Check your shop: number and service | **FAIL → App fix** | `B03` (before), `B23`, `B24` (after) | "Number · Add" although the couple typed a mobile; "Covers · Miscellaneous" for Food Carts. Fixed in the claim reader. Verified after rebuild: "+63 917 555 6666", "Food Carts", no false "Changed". |
| B3 | Create a free account and open the shop | PASS | `B05`, `B06` | Lands on Today: "Waiting for Maria & Juan to let you in". Not verified: locally the first "Open my shop" bounces once to the account slide (`check_inbox`). Production always requires the email link while the local stack signs straight in, so this mismatch is local only. |
| B4 | (ii) Existing shop account links instead | PASS | `B20`–`B22` | Signs in, links to its one shop, invite claimed, no duplicate shop. |
| B5 | Basic setup before the day page | PASS (by design) | `B08`, `B09` | "Finish your basic setup first" until address, number and year are filled. Filled locally in the DB to keep walking. |
| B6 | Reach the event's day page (paid → approved) | PASS | `B16`, `B17` | |
| B7 | Reach the guest scanner | PASS with an open defect | `B19`, `D04`, `D05`, `D09` | A scanner is per covered service. A claimed shop gets a coverage only if the supplier picks a specific kind on the door's optional "Which one?". Otherwise Shop › Scanner says "Add a service first" with **no action**, even with a service card live. **Open**: that empty line needs its one action, or the claim should file the coverage. Coverage added in the DB to continue. |
| **C** | **The guest** | | | |
| C1 | Open the invite link | PASS | `C01` | |
| C2 | RSVP yes | PASS | `C03`–`C05` | "You're on the list", ticket, link. DB: attending. |
| C3 | On the day: find their seat | PASS | `C06`, `C07` | Table 2, 2D/3D room. Second table + seat set in the DB after the UI's first add. |
| C4 | Venue page | **FAIL (Open)** | `C10` | The hub offers "Walk the room in 3D →" but `/venue` says "No 3D room for this event". `public_venue_scene` reads the seat rule *through* an `event_floor_plan` row, and a couple who only added tables has none. Fix needs a migration that rebuilds the scene with the room engine's defaults; not done five days out. Directions sheet works (`C08`). |
| C5 | Show QR | PASS | `C09` | |
| C6 | Papic photos | PASS (capture) / not verifiable (upload) | `C11`–`C14` | Consent, camera and shutter work, and the shot is kept on the phone. Upload 503 because the rehearsal has no file storage keys. |
| **D** | **The day** | | | |
| D1 | Supplier staff scan a guest QR (real camera) | PASS | `D10` | "#0001 · Claimed 1 of 20 · Andres". |
| D2 | Same guest again | PASS | `D11` | "Already claimed · #0001". |
| D3 | A code that is not a guest | PASS | `D12` | "Not a guest of this event · Nothing was recorded". |
| D4 | Find by name | PASS | `D13`, `D14` | "#0002 · Nestor R.". |
| D5 | Guest sees their stub | PASS | `D16` | "2 stubs" on the pass. |
| D6 | The couple sees the counts | **Open (missing)** | `D15`, `D17` | The couple's check-in desk counts work ("Arrived 0 / 20 attending"), but no couple screen reads `supplier_scan_claims`: the couple cannot see how many stubs a supplier claimed. No ruling found in the corpus. Needs a product decision and a drawing. |
| **E** | **Supplier invites a supplier** (added by the controller) | | | |
| E1 | Supplier A opens Shop › Partnerships › Invite: QR + link | PASS | `E01`, `E02` | `/i/rehearsal-shop-03`, Share · Copy link · Download. |
| E2 | A brand-new person opens `/i/<slug>` and creates a free shop | PASS | `E03`–`E08` | Accepted partnership, origin `invited`, `brought_new_shop` = true; A shows "1 joined through your link". The Invites badge counts it once that shop has a completed booking (by rule), so it reads 0 today (`E10`). |
| E3 | A sees the new partner's name | **FAIL → App fix** | `E09` (before), `E14` (after) | "Couldn't read this shop's name": a new shop is hidden until verified and RLS hides it from other shops. Fixed: the name only, read service-side, only for ids A's own partnership rows name. No policy changed. |
| E4 | An existing shop opens the link | PASS | `E11`, `E12` | Sign in → the "I already have a shop" press makes the handshake; `brought_new_shop` = false (not counted). **Open (copy)**: the /i page tells a signed-in existing shop "…shows on your Trusted partners, and you on theirs", but by the 21 Nov rule it is "Waiting for your first event together" until they serve an event, as Partnerships then says. The sentence is guard-held (A1-069), so it's left for the controller. |
| E5 | Unknown slug | PASS | `E13` | 404 ("This page doesn't exist on Setnayan"); a malformed slug 404s too. |
| — | The fixture's booked photographer | Fixture gap | `D07` | Seeded as `contracted` with no lock, agree, schedule or claim, so it meets no day-room arm ("No events yet"). |
| — | Dark mode | PASS (by design) | `*-dark` | Couple and guest screens go dark when dark is chosen; the supplier console is not on the dark-ready list (`lib/appearance.ts`). |
| — | Toolkit page | Defect (Open) | — | React #418 hydration error on `/vendor-dashboard/shop/store`. |
