# Walk: every Event Hub template a guest sees, 8 Dec 2026 (report only)

**Live build walked:** `e0c0732` (`/api/health`, 09:49 UTC). Code read from `origin/main` `995ef8ace3`.
**Scope (controller, owner ruling of 8 Dec):** walk each **template** once per **state**, not every guest or event. Rows below are template × state, plus an "off template" list from the code.

## How it was walked

- **Browser:** a fresh, signed-out headless Chrome (Playwright, new profile for each guest). The app's browser pane was not used, because it is signed in to an account and a guest never is.
- **Guests:** each guest's personal link was opened as a guest would open it (`/{slug}?invite={qr_token}`), then every page and state was opened.
- **Each page:**
  - Screenshots at 375 px (full page and first screen) and 1440 px.
  - Overflow measured at 375 and 320 px.
  - Console errors, page errors and 4xx/5xx responses read.
  - Every same-origin link on the page fetched and checked (doors that write were skipped: redeem, claim, `?k=`, sign-out, session).
- **Load time:** time to DOMContentLoaded from a fresh `goto`.
- **Day and after-day stages:** shown with the `?phase=event|editorial` preview. It is honoured for anyone on `test-` slugs (`app/[slug]/page.tsx` `isDemoEvent`).
- **Dark:** the guest hub wears the couple's event theme, so OS dark changes nothing on the hub. Dark was captured anyway (`*_375dark` in the run); the shots kept here are light.
- **Screenshots:** in `shots/`, named `<template-state>_<width>.jpg`.

### Test data used (internal test accounts only)

The owner's real wedding (`cale-ice`, 246 real guests) was **not** used. Every event below was created by testnayan1–5 or is the owner's demo sample.

