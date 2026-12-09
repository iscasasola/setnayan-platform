# Walk: running a whole event on the Event Hub, 8–9 Dec 2026 (report only)

**Why:** the owner's real events are on **12 Dec** and **18 Dec 2026** (324 guests). Owner: *"we want the event hub to work and function. All the features."*
**Live build walked:** `fff5aad` (`/api/health`, 8 Dec ~18:00–20:00 UTC). Production moved to `c79912c` at the end of the walk. Code read from `origin/main` `c79912c089`.
**Rule:** report only. No code was changed, nothing was merged, and no SQL was written.

## How it was walked

- **The test event, on its real day.** `test-w1-date-rule-off` (host testnayan3, private, 8 Dec 2026) was the only internal test event whose real date was today.
  - Its date is locked in the host screens, so it was **not** moved to 9 Dec.
  - The walk ran inside the real Day window instead: from 00:00 Manila on 8 Dec to 06:00 Manila on 9 Dec.
  - So the guest side below is the **real** on-the-day stage, not the `?phase=event` preview.
- **Host and coordinator:** the app's browser pane, signed in by the owner as testnayan3. No password was typed by the walker.
- **Guest:** a fresh, signed-out headless Chrome (Playwright), with a new profile for each guest. The guest's personal link was opened as a guest would open it (`/{slug}?invite={qr_token}`).
- **Widths and theme:**
  - Guest pages at 375 px and 1440 px. Host pages at 375 px.
  - The guest hub wears the couple's event theme, so OS dark changes nothing there. No dark shots are kept.
- **Supplier:** see "Supplier side, 9 Dec" (testnayan4, signed in by the owner on 9 Dec).
- **Speed:** time to DOMContentLoaded from a fresh `goto`. Three repeats were run for the warm numbers.
- **Screenshots:** in `shots/`, named `host-*` (pane) and `guest-*` (Playwright).
- **Real events:** `cale-ice` and `maria-and-jose` were not opened as a guest and were not written to. Only a read-only check was made of whether they have a floor-plan row (see L2).

### Test data (internal test accounts only)

| What | Value |
|---|---|
| Event | `test-w1-date-rule-off`, event_id `ea90d3df-71ee-43ce-9495-dbecc036001e`, host testnayan3 ("Indigo Moriales"), private, simple event, 8 Dec 2026 |
| Guests added for the walk | TEST Run Guest One (Coming), Two (no reply), Three (no reply) |
| Table added for the walk | Table 1, round, 10 seats |
| Supplier | testnayan4's "Liwanag Lights & Sound" (Ultra), contracted on this event as On-the-day coordinator |
| Other guests opened (read only) | Walk Ben (`test-w1-get-together`, `?phase=event`), Lea (`wanda-indigo`), Alex (`ana-ben-2`, seated + published) |

### What the walk wrote to production (said plainly)

Everything went through the app's own screens. No SQL was written.

1. **Opening personal links** writes `scan_events` and `guest_reentry_codes` rows, plus the hub's view beacons. This happened for Walk Ben, Lea, Alex, and TEST Run Guest One and Two.
2. **Host screens (testnayan3, on `test-w1-date-rule-off`):**
   - three guests added: "TEST Run Guest One / Two / Three"; One set to **Coming**;
   - **Table 1** added (round, 10 seats). The app gave all three guests held seats (by design, owner ruling 2026-06-22);
   - **one announcement** sent: "TEST walk: dinner moves up 15 minutes." (`coordinator_broadcasts`, 19:42:52 UTC);
   - **one check-in**: Guest Two marked arrived at 3:58 AM Manila (manual search). It was then undone and redone once while testing Undo, and left arrived;
   - **one chat message** to the supplier: "TEST walk: host to coordinator, are you at the venue?".
3. **Guest screens (Guest One):**
   - Papic consent agreed; share choice "Keep them private";
   - **one Papic photo** taken and sent (`papic_guest_captures`, plus three `papic_upload_intents`). It used the event's one pool credit.
4. **Not changed:** the event date. The host screens lock it, so there is nothing to set back.
5. **Left in place:** the test guests, the table, the check-in, the announcement, the chat message and the photo all stay on the test event. Nothing on a real event was touched.

## Counts

