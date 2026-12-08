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
- **Supplier:** see the "Supplier side" section. It needs the testnayan4 sign-in.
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

## Supplier side

Not walked by the time of writing: it needs the owner signed in as testnayan4, and the browser pane was still testnayan3. The plan, if the sign-in comes before 06:00 Manila on 9 Dec:

1. `/vendor-dashboard/on-the-day` → the test event → Launch. After midnight Manila this should redirect to `?live=not-yet` (proves B1 live).
2. The announce view, the requests inbox and the crew panel (make the crew QR → `/join/crew/[token]`).
3. The scanner: confirm there is no manual entry (B2).

## Not verified, said plainly

- **The supplier side** (rows 28–30), as above.
- **Airplane mode itself:** because saving fails (B3), there was nothing to open offline. The save was walked; the offline open was not.
- **The 3D room with a floor plan, on the day:** the test event has no floor-plan row. The real events have one, so they will most likely open, but no real event was opened as a guest.
- **A 324-guest load:** speed was measured one guest at a time.
- **Dark mode:** the guest hub wears the couple's theme. Host pages were walked in light only.
- **Claim stubs** (#8874) and **guest → coordinator messages** (#8909): not live yet.