| State | Event (creator) | Guest |
|---|---|---|
| Save the Date stage, reply owed, seats not published | `wanda-indigo` (testnayan3), 19 Jun 2027 | Mia (pending, has a +1) |
| Save the Date stage, yes | `wanda-indigo` | Lea (attending) |
| Plus-one placeholder | `wanda-indigo` | "+1 · TBA" (Mia's) |
| Declined, row kept by an account | `ana-miguel` (testnayan4), 13 Mar 2027 | Fred (declined) |
| Reply owed, no seating at all, camera early | `ana-miguel` | Enrique (pending) |
| Seated, seats published, Papic on | `ana-ben-2` (testnayan1) | Alex (pending, Table 1) |
| Invitation (RSVP) stage, yes, demo sample | `maria-and-jose` (owner's demo, "DEMO ONLY") | Patricia (attending) |
| The Day + after preview, seated / not seated | `test-w1-get-together` (testnayan5), `?phase=` | Walk Ben (seated) / Walk Eva (not seated) |
| Real after-the-day | `rosa-ben` (testnayan3), 30 Oct 2026 | Lorna (pending) |
| Anonymous, private event on its day (today) | `test-w1-date-rule-off`, 8 Dec 2026 | none |

### What the walk wrote to production (said plainly)

Opening a personal link is a write: `redeem` records a scan and mints a re-entry code, and the hub's client beacons log a view. Between 09:56 and 10:12 UTC:

- `scan_events` went from 1039 to 1057 (+18);
- `guest_reentry_codes` went from 338 to 351 (+13);
- `record_hub_view` / `record_std_view` beacons fired.

All of it was on the test guests above. One bad-token open wrote an `app_telemetry_logs` fault row. Nothing was submitted: no reply, claim, gift, upload, Papic shot or account. No SQL write.

## Counts

| | Count |
|---|---|
| Template × state rows | **62** |
| Walked | **49** (95 page loads) |
| OK | **41** |
| FAULT | **8** rows, holding 9 distinct faults (F1–F9) |
| NOT WALKED | **13** |
| Off-template findings (code) | **9** (O1–O9) |

Nothing overflowed at 320 or 375 px. There were no console errors and no page errors (only the expected 404 resource on 404 pages). No same-origin link returned 4xx/5xx.

## Template × state

The template names come from the code split (see "Off template" below).

- **Frame A** is the hub: `SiteBody` + `SiteMenuBar` + `HubShell`.
- **Frame B** is the rooms, each with its own header plus `RoomFooter`.
- **Frame C** is the doors: `DoorShell` + `hubDoorSkin`.

| # | Template (frame) | State | Result | Shot |
|---|---|---|---|---|
| 1 | Hub, Save the Date stage (A) | anonymous, unlisted event | **FAULT F9** (otherwise OK) | `std-anon-unlisted_375/1440` |
| 2 | ″ | anonymous, private event | OK: "This event's page is private" | `hub-private-anon_375` |
| 3 | ″ | replaced or wrong invite link | OK: honest "That invite link doesn't look right" | `hub-bad-invite_375` |
| 4 | ″ | guest, reply owed | OK: "Your invitation and RSVP come here" | – |
| 5 | ″ | guest, yes | OK | – |
| 6 | ″ | guest, declined | OK | – |
| 7 | ″ | guest, seated + seats published | OK: "Your table · Table 1" + 2D/3D map | `hub-seated-published_375` |
| 8 | ″ | demo sample, public | OK: "DEMO ONLY" badge | `demo-sample-public_375` |
| 9 | Hub, Invitation (RSVP) stage (A) | guest, reply owed | OK: "Confirm attendance", checklist | `rsvp-stage_375` |
| 10 | ″ | guest, yes | OK: "You're coming ✓ · 2 more answers" | – |
| 11 | ″ | guest, declined | NOT WALKED: no declined guest on an event in this stage | |
| 12 | Hub, The Day: Live (A) | guest | **FAULT F1, F4** | `day-live_375_full`, `day-live_1440`, `day-live-scrolled_375` |
| 13 | Hub, The Day: Details (A) | guest | **FAULT F3** | `day-details-empty_375` |
| 14 | Hub, The Day: Camera (door) | guest | NOT WALKED: the `?phase` preview does not reach `/papic`, which follows the real date ("open on the day") | |
| 15 | Hub, The Day: Memories (A) | empty | OK: "No one has tagged you yet" | `day-memories-empty_375` |
| 16 | ″ | with photos | NOT WALKED: no test event has photos | |
| 17 | Hub, The Day: Me (A) | seated | OK: ticket, Save / Copy link | `day-me-seated_375` |
| 18 | ″ | not seated | OK | – |
| 19 | Hub, The Day | anonymous, unlisted event | NOT WALKED: the only test event on its day is private | |
| 20 | Hub, after the day (A) | test event, no recap yet | OK: honest "story isn't available yet" | `after-test_375` |
| 21 | ″ | real event 39 days past | **FAULT F2, F8** | `after-real-dead-tabs_375_full` |
| 22 | ″ | recap published | NOT WALKED: no test event has a recap | |
| 23 | Me, one-page stages (A) | reply owed | OK: ticket, keep-invitation, scan-trail notice | `me-owed_375/1440` |
| 24 | ″ | yes | OK | `me-yes_375` |
| 25 | ″ | declined, row kept by an account | **FAULT F5, F6** | `me-declined-linked-name_375` |
| 26 | ″ | demo, dark theme | OK | – |
| 27 | Reply form `invite/reply` (C) | replies not open yet | OK: "Replies open on Sunday, 21 March" | `reply-not-open_375` |
| 28 | ″ | open, owed | OK: Joyfully accepts / Regretfully declines. Looked at only, not sent | `reply-open-owed_375` |
| 29 | ″ | open, yes (host-set) | OK: "The couple has you down as attending", meal, Send. Not sent | `reply-open-yes_375` |
| 30 | ″ | declined | **FAULT F5, F6** | `reply-declined-row-name_375` |
| 31 | ″ | closed, after the day | OK: "Replies are closed" | `reply-closed-after_375` |
| 32 | Landing `invite/enter` (C) | reply owed | OK: personal note, "Open the save the date" | `enter-owed-landing_375` |
| 33 | ″ | yes | OK: "You're on the list", ticket | `enter-yes_375` |
| 34 | ″ | declined | OK: "We'll miss you." | `enter-declined-landing_375` |
| 35 | Find-seat (B) | anonymous | OK | – |
| 36 | ″ | pass, seats not published | OK: "Your seat shows on the day" | `findseat-not-published_375` |
| 37 | ″ | pass, seated + published | OK: Table 1, map, table-mates | `findseat-seated-published_375` |
| 38 | ″ | after the day, never seated | **FAULT F8** (wording) | `findseat-after-unseated_375` |
| 39 | ″ | on the day | NOT WALKED: find-seat ignores `?phase`, and no event with seats is on its day | |
| 40 | Seat pass `/seat?t=` (B) | any | NOT WALKED: needs a Custom-QR table token; the guest path goes through `seat/claim`, which writes | |
| 41 | Plus-one door `/welcome` (C) | placeholder +1 | OK: "You are the +1 of Mia Cruz", details form. Not sent | `welcome-plus-one_375` |
| 42 | Requester `/request` (C) | no request key | OK: back to the hub | – |
| 43 | ″ | pending or declined request | NOT WALKED: needs a join request | |
| 44 | Everyone (B) | anonymous | OK: names held for invited guests | – |
| 45 | ″ | guest | OK: "Also coming: Lea Santos" | `everyone-guest_375` |
| 46 | E-Gifts `/pabuya` (B) | not set up | OK: honest "haven't set up e-gifts yet" | `pabuya-empty_375` |
| 47 | ″ | set up | NOT WALKED: no test event has e-gifts set up | |
| 48 | Print (B) | guest | OK: host-only, sends the guest back to the hub (`print/page.tsx`) | – |
| 49 | Venue 3D (B) | before the day | OK: "The 3D room opens on the day" | `venue-before_375` |
| 50 | ″ | on the day | NOT WALKED: no event with a room on its day | |
| 51 | Avatar (B) | guest | OK. Nothing saved | `avatar_375` |
| 52 | Guest camera `/papic/guest` (Papic door) | anonymous | OK: "Open your invitation first." | `camera-anon-gate_375` |
| 53 | ″ | closed before the day | OK: "Guest cameras open on the day" | `camera-closed_375` |
| 54 | ″ | early capture on, consent | OK: "Before you start shooting". Not agreed | `camera-consent-early_375` |
| 55 | ″ | open on the day, shooting | NOT WALKED: no test event with guests on its day; shooting writes | |
| 56 | My photos `/papic/me/[token]` | closed | OK | `papic-me-closed_375` |
| 57 | ″ | with photos of you | NOT WALKED: no photos | |
| 58 | Pool `/papic/pool` | gate closed | OK: 404 by design; no door to it was found on any page walked | – |
| 59 | Decorate `/papic/decorate` | no photos | OK: "Choose a photo". Not pressed | `papic-decorate_375` |
| 60 | Not found | unknown slug | OK | `not-found_375` |
| 61 | Error boundary | a failed read | NOT WALKED: a read can't be forced to fail on production without writing. See O5 | |
| 62 | Load time, all templates | – | **FAULT F7** | – |

## Faults, most severe first

Severity scale: money · wrong data · blocks the guest · looks broken · minor.

| ID | Severity | Page | Saw | Should be | Most likely file |
|---|---|---|---|---|---|
| **F1** | wrong data | The Day → Live | "HAPPENING NOW · Watch the event live →" on the day, on an event with **no stream** (`panood_watch_url` and `panood_watch_url_facebook` both null). The press jumps to `#site-gallery`, which is on the hidden Memories page; the page scrolls to an empty spot. | No watch-live card unless a stream is set, the same guard the Save the Date film already has ("No launched film … must NOT get a dead 'Watch the film' door"). | `lib/site-body-plan.ts` `pickHomeSpotlight` (`case 'event': return { kind: 'watch_live' }`, unconditional); `app/[slug]/_components/spotlight-card.tsx` |
| **F2** | blocks the guest | After the day (`rosa-ben`, real past date) | The bar's **Suppliers** (`#post-event-suppliers`) and **Memories** (`#site-gallery`) tabs and the big **"See the photos"** button all jump to anchors that are **not on the page**. Three dead presses on the first screen. | A tab only when its section is drawn, or the section drawn. | `app/[slug]/_components/site-body.tsx` (after-day nav `suppliers: #${POST_EVENT_SUPPLIERS_ANCHOR}`, gallery anchor); `editorial/editorial-content.tsx` draws the anchor only when `postEventSupplierStoriesDrawn` |
| **F3** | looks broken | The Day → Details | A blank page between the top bar and "See you soon." The heading "Details · Everything from your invitation, in one page." sits under the top bar, and nothing follows it (54 characters of text on the page). | The day's details, or an honest empty state ("The hosts haven't added details yet"). | `app/[slug]/_components/site-body.tsx` (the `home` group on The Day), `day-details-heading.tsx` |
| **F5** | wrong data | Reply form vs Me / find-seat | The test guest row "Fred Perry" was kept by an account. **Me** and **find-seat** show the account's profile name ("FOR INDALECIO", full name on the ticket), which is the owner's ruling of 3 Dec in `lib/linked-profile-names.ts`. The **reply form still says "Fred Perry"**: two readers, two names, one guest. | The reply form reads the same `linkedNamesOnce` / `linkedProfileNamesForEvent` answer. | `app/[slug]/invite/reply/page.tsx` (names from the row, not from `linkedProfileNamesForEvent`) |
| **F4** | looks broken | The Day → Live hero | "the day, the details ↓" points to `#site-details`, which **does not exist** on The Day's tabbed Live page. The press does nothing. | Jump to the Details tab (`?tab=home`), or hide it on The Day. | `app/[slug]/_components/site-body.tsx` / hero (`SITE_MENU_ANCHORS.details`, used on a tabbed stage) |
| **F6** | minor (false wording) | Declined guest, reply form + Me | Reply form: "Your reply is saved. **Open your invitation and your QR**", but a declined guest has no QR. Me: "Changed your plans? Update your reply and your ticket will appear", but the reply form says replies **open on 13 December**, so it can't be updated. | Words that match the state: no QR line after a No, no "update" before replies open. | `app/[slug]/invite/reply/page.tsx`, `app/[slug]/invite/enter/page.tsx` ("Changed your plans?" frame 4), `guest-me.tsx` |
| **F7** | looks broken (slow) | All templates | **68 of 93 loads over the 0.7 s budget.** Median 1.06 s. Opening a personal link (redeem → landing) took 2.0–4.5 s, and once **10.7 s** (`rosa-ben`). A guest's hub or Me took 2–4 s (`wanda-indigo` Me 3.9 s, `rosa-ben` after-day 3.1 s). The cached anonymous hub is 0.2–0.8 s. Some of this is cold start; no repeat was run. | Under 0.7 s (house standard). | `app/[slug]/redeem/route.ts` (scan + re-entry mint before the redirect), `app/[slug]/_lib/loaders.ts` (`loadGuestContext`) |
| **F8** | minor (stale words) | After the day | 39 days after the event: "The recap is composed **a few days after** the celebration. Please check back soon." Find-seat, for a guest never seated: "Your table will show here once Rosa & Ben seat you… updates by itself". | After-day wording that doesn't promise a seat or a quick recap weeks later. | `app/[slug]/_components/editorial/*` (story-not-yet line); `app/[slug]/find-seat/_components/your-seat.tsx` (`NotSeatedYet`) |
| **F9** | minor (a11y) | Anonymous hub, Save the Date stage | One icon link (`/login?next=…`) and one button with **no accessible name** (no text, no `aria-label`). | An `aria-label` on both. | The account corner of the anonymous hub (`site-body.tsx` / `guest-hub-bar.tsx`) |

**Question, not a fault:** after the day, the hub still shows "Before you start shooting · Agree & open my camera". On `rosa-ben` that is 39 days later, with `papic_on` null and `papic_uploads_open` true. If after-day uploads are intended, fine; if not, `eventPapicGuestActive` / `partsHiddenOn` should close it after the day.

**Checked and not a fault:** the 16 px "i" info buttons (`app/_components/info-tip.tsx`) carry the `.sn-dot-btn` 46 × 46 `::after` halo, so the press meets 44 px. On Live, the tab bar appears once the guest scrolls past the hero (by design).

## The Day (owner's day standard, approved 8 Dec)

What a guest with a pass can reach **on the event day**, on the tabbed hub (Live · Details · Camera · Memories · Me).
Two sources: the live walk of `test-w1-get-together?phase=event` (Walk Ben, seated) at 375 px, and a read of the
code on `origin/main` for each item. The test event is thin. It has no programme blocks, no E-Gifts methods,
no stream, no venue, no entourage and no dress code. So most items could only be confirmed in code, and the
Status column says which source each verdict comes from. This section only reports what ships; it designs nothing.
Paths are from `apps/web/app/[slug]/` unless they start with `lib/` or `public/`.

**Status key**

| Status | Meaning |
|---|---|
| **reachable** | Seen on the walk. |
| **reachable (code)** | Drawn by the code when the event has the data. The test event has none, so it was not seen. |
| **missing** | No guest door on the day. |
| **broken** | Seen, and it does not work. |

| # | Item | Status | Where (tab / route) | Condition and anchor |
|---|---|---|---|---|
| 1 | Cover page | **reachable** | Live, top ("Live now" banner + hero) | `guestCoverDrawn`; `HubCoverHold` → `PahinaMasthead`; `DayOfBanner kind="live"`. Its "the day, the details ↓" link goes to `#site-details`, which is not on the page (**F4**). |
| 2 | What's happening now | **broken / reachable (code)** | Live | The real "now" is a row in the programme: `ScheduleWidget` when `isLive && scheduleBlocks.length>0`. The test event has no blocks, so it was not seen. What *was* seen is the "HAPPENING NOW · Watch the event live" spotlight, drawn with no stream and jumping to `#site-gallery` (**F1**, `lib/site-body-plan.ts` `pickHomeSpotlight`). |
| 3 | Location | **reachable (code)** | Live (before the first block starts), Details (Welcome "venue") | `DayDirections` (`dayVenues` non-empty, `directionsOnTop`); `lib/invitation-welcome.ts` `welcomePartsOnTheDay` 'venue'. There is no venue on the test event. |
| 4 | Find your seat | **reachable** | Me (seat block + `SeatDoorLine`) → `/find-seat` | `seatBlock` / `YourSeatBlock` (`seatMap` non-null); the door needs `seatPassActive`. Seen on Me (`day-me-seated_375`). The table label also rides the Live ticket strip. |
| 5 | Camera | **reachable** | Bar slot "Camera" → `/papic/me/{token}/session?next=guest`; inline consent card on Live | `_lib/site-nav.ts` `resolveSiteNav` (locked "The host has not opened the camera" otherwise); `PapicGuestCapture embedded`. Both were seen. |
| 6 | Memories | **reachable** | `?tab=gallery` | `galleryPart` → `PhotosOfYouGallery`, `YourShotsGallery`. Seen with its empty state ("0 so far"), `day-memories-empty_375`. |
| 7 | Avatar | **missing** (behind a flag) | Only inside the seat room on Me (`avatarHref`) | `guestAvatarsEnabled()` = `NEXT_PUBLIC_FIGURE_CHIBI`, which is off by default. There is no hub door otherwise; `/find-seat`, `/seat` and `/venue` link to it. |
| 8 | QR + stubs | **reachable** | Me (ticket); Live (ticket strip) | `meSlotFor` → `GuestTicket`; `ArrivalActionRow strip`. Plus-ones get a ticket row each on Me (`YourGuests`, `passCards.plusOnes`). The Live strip says "1 + N" but shows only one QR. |
| 9 | Live Watch | **reachable (code)**, and **broken** when there is no stream | Live | The real block is `WatchLiveBlock` / `LiveHubArrangement` when `readWatchLive` finds a `panood_watch_url(_facebook)`; it follows the broadcast, not the date. The test event has no stream. The fake card with no stream is **F1**. |
| 10 | Announcements | **reachable (code)** | Every hub page, sticky on the day | `layout.tsx` `DayOfAnnouncement` (`announcementStageOf` ≠ 'after'); GET `/announcement` needs `holdsThisEventsCurrentPass`. None was posted on the test event. The hero's `part_show.announce` switch is never read. |
| 11 | Schedule (whole day) | **reachable (code)** | Live (public programme); Me ("Your schedule") | `ScheduleWidget`; `_components/your-schedule-card.tsx` `YourScheduleCard`. The full schedule shows only if `schedule_released_at` is set **and** the event holds Pro; otherwise a guest sees only the chapters they are invited to. The test event has 0 blocks. |
| 12 | Entourage | **reachable (code)** | Details (Welcome 'march') | `guestEntourage` → `EntourageSection` (`entourageShownOn('event')`, list non-empty). It stays off Live (`marchOnWelcome`). There is no entourage on the test event. |
| 13 | Song requests | **reachable (code)** | Live | `SongRequestCard`, shown when `isLive`, `rsvpAsk.song_request` is on and `eventSongRequestDoor` is set. The door needs a booked act with the paid song desk. Not on the test event. |
| 14 | Live Wall | **reachable (code)** | Live (not Memories) | `LiveWallBlock`, shown when `isLive && liveWall`. It needs the LIVE_WALL SKU and the couple's mirror switch (`guestWallMirrorActive`). Not on the test event. |
| 15 | E-Gifts (Pabuya) | **reachable (code)** | Details (Welcome 'gifts') → `/pabuya` | `guest-welcome.tsx` `WelcomeGifts`, shown when `doorways.pabuya` (enabled, `enabledEgiftCount>0`). The test event has 0 methods. |
| 16 | Everyone | **missing** | none | The `/everyone` room still works for old links and is kept offline (`GUEST_HUB_ROOMS_KEPT`), but no page links to it: `site-body.tsx` says it "isn't linked from here". |
| 17 | Photo moments | **reachable (code)** | Live (scene) | `photo-moments-widget.tsx` via `HideableWidgetRender`, shown when the scene is on for 'event'. It hides when empty. Not seen. |
| 18 | Memories of you | **reachable** (inline) | Memories tab | `PhotosOfYouGallery`, seen ("MEMORIES OF YOU — SO FAR / 0 so far"). Its own page `/papic/me/[token]` has no door on the day (`photosLeftThePage` is after the day only). |
| 19 | Plus-one door | **reachable** (host guest), redirect (the +1) | Me (`YourGuests addName` when `askPlusOnes`); `/welcome` for an unconfirmed +1 | `page.tsx` redirect (`unconfirmed_tba` / `plusOneGate==='welcome'`). The +1 redirect was walked earlier (`welcome-plus-one_375`). There is no separate door on the Live tab. |
| 20 | Ask the hosts | **missing** | none | There is no guest → host message anywhere. `TakeItDown` in `photos-of-you-gallery.tsx` is a takedown request to Setnayan staff, not a question to the hosts. |
| 21 | Works offline | **NOT VERIFIED**, with code gaps | `public/sw.js` (registered, controls the page) | The copy is saved only from 3 days before the event (`lib/offline-copies.ts` `offlineSavingOpen`). The test event is on 27 Dec, so on 8 Dec nothing was saved, and offline loads gave ERR_INTERNET_DISCONNECTED. That is correct for the date, so it is not a fault. Gaps found in the code: the worker keeps `?tab=` live/home/details/story/me and the rooms, but **not `?tab=gallery` and not `/venue`**. The ticket `<img>` comes from `/api/guest/pass-card` and `/api/guest/qr`, which the worker skips, so **the ticket image is not kept**; only the inline QR in `GuestHubBar` is. The hub uses the global `/manifest.json`, and there is no install card on the hub. |
| 22 | What to wear (dress code) | **reachable (code)**: it does **not** hide on the day | Details (Welcome 'look') | `lib/invitation-welcome.ts` `welcomePartsOnTheDay` 'look' → `DressCodeWidget part="you" hideWhenEmpty` (`identified && dressCodeOn`). Only the everyone-scene copy is removed on the day (`lib/what-guests-see.ts` `DAY_WELCOME_SCENES`); the guest's own panel stays. Me's copy (`meParts`) is RSVP-stage only. The belief that "it hides on the day" is wrong for the guest's own panel. |
| 23 | The menu (`events.print_details.menu`) | **missing**, as expected | Print only | Read by `lib/print-set.server.ts`, `lib/print-layout.ts` and `api/hub-print/[piece]`. The guest page reads `print_details` only for `name_style`. |

**Day totals**

| Status | Items |
|---|---|
| reachable (seen) | 6: 1 · 4 · 5 · 6 · 8 · 18 |
| reachable (code only, needs data the test event lacks) | 11: 3 · 9 · 10 · 11 · 12 · 13 · 14 · 15 · 17 · 19 · 22 |
| missing | 4: 7 Avatar (flag off) · 16 Everyone · 20 Ask the hosts · 23 menu (expected) |
| broken | 2 (items 2 and 9, both via F1: the fake "Watch the event live" spotlight); plus F4 on item 1 (the cover's `#site-details` link) |
| not verified | 1: 21 offline |

The day's Details tab was walked **empty** (**F3**). In code, Details holds the venue, entourage, E-Gifts and dress code. With none of them set, a guest gets a heading and four blank rules, and no empty state.

**Switches that do nothing on the guest page** (found while mapping):
- `hub_details_on` (only the Maker reads it, `lib/event-needs.ts` `needsHidesStage`).
- The hero's `part_show` 'pass' and 'announce'.
- If `hasWelcome` is false, the Details tab is not drawn, and its parts fall back to Live (`hubTabFor`).

**To walk for real:** an internal test event dated within 3 days, with programme blocks, a venue, an entourage, a dress code, an E-Gifts method, a stream link and an announcement. That lets the eleven "code only" rows and offline be seen. No such event exists today, and this walk did not create one.

## Off template (from the code; each is FAULT "off template", not covered by the walk)

The owner's rule is one template per job. The code has no shared room frame: `room-links.ts` explains why rooms skip the bar, but each room hand-rolls its header.

| ID | Template | Off it | What it does instead |
|---|---|---|---|
| **O1** | Event theme (`GuestLookScope`, mounted once in `app/[slug]/layout.tsx`) | **Every `app/papic/*` guest page**: `papic/guest` gates, `papic/me/[token]`, `pool`, `decorate`, `join/[token]`, `claim/[token]`, `seat/[token]` closed state | They sit outside `[slug]/layout`, so they render the bare Setnayan `DoorShell` (no `brand="foot"`, no `hubDoorSkin`). Only the live camera wears the event (`cameraDressTintOfEvent`). Seen in the walk: the camera and My-photos pages are Setnayan-branded cards, not the couple's look. |
| **O2** | Room header / back | `seat` (`SeatPassShell`, own `<header>` + `EventHubHeaderBrand` + own footer); `find-seat` (`SeatFrame` + `SeatBackLink`); `pabuya` (own `<header>`, `BackButton` + **Setnayan `<Logo>` on the couple's page**); `venue` and `avatar` (two copies of one dark header, hard-coded `bg-[#0b0d12]`, hand-typed "← Back"); `everyone` (bare `<header>`, no back at the top, no `RoomFooter`) | Five hand-built room headers; no shared piece. |
| **O3** | Theme ground | `seat/page.tsx` `SeatPassShell`, `pabuya/page.tsx` | `bg-cream` on `<main>` paints over the event theme's ground. |
| **O4** | Pass / ticket (`guest-ticket.tsx` `GuestTicket`) | `invite/enter/page.tsx` | Hand-assembles its own ticket: `TicketPicture` ×2 + `SavePassCardButton` + `AppleWalletButton` + `TicketPopup` + `InviteQrPanel` (a raw QR SVG). |
| ″ | ″ | `guest-hub-bar.tsx` "Your QR" `GuestSheet` | A raw `qrSvg`. |
| ″ | ″ | `find-seat/_components/door-pass.tsx` `DoorPass` | A full-screen QR. |
| ″ | ″ | `seat/page.tsx` `PersonalPass` | Its own "Your seat pass" header. |
| ″ | ″ | `invite/_components/landing-pre-reply.tsx` | A faded `TicketPicture`. |
| **O5** | Error boundary | `papic/guest`, `seat`, `pool`, `decorate`, `claim`, `join` have **no `error.tsx`** (only `papic/me/[token]` re-exports `[slug]/error.tsx`); `app/[slug]` has no `loading.tsx` | A failed read on a guest camera page falls to the root marketing error page. Verified with `ls`. |
| **O6** | Seat card (`find-seat/_components/your-seat.tsx` `YourSeat` → `YourSeatRoom`) | `seat/page.tsx` | `PersonalPass` / "Table view": a hand-built card + `WayfindingMap walk={1}`. |
| ″ | ″ | `find-seat/_components/name-search.tsx` | Its own "you're at" card. |
| ″ | ″ | Hub Me `your-seat-block.tsx` `YourSeatBlock` | Shares the picture but not the card. |
| **O7** | Empty / error states | `seat/page.tsx` `PromptCard` / `SeatCouldNotLoad`; `venue/page.tsx` (two inline dark `<main>` states); `find-seat` `NotSeatedYet` + `your-seat-room.tsx` Try again; `everyone/page.tsx` (plain-text empties) | Second copies of the empty or failed state inside the hub. No `app/[slug]` page uses `app/_components/states/*`. The hub is self-styled, so its own `empty-states.tsx` is legitimate, but these are copies beside it. |
| **O8** | Camera closed state | `papic/guest/page.tsx` (six inline `DoorShell` states) vs `seat/[token]/_components/seat-camera-closed.tsx` `SeatCameraClosed` | Two builds of "camera closed". |
| **O9** | Button (`ActionButton`) | `papic-challenge-panel.tsx` (15 raw / 0, own `.pc-btn`), `papic-guest-capture.tsx` 11/6, `pabuya/wish-list.tsx` 8/0, `my-shots-sheet.tsx` 7/0, `gift-record-sheet.tsx` 6/0, `story/story-suppliers.tsx` 6/0, `guest-hub-bar.tsx` 6/0 | 226 raw `<button>` across the guest tree (many are legitimate icon controls). |

Legitimate and left out: `print` has its own toolbar (a printing job), and the reply form uses frame C on purpose (`SEGMENTS_THAT_DRESS_THEMSELVES`). `welcome` and `invite` are deliberately outside `RoomFooter` (`room-links.test.ts`).

## Not verified, said plainly

- **A real day-of.** No test event with guests is on its day. The Day was seen only through the `?phase=event` preview, which `/papic/*`, find-seat and venue don't follow. Live shooting, seat-on-the-day, the 3D room on the day and the door check-in are not walked.
- **A failed read on production.** It can't be forced read-only. The honest-failure checks rest on the code (O5, O7) and the existing guard tests.
- **Dark:** captured, but the hub wears the event theme, so it is the same as light. The Papic door pages also stayed light under OS dark.
- **A real phone and a real camera permission.**
- **Load times** were measured once per page from Singapore-region Vercel to this Mac. Cold starts are mixed in and were not repeated.
- **Memories with photos, a published recap, E-Gifts set up, a requester, and the `/seat?t=` table pass:** no test data. No data was created.