| | Count |
|---|---|
| Features (rows in the table below) | **31** |
| Works | **20** (4 of them with a minor fault) |
| Broken, walked | **5** (W1, L1, L2, B3, M6) |
| Broken, code-confirmed, live proof pending | **2** (B1, B2) |
| Not live yet | **2** (#8909) |
| Not verified | **1** (crew join, needs testnayan4) |
| Not wired (no way in) | **1** (`/papic/join/[token]`) |
| Distinct faults | **12** (3 blocks the guest · 1 wrong data · 2 looks broken · 1 slow · 5 minor) |
| Guest page loads timed | **68** walk loads + **44** speed repeats |

There were no console errors and no page errors on the guest pages walked.

**Changes after 9 Dec** (detail in "Supplier side, 9 Dec"):
- **B3 is fixed and live** (`f1ede8f`, S-14).
- **B1's fix is live:** the supplier Live route redirects after 06:00.
- **New faults:** **10** (B4, B5 blocks the guest · W2 wrong data · L3 looks broken · S2 slow · M7–M11 minor).
- **All faults found:** **28** distinct (W3 and M12–M16 added in the booking path).
- **Open after 9 Dec:** **26**, i.e. 28 minus B1 and B3, which are fixed live: 3 blocks the guest (B2, B4, B5) · 3 wrong data (W1–W3) · 3 looks broken (L1–L3) · 2 slow (S1, S2) · 15 minor. M3 is withdrawn and not counted. B2 is still code-confirmed only.

## Faults, most severe first

Severity scale: money · wrong data · blocks the guest · looks broken · minor. No **money** fault was found.

| ID | Severity | Page | Saw | Should be | Most likely file |
|---|---|---|---|---|---|
| **B3** | blocks the guest (walked) | Guest hub → "Save for offline" (airplane-mode ticket) | "Couldn't save for offline · try Update now", every time, for a guest with a pass, on the day. Nothing is kept, so in airplane mode the ticket and QR do not open. The service worker answers `unsealed` and wipes the event. | The hub, the ticket and the QR saved; "Saved for offline". | `app/_components/offline-ready/hub-saved-mark.tsx`: the seal `data-sn-copy-viewer` lives in a `'use client'` component that bails out to client rendering (`BAILOUT_TO_CLIENT_SIDE_RENDERING` in the server HTML), so the seal is **not in the HTML** the worker reads. `public/sw.js` `keepOfflinePage` then returns `'unsealed'`, and `saveOfflineCopies` → `forgetOfflineEvent`. #8901's e2e test mocks HTML that already carries the seal, so it can't catch this. Test against the real server HTML. |
| **B1** | blocks the guest (code; live proof pending testnayan4) | Supplier → On the day → Live → Scanner | The supplier's whole Live console redirects to `?live=not-yet` once the **PH calendar date** passes the booked date, i.e. at midnight. A reception that runs past 00:00 loses the scanner, the crew panel and announcements while guests are still there. The guest side stays open until 06:00. | Open for the same Day window the guest hub uses (`eventClock`, until 06:00 venue time). | `app/vendor-dashboard/on-the-day/live/[eventId]/page.tsx` (`phToday()` and `booking.bookedDate !== today` → `redirect(...live=not-yet)`). Being fixed with #8869. |
| **B2** | blocks the guest (code) | Supplier → Live → Scanner | The scanner takes the camera and NFC only. There is **no manual entry**. A stub with a torn or glared QR, a phone with no camera permission, or a guest with a dead phone can't be checked in from the supplier side. | A "Type the code" field, like the host check-in desk's name search. | `app/vendor-dashboard/on-the-day/live/[eventId]/_components/supplier-scan/supplier-scanner.tsx` (`SupplierClaimScanner`). #8869 does not add it. Owner deciding. |
| **W1** | wrong data (walked) | Host → Guests → Check-in desk | Guest Two (no reply) was checked in. The desk then read **"Arrived 1 / 1 attending"** with the bar full, while the one attending guest (One) had **not** arrived. Arrivals of any kind are counted against "attending" only. With 324 guests and walk-ins, the bar reaches "full" early and the count lies. | Arrivals among attending against attending (One: 0 / 1), and walk-ins or non-attending arrivals shown on their own line. | `app/dashboard/[eventId]/guests/checkin/_components/checkin-desk.tsx` (`{formatCount(checkedCount)} / {expected} attending`). In `checkin/page.tsx`, `expected = headcountForBasis(computeGuestStats(roster), 'attending')`, but `checkedCount` counts every check-in. Assigned. |
| **L1** | looks broken (walked) | Guest → The Day → Live → "What to wear" | The door goes to `?tab=home#site-dress-code`. **No such anchor is on the page**, so the press lands at the top of Details with nothing about clothes. The host had turned the dress code on with nothing filled in. | No door when the dress code is empty, or the door lands on the dress code. | `app/[slug]/_components/site-body.tsx` (the `wear:` `DayLinkDoor`, `href={`${hubTabHref('home')}#${DRESS_CODE_ANCHOR}`}`, gated on `dayDressRow` / `widgetShouldRender`). The anchor `id="site-dress-code"` is drawn only in the default branch of `dress-code-widget.tsx`. |
| **L2** | looks broken (walked) | Guest → "Walk the room in 3D" (`/[slug]/venue`) | **On the day**, for a seated guest: "The 3D room opens on the day". | The room, or no door. | `supabase/migrations/20271254054934_seats_show_on_the_day.sql`: `public_venue_scene` selects `guests_may_see_seats(...)` **`FROM event_floor_plan`**. With no floor-plan row the result is NULL, so `published: false`. `app/[slug]/venue/page.tsx` then draws the "opens on the day" line. The test event has tables but no floor-plan row. **Real events are likely fine:** a read-only check found a floor-plan row on `maria-and-jose` (10 tables) and `cale-ice` (25 tables). |
| **M1** | minor | Guest hub → announcement card | A **couple**-sent announcement is labelled "FROM THE COORDINATOR". | "From Indigo" / "From the hosts" when `sender_role` is couple. | `app/[slug]/_components/day-of-announcement.tsx` (`{live ? 'From the coordinator' : 'Announcement'}` and the `title=` line; `sender_role` is ignored). |
| **M2** | minor | Guest Me, replies closed | "Need to change? Message the couple / host" is plain text with no way to message anyone. | A real door, once #8909 lands, or no line. | `app/[slug]/_components/reply-window-note.tsx` |
| **M4** | minor | Guest Papic camera | After the shot, the camera stayed on "Sending 1 of 1" for **more than 8 s**, although the server had saved the photo at about 5 s. | "Sent" when the server says saved. | `lib/papic-upload/schedule.ts` (the `Sending ${n} of ${of}` line) and its queue in `app/papic/guest/_components/papic-guest-capture.tsx` |
| **M5** | minor | Host → announce | "Sending…" for about 5 s before it showed as sent. | Under the 0.7 s budget, or an optimistic send. | `app/dashboard/[eventId]/_components/day-of-mode/coordinator-broadcast-card.tsx` (or `schedule/_components/announce-button.tsx`) → `lib/coordinator-broadcasts-server.ts` |
| **M6** | minor | Guest → The Day → "Everyone who will be there" | The guest sees **their own name** under "Also coming". | Everyone except the viewer. | `app/[slug]/everyone/page.tsx` (the "Also coming" list is not filtered by the viewing guest) |
| **S1** | looks broken (slow) | Guest, all on-the-day pages | **46 of 68** walk loads were over 0.7 s. Median 940 ms. The first Live load was 4.7 s. Opening a personal link took 2.9–3.2 s. Warm, a day tab is still 1.0–1.3 s and Me 1.2–1.8 s. | Under 0.7 s. | `app/[slug]/redeem/route.ts`, `app/[slug]/_lib/loaders.ts` (`loadGuestContext`). #8914 is still open. |

**By design, not a fault (M3 withdrawn):** adding the first table seated all three guests, including the two who had not replied. The owner ruled on 2026-06-22 that pending and maybe guests get held seats with a "held" badge (specs `DECISION_LOG.md`, "Seating now holds a seat for PENDING guests"). The ID M3 is kept retired so the other IDs don't move.

**Not a fault, but not wired:** nothing in the app generates a `/papic/join/[token]` link. `papicSeatJoinUrl` and `papicSeatClaimUrl` in `lib/papic-seats.ts` have no callers, so a photographer can't be sent that door from any screen.

**Fixed since 8 Dec (re-checked on the day):**
- F1: no fake "Watch live" with no stream. `lib/site-body-plan.ts` `pickHomeSpotlight` now needs `streamOn`.
- F3: The Day → Details is not blank.

## Feature × role

Status: **works** · **broken** (fault ID) · **not live yet** · **not verified**.

### Host and coordinator (testnayan3, pane, 375 px)

| # | Feature | URL / action | Saw | Status | Shot |
|---|---|---|---|---|---|
| 1 | Set the event to "the day" | Event date already today | The guest hub showed the Day face on its own (`eventClock` automatic). The date can't be changed in the host screens (locked). "Pick what shows" changes only the guest face. | works (date change not possible) | – |
| 2 | Send an announcement | Host announce → "TEST walk: dinner moves up 15 minutes." | Sent after about 5 s of "Sending…" (M5) | works · M5 | `host-announcement-sent_375` |
| 3 | Announcement reaches the guest hub | Guest One's Live; `GET /[slug]/announcement` | The card at the top of Live, labelled "FROM THE COORDINATOR" (M1). The JSON carries the body. An anonymous visitor gets `{"body":null}`. | works · M1 | `guest-g1-10-live-again_375` |
| 4 | Read and reply to on-the-day requests | Host chat → supplier thread | Host to supplier message sent and shown in the thread | works (host side) | – |
| 5 | Guest → coordinator messages | – | #8909 in flight | not live yet | – |
| 6 | Guest check-in | `/dashboard/[eventId]/guests/checkin` → search "Two" → Mark arrived → Undo → Mark arrived | Search, Mark arrived and Undo all work. The count then said "1 / 1 attending" (W1). | broken · W1 | `host-checkin-1-of-1-attending_375` |
| 7 | Seat plan | Guests → seats → Add table | Table 1 drawn in 2D and List. Three guests got held seats, as designed (owner ruling 2026-06-22). | works | `host-seatplan-table1_375` |
| 8 | Find a guest's table (host) | Seat plan search "Two" | 1 of 1, Table 1 | works | `host-seatplan-search_375` |
| 9 | Guest photos reach the host | Host Memories | "1 photo" with Guest One's shot | works | `host-memories-guest-photo_375` |
| 10 | Add guests | Guests → add three | Added; One set to Coming | works | `host-add-guests_375` |

### Guest (signed out, Playwright, 375 + 1440 px, real Day stage)

| # | Feature | URL / action | Saw | Status | Shot |
|---|---|---|---|---|---|
| 11 | Personal link | `/test-w1-date-rule-off?invite=…` | Lands on the Day hub with the guest's name | works (slow, S1) | `guest-g1-01-open-link_375` |
| 12 | Live, "what's happening now" | `?tab=` Live | Announcement card, day doors, no fake stream card | works | `guest-g1-02-live_375`, `_1440` |
| 13 | Programme / Details | `?tab=home` | Details drawn, not blank (F3 fixed) | works | `guest-g1-03-details_375` |
| 14 | "What to wear" door | Live → What to wear | Lands on a missing anchor | broken · L1 | `guest-door-what-to-wear_375` |
| 15 | Ticket and QR | `?tab=me`, "Show my QR" → `?tab=me#site-pass` | Ticket with the QR | works | `guest-g1-05-me_375`, `_1440`, `guest-door-show-my-qr_375` |
| 16 | Find my table | "My seat" → `/find-seat` | Table 1, 2D/3D map, table-mates | works | `guest-g1-06-findseat_375`, `_1440` |
| 17 | 3D venue walk | `/venue` | "The 3D room opens on the day", on the day | broken · L2 | `guest-g1-07-venue_375`, `guest-door-walk-the-room-in-3d_375` |
| 18 | Papic consent → camera → shot | `/papic/guest?event=…` → Agree → shutter | Photo taken and sent (slowly, M4) | works · M4 | `guest-g1-08-papic-guest_375`, `guest-papic-c_375` |
| 19 | Papic gallery (own shots) | Memories | "YOUR SHOTS 1" | works | `guest-g1mem-02-memories_375` |
| 20 | Live Watch with no stream | Live | No "Watch live" anywhere | works (F1 fixed) | `guest-g1-02-live_375` |
| 21 | Message the coordinator | – | #8909 in flight. Me shows "Message the couple / host" as plain text (M2). | not live yet · M2 | – |
| 22 | Airplane-mode / offline ticket | Hub → Save for offline | "Couldn't save for offline · try Update now" | broken · B3 | – |
| 23 | Everyone who will be there | Live → Everyone | Lists the guest themself under "Also coming" | broken · M6 | `guest-door-everyone-who-will-be-there_375` |
| 24 | Second guest (no reply, checked in) | Guest Two's link | Live, Me, find-seat all open | works | `guest-g2-02-live_375` |
| 25 | Anonymous visitor, private event | `/test-w1-date-rule-off` | "This event's page is private" | works | `guest-anon-01-hub_375` |
| 26 | Seated guest, seats published (another event) | Alex on `ana-ben-2` → find-seat | Table shown | works | `guest-alex-02-findseat_375` |
| 27 | Day preview (`?phase=event`) | Walk Ben | Live and Details drawn | works | `guest-daypreview-02-live_375`, `-03-details_375` |

### Supplier (testnayan4)

| # | Feature | URL / action | Status |
|---|---|---|---|
| 28 | On the day → Live → Scanner | `/vendor-dashboard/on-the-day/live/[eventId]` | B1 code-confirmed; **live proof not verified** (needs testnayan4) |
| 29 | Scan a claim stub, manual entry | Scanner | B2 code-confirmed (no manual entry). Claim stubs themselves are **not live yet** (#8874). |
| 30 | `/join/crew/[token]` | Crew panel → QR | **not verified** (needs testnayan4) |
| 31 | `/papic/join/[token]` | – | **not wired**: nothing generates the link |

## Speed

Budget 0.7 s to DOMContentLoaded. Numbers are milliseconds.

**The real Day, Guest One, first load each (375 px):**

| Page | ms |
|---|---|
| Open the personal link (redeem → hub) | 3 195 |
| Live | **4 747** |
| Details | 1 232 |
| Memories | 1 282 |
| Me | 1 181 |
| Find my seat | 1 267 |
| Venue | 335 |
| Papic camera | 1 589 |
| Announcement JSON | 200 |
| Live, again | 1 310 |

At 1440 px the same pages took 0.2–2.0 s. Guest Two: open link 2 879, Live 1 166, Me 1 257, find-seat 1 038.

**Warm repeats (three each):**

| Who | Page | ms |
|---|---|---|
| Walk Ben (day preview) | Live | 1 139 / 1 034 / 1 255 |
| ″ | Details | 986 / 1 250 / 1 004 |
| ″ | Memories | 965 / 1 095 / 1 085 |
| ″ | Me | 1 011 / 1 316 / 1 040 |
| Alex (seated) | Hub | 394 / 195 / 421 |
| ″ | Me | 1 781 / 1 182 / 1 494 |
| ″ | Find my seat | 1 252 / 810 / 662 |
| ″ | Venue | 507 / 411 / 1 012 |
| ″ | Papic camera | 2 329 / 380 / 280 |
| Anonymous | `/wanda-indigo` | 889 / 129 / 154 |
| Anonymous | `/` | 700 / 233 / 281 |

Server time to first byte was about 40 ms on every page. The time goes in the guest's own reads (Me, day tabs), not the network. With 324 guests opening their links at the door, a 3 s open is what most of them will see.

## Supplier side, 9 Dec

Walked on 9 Dec, 09:25–10:45 Manila, on production `f1ede8f` and then `9814061` (with #8874 claim stubs, #8930 and #8886).
The 06:00 Day window of `test-w1-date-rule-off` had closed, so the controller ordered a new test event for today and one owner sign-in as testnayan4.

### How

1. **A new test event, as testnayan3, app screens only:** `test-supplier-day-9-dec` (event_id `103e3bf1-e3b5-4d43-b0b4-5f7465e7b316`), Birthday, 9 Dec 2026.
   - Guests "TEST Day Ana / Ben / Cara / Dan" (Coming) and "TEST Day Eli" (no reply).
   - "Seat everyone for me" seated all 5 at Sweetheart + Table 1.
   - A date request to Liwanag Lights & Sound for Reception Lights & Sound + On-the-day coordinator.
2. **The owner signed in as testnayan4** (Liwanag). I accepted the request, then found it can't become a booking today (L3). The controller chose to walk the supplier console on the booked 8 Dec event (`test-w1-date-rule-off`) instead. No host lock and no payment step were used.
3. **Offline (B3) re-proved** on `f1ede8f` with TEST Day Ana's link in a signed-out Chrome.

### Faults found on 9 Dec, most severe first

| ID | Severity | Page | Saw | Should be | Most likely file |
|---|---|---|---|---|---|
| **B4** | blocks the guest | Supplier → Shop → Toolkit → Scanner | "On its own · Open" and Your widgets › Scanner › **Open** both go back to `/vendor-dashboard/shop/store`. There is no per-service Off · Once · Ordered → Received list anywhere. Hub settings has no scanner either. `supplier_scan_settings` has **0 rows in production**, so no service of any shop has ever had a scanner, and no claim stub can be scanned (12 and 18 Dec included). | Open lands on the per-service scanner list that saves to `supplier_scan_settings`. | `app/vendor-dashboard/shop/_components/shop-makers.tsx` (`ToolBody` is the only reachable mount of `ServiceScannerPick`) ← `shop-maker-over.tsx` (`ShopMakerOver` passes `scanners={null}`; `SHOP_MAKER_KEYS = ['forms','offers','templates']` has no tools key). `shop-service-rows.tsx`, the other mount, is used only by `app/dev/supplier-lab`. |
| **B5** | blocks the guest (crew) | Supplier → On the day → Crew → Make the crew QR | Made at 10:35 on 9 Dec, the QR says "ends **Dec 9, 12:00 AM**" (`vendor_crew_codes.ends_at` = 2026-12-08T16:00Z). Crew phones lose the Hub at **midnight**, not 06:00: B1's twin. The QR can be made after it has already ended, with no warning. A signed-out phone on it still sees "Sign in to join the crew". | Ends with the Day window (06:00 venue time the next morning). An ended QR says so. | `supabase/migrations/20271297483236_crew_join_the_suppliers_event_hub_by_qr.sql` (trigger: `NEW.ends_at := ((v_last + 1)::timestamp AT TIME ZONE 'Asia/Manila')`); `app/vendor-dashboard/on-the-day/page.tsx` (`endsWords`) |
| **W2** | wrong data | Onboarding → host Today → guest link | The onboarding date pick (Specific dates, 1 day = today) was saved only as `date_candidates` (`event_date` null, `date_status` undecided). Host Today said "Today is the day" and "Event day mode is active", but the guest's personal link landed on `/invite/enter` ("Open the save the date · On the day it will also show your seat"). After "I have a date" → 9 Dec in the host's date sheet, the same link opened the Day hub. `cale-ice` and `maria-and-jose` have `event_date` set and locked, so they are not affected. | One picked date is the date (owner 2026-10-08), for the guest too. | `app/onboarding/_shared/commit-event.ts` (the one pick is not written as `event_date`), and every reader that skips `withPickedDate` (`lib/event-anchor.ts`): the redeem/enter routing, SQL `guests_may_see_seats` / `public_venue_scene` |
| **L3** | looks broken | Supplier chat → Make a quote → Good until | Every day of the "Good until" picker is disabled for an event dated today, so a same-day (walk-in) booking can't be quoted. | Today is allowed when the event is today. | `app/_components/chat/cards/make-quote-card.tsx` (`min={addDaysIso(today, 1)}`, `max={eventDate}`) |
| **S2** | looks broken (slow) | Guest Me after the day, with the stub (`test-w1-date-rule-off?tab=me`, Guest One) | **25.2 s and 22.2 s** on two fresh loads, on `9814061`. Ana's Me (on her day, no stub): 0.4–4.8 s. | Under 0.7 s. | `app/[slug]` after-day Me (memento + stub readers, new in #8874); not traced further |
| **M7** | minor | Supplier → Live after the day | The redirect banner says "The live page opens on Tue, Dec 8, the booked day. Set it up here until then." beside "This day is over." | "This day is over" only. | `app/vendor-dashboard/on-the-day/page.tsx` (`live=not-yet` banner) |
| **M8** | minor | Supplier chat, the day after | "Needs you first · Set your call time… Their event is a week away or less" **locks the chat for 60 s** ("Return to chat in 55"). "EVENT DAY SOON · Prepare for event day" stays on the day after. | No call-time nudge or "soon" banner once the day is over. | the supplier chat's "Needs you first" interstitial and day-soon banner (`app/vendor-dashboard/clients/[eventId]`) |
| **M9** | minor | Supplier chat quote card | "Waiting for the **the** payment first payment" | "Waiting for the first payment" | the quote card's payment line (`app/_components/chat/cards/offer-card.tsx`) |
| **M10** | minor | Supplier → On the day → The event's pages | The picker promises "Guests · seats · schedule — the hosts' own", but the view shows only "Their event card". | The promised pages, or picker words that match. | `app/vendor-dashboard/on-the-day/page.tsx` (`seg=pages`) |
| **M11** | minor | Guest hub "Save for offline" | The copy is saved (10 pages in Cache Storage), but the mark took about 21 s to say "Saved for offline"; once it still said "Saving for offline…" after 30 s. | "Saved" as soon as the pages are kept. | `app/_components/offline-ready/use-offline-copy.ts` |

### Feature × state, supplier side

| # | Feature | Saw | Status |
|---|---|---|---|
| S-1 | Accept a booking request | "Accept" opened the chat with "Reply with an offer". Accepting does not book. | works |
| S-2 | Quote a same-day event | Good until: every day disabled | broken · L3 |
| S-3 | On-the-day console lists the new event | Lists booked events only; the new event can't be booked today | not verified (blocked by L3) |
| S-4 | Console after the day (`test-w1-date-rule-off`) | "This day is over." on Set up, Crew and Pages. `/live/[eventId]` redirects to `?live=not-yet` after 06:00 (B1 fix holds) | works · M7 |
| S-5 | Turn the scanner on for a service | No way in: Open loops to the Toolkit | broken · B4 |
| S-6 | Scan, claim, "already claimed", offline queue | Can't start without B4 and a live day | not verified |
| S-7 | Claim stub on the guest's ticket (`9814061`) | Guest One's Me: "STUB · Liwanag Lights & Sound · On-the-day coordinator by Liwanag Lights & Sound". Ana: no stub (Liwanag not booked on her event, correct) | works · S2 |
| S-8 | Stub tears when scanned | needs the scanner | not verified (B4) |
| S-9 | Crew QR and `/join/crew/[token]` | Made; ends at midnight; a signed-out phone sees "Sign in to join the crew" | broken · B5 |
| S-10 | Supplier update ("Post an update") | "Packed up" + note posted, listed under Your updates at 10:37 | works (host side not seen) |
| S-11 | Coordinator inbox, announce to guests | Live console only; closed after 06:00 | not verified |
| S-12 | Messages host → supplier | The host's 3:59 AM message is in the supplier chat | works |
| S-13 | Messages supplier → host | Reply sent, "Delivered" | works (host side not seen) |
| S-14 | B3 offline copy on `f1ede8f` | Seal in the server HTML (`data-sn-copy-seal`, 2 × `BAILOUT_TO_CLIENT_SIDE_RENDERING` still present). 10 pages in `setnayan-offline-pages-v1`. Offline: Hub "No signal · showing the copy from 9:51 AM" with Table 1 and Show my QR; Me with the ticket and the seat map | **works (B3 fixed)** · M11 |

Shots: `supplier-*`, `crew-join-signed-out_375`, `guest-b3-*`, `guest-stub-one-me_375`, `guest-s9-ana-open*_375`.

### The booking path, 9 Dec (owner: "Yes, book on test accounts")

The booking was walked on `test-supplier-day-10-dec` (event_id `b24a4f2f-46d5-4e1c-b5cc-ce3b90ccbd6f`, 10 Dec), switching accounts from the app's own account menu. The owner had both accounts signed in, so no password was typed.

| Step | Who | Saw | Status |
|---|---|---|---|
| Lock on the same-day event (`test-supplier-day-9-dec`) | host | No quote, so no Lock anywhere: Book & Budget says "No quote from Liwanag Lights & Sound yet". The lock (`AccordionLockButton`) renders only on an accepted quote card in chat. | blocked by L3 |
| Host list after the supplier accepted | host | Still "Asked · waiting" | **M13** |
| Accept the request, send the quote | supplier | Quote v1 sent. "Good until" defaulted to 10 Dec. Afterwards the header still said "QUOTE · Not sent yet" and the request card still said "Your turn · Reply with an offer". | works · **M12** |
| Accept the quote | host | Saved (`accepted`), but the open quote sheet kept showing "Accept quote" until a reload | works · **M14** |
| Lock ("Ask Liwanag Lights & Sound to confirm your booking") | host | Returned **requested**: "Booking requested — waiting for Liwanag Lights & Sound to agree. Undo". The host saw no booking fee and no payment screen. | works |
| Agree, as first seen | supplier | "Booking fee ₱2,250.00 (5.0%) — payable if they book… You are billed when the booking is agreed". No gift picker. | stopped for the owner |
| Test flags (SELECT) | — | testnayan3 and testnayan4 both have `is_test_account = true`. `booking_fee_is_test_run(event, shop)` = true. No admin screen writes the flag (migrations only). | as designed |
| Agree, pressed (owner chose to book on test accounts) | supplier | Booked: `event_vendors.status = contracted`. `booking_fee_charges` S89F-T8TTDTY7MS has status `waived_import` and **₱0** charged. No booking-fee order and no payment. The Agree sheet stayed open after the save (**M15**). | works · **W3** · M15 |
| Supplier's view after booking | supplier | "Booked · The booking is confirmed." THEIR EVENT opened: Schedule, Numbers, Seats "2 tables", Mood Board. The payment plan shows "₱22,500 · Due Dec 9", the day before the booking (**M16**). | works · M16 |
| On-the-day page | supplier | "BOOKED · YOUR SERVICE ONLY · TEST Supplier Day 10 Dec … The Hub opens here on Thu, Dec 10, 2026 — 6am to 6am the next morning". | works |

**W3 · wrong data (money words):** on a test run, the supplier's Agree screen says a ₱2,250 fee is "payable" and "billed when the booking is agreed", yet the bill is ₱0 `waived_import`. The fee text in `lib/booking-fee-disclosure.ts` never asks the test-run rule (`isTestRunBooking` / `booking_fee_is_test_run`); only `lib/booking-fee-lock.ts` does, through `testRun`.

New minor faults:
- **M12:** the supplier's quote status is stale after sending.
- **M13:** the supplier's Accept is not shown to the host; the host still reads "Asked · waiting".
- **M14:** the host's quote sheet doesn't update after Accept.
- Also seen: "Their 2nd event · see their first" on a host with 9 events.

### Writes on 9 Dec (all through the app's screens)

- **testnayan3:**
  - event `test-supplier-day-9-dec` created;
  - 5 guests added; 4 set to Coming;
  - "Seat everyone" → 2 tables, 5 seats;
  - date set to 9 Dec ("I have a date", now locked);
  - a date request to Liwanag Lights & Sound.
- **testnayan4:**
  - the request accepted (no quote sent);
  - a crew QR made on `test-w1-date-rule-off`;
  - 1 supplier update ("Packed up · TEST walk: supplier update after the day.");
  - 1 chat reply ("TEST walk: coordinator to host, yes, at the venue.").
- **testnayan3, booking path:**
  - event `test-supplier-day-10-dec` created;
  - 5 guests "TEST Ten Ana/Ben/Cara/Dan/Eli", 4 Coming;
  - seated at 2 tables;
  - date set to 10 Dec;
  - a request to Liwanag;
  - quote accepted;
  - lock asked (requested).
- **testnayan4, booking path:** the request accepted; quote v1 sent; **Agree pressed** (booked, ₱0 `waived_import` fee charge).
- **Guest links opened:** TEST Day Ana (several times, including the offline test) and TEST Run Guest One. These write scan and re-entry rows.
- No money was touched, no host lock was used, and no SQL was written. Everything stays on the two test events.

## Not verified, said plainly

- **The supplier side:** see "Supplier side, 9 Dec" (S-3, S-6, S-8, S-11 not verified).
- **Airplane mode on a real phone:** offline was proved on 9 Dec in headless Chrome (S-14), not on a phone.
- **The 3D room with a floor plan, on the day:** the test event has no floor-plan row. The real events have one, so they will most likely open, but no real event was opened as a guest.
- **A 324-guest load:** speed was measured one guest at a time.
- **Dark mode:** the guest hub wears the couple's theme. Host pages were walked in light only.
- **Claim stubs** (#8874) are live from `9814061` (S-7); tearing on scan is not verified (B4). **Guest → coordinator messages** (#8909): a "Message the hosts" button appeared on the Day hub on 9 Dec; it was not pressed.
