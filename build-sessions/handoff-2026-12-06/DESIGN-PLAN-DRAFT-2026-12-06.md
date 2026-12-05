# Design plan: DRAFT, compiled from the audits (PLAN ONLY, nothing is built until the owner approves)

Owner, 6 Dec: "check all the pages and popup needs a simpler and easier design plus checking all animations" ·
"we only plan now… we do not change them instantly."

## Audit status (update as they land)

| Area | Report | Old-design pages | P1 / P2 / P3 |
|---|---|---|---|
| Public website | #8798 · `audit/design-2026-12-06-public` | 30 of 77 | 13 · 37 · 27 pages (+ pop-ups 2 · 11 · 22) |
| Guest | #8799 · `audit/design-2026-12-06-guest` | 16 of 24 | see report |
| Admin | #8800 · `audit/design-2026-12-06-admin` | 76 of 125 | 56 · 120 · 78 (rows) |
| Couple / host | #8801 · `audit/design-2026-12-06-couple` | 53 of 124 routes | 19 · 49 · 56 (pages) |
| Coordinator + team | branch `audit/design-2026-12-06-team` (report pushed, PR pending) | — | — |
| Supplier | #8806 · `audit/design-2026-12-06-supplier` | 47 of 78 | 20 · 104 · 60 (items) |
| Checker: links + buttons | ⏳ `audit/links-buttons-2026-12-06` | — | — |
| Checker: motion coverage | ⏳ `audit/motion-coverage-2026-12-06` | — | — |

**Total so far: about 222 old-design pages across 5 areas, plus team. ALL SIX DESIGN AUDITS HAVE PUSHED, so the consolidation checker (§ G) can start.**

**Supplier highlights (#8806):**
- PickMenu fails K3 here too, which confirms A2.
- The chat ⋮ menu doesn't close on an outside tap.
- The live shop page `/v/[slug]` takes 3.8 s to first paint.
- Its service sheet is a hand-rolled modal.
- The floor-plan reader says "saved" while the upload is still running.
- `/open-shop` has no main button.
- The ask card's buttons cover the card.
- The quote maker is crammed into the thread.
- Notifications repeat "Place didn't load" on every row.
- `/shop/promote` crashes on desktop in the lab.
- ⚠ **A BRAND BREACH to fix even before redesign:** the couple-facing "Not verified" ⓘ says "Setnayan's booking fee applies as usual" (`lib/findable-shop.ts`). The booking fee is never shown to hosts or guests.

## A · Fix-once wins (one shared component or token fixes hundreds of screens). Look-only: the controller decides

1. **Press motion token.** The shared press runs 130 ms on the retired `cubic-bezier(.2,.7,.2,1)` on about 121 of 124 couple pages and site-wide (public). Set it to Tap 100 / Release 280 Spring (`globals.css` press block). Also retire the Material 150/300 ms `(.4,0,.2,1)` and the stray 160/220/240/260/520 ms values. *(public · couple)*
2. **Pop-ups follow K3 (dim, blur, lock, inert, tap-outside, Esc).** In couple alone, 92 of 171 layers have no dim, 93 no blur and 80 leave the page usable. The culprits are `PickMenu` and `InfoTip` and the Maker settings panel; anything built on `Sheet` already passes. Fix `PickMenu` and `InfoTip` once. *(couple · public · admin's Ugat panel)*
3. **The one confirm sheet.** `ConfirmDialog` draws its own scrim, has no motion, and has no consequence, reason or typed-word slot. Rebuild it once and about 40 admin callers inherit it. Then route every unconfirmed irreversible action (event deletion, "Take all away", "End it now", Revoke, Remove QR, "Archive all"…) and every browser `confirm()` through it. *(admin P1 ×3)*
4. **One `ErrorState` and honest reads.** Dead-link and error cards are drawn 5 different ways (guest). Failed reads render as ₱0, 0 or "Untitled event" (admin). The bell shows "40 unread" but an empty sheet (couple). One `ErrorState` plus `ReadFailed` everywhere. *(guest · admin · couple)*
5. **Bell and account-switcher motion:** 300 ms `ease` → Move 320 Spring / Quick 200. The badge's infinite pulse breaks the one-loop rule. *(couple)*

## B · Speed (function-neutral, but big). Controller's call, sized as its own build

- **Public pages are sent `cache-control: no-store`**, so 76 of 77 are over 0.7 s (median 1.28 s). Make them static or cached, with the signed-in strip as a client island. *(public P1 #1)*
- **The Event Hub (guest) loads in 2.1–3.7 s;** `find-seat` is the slowest. Cache the anonymous hub shell and use one batched read. *(guest P1 #2)*
- **Couple:** 0 of 122 pages meet 0.7 s (median LCP 2.2 s). Live Watch reaches 36 s, the camera print 33 s, Mood Board on desktop 37 s.
- **Admin:** the layout runs 5 awaited rounds before every page; Payments makes about 14 serial reads. One `Promise.all` per screen.

## C · One main button per screen (K1). Look-only, per-page fixes

- **Seat plan:** 5 accent buttons, and a thumb row of 7 controls. *(couple P1 #1)*
- **Maker top bar:** 6 controls and a mystery green ✓1. On desktop, Done overlaps the title. *(couple P1 #4)*
- **Event Hub cover:** "Confirm attendance" and "Reply" are two buttons for the same act. *(guest P1 #1)*
- **`/about`:** 4 filled buttons. The Features ⓘ pop-up has 2. *(public)*
- **Admin force majeure:** 6 "Apply" buttons. *(admin P1 #4)*
- **`find-seat` "FIND MY TABLE":** the main button is painted grey and looks disabled. *(guest P1 #3)*

## D · Old-design pages to REDRAW (Fable draws, Opus builds in place, keeping every route and map link)

Grouped for drawing sessions. The full lists are in each report:
- **Public (30):** `/about`, `/our-story`, `/pricing`, `/pricing/plan`, `/suppliers` (+ category/city), `/download`, `/creators`, `/setnayan-ai`, the product tours (`/tour/*`) and the feature pages (`/alaala`, `/panood`, `/palogo`, `/pawebsite`, `/mood-board`, `/budget`, `/schedule`, `/seat-plan`, `/guest-list`, `/samahan`, `/marketplace`, `/waitlist`)…
- **Guest (16):** `find-seat`, `find-my-table`, `seat`, `everyone`, `pabuya`, `venue`, Papic guest/pool/decorate, the invalid-link card, join/crew, the Papic demo, Challenges rows, the closed camera, Me, live.
- **Couple (53):** Studio, the Maker, Guests sub-pages, `website/*`, Live Watch, Papic tools, Galleries, `website/privacy`, `guests/import`…
- **Admin (76):** Problems (`connection-logs`: its own colour system), Ugat map, Reveal Studio, Payments, Person, Events, Verify, Work list…

## E · Function changes: FOR THE OWNER (he decides these)

1. `/pricing/plan` asks **13 questions** before showing a price. The audit suggests 3. *(public)*
2. An automatic **first-visit tour** covers the `/pricing` prices (CLS 0.47, the worst on the site). Remove it? *(public)*
3. **`/suppliers` shows no suppliers** ("none has published yet") while verified shops are live. Show the real cards? *(public P1)*
4. **Demo pages that show nothing** (`/tour/vendors` "ranked 0 suppliers", `/pa3d` blob). Ship sample data, or remove the doors? *(public)*
5. **Mapped routes that 404:** `/sample`, `/sample/hub/*`, `/dashboard/[id]/nikah` and `guests/tea-ceremony` for events without that tradition. Turn them on, or hide the doors? *(public · guest · couple)*
6. **Lock cards name two plans for one feature** ("Part of Event Plus… part of Event Pro"). Which plan is right? *(couple P1 #6)*
7. **The host "Event page" door** lands on the guest Hub, stuck loading. Where should it go? *(couple P1 #3)*
8. **Guest doors that end in a wall** (Papic guest/pool, find-my-table, "Make your avatar"). Add "Open my invitation"? *(guest P1 #4)*
9. **Dark mode for the host app:** only 38 of 124 couple routes paint dark. Extend it to all? *(couple)*
10. **Admin dangers:** move every danger under one "Account actions ▾" with a confirm. *(admin P1 #7)*

## F · Smaller look rules seen repeatedly (look-only)

- Coloured side stripes: the dress-code Do box, the admin Work list.
- Icon tiles (Part I.2): GCash, Bank and wish-list rows; lock tiles.
- Infinite loops: the "SWIPE UP" nod and `/our-story` / `/alaala` on phones.
- Explainer captions: the 3D room.
- Taps under 44 px: Papic camera ⓘ 16 px, "Make your avatar" 20 px.
- Retired names: `alaala` still says **Patiktok**.
- A promise of a date in copy: `guests/import`.

## G · NEXT, QUEUED (owner, 6 Dec: "start it after every audit is done"): CONSOLIDATION CHECKER

**Start it only when ALL of these have pushed:** the 6 design audits, the links + buttons checker, and the motion-coverage checker. Check with `git ls-remote --heads origin 'audit/*'` plus each report file.

**Owner rule (6 Dec): we design SCREEN TEMPLATES; every user's pages adapt to them.** Never audit page by page per account or event. Judge each template once, with a full, an empty and a failed-read state.

Brief (read-only, cloud, PLAN ONLY):
- For every page and every pop-up, give a verdict: **KEEP · MERGE INTO <page> · DELETE · FORWARD-ONLY** (collapse into one redirect list), with a one-line reason.
- Inputs:
  - `screens.generated.json` (36 redirect stubs, 131 `/dev/*` labs, doorless screens);
  - all 8 audit reports;
  - Ugat doors;
  - the admin pages, which aren't in the screens map.
- Known candidates:
  - public features: `/features/[slug]` against about 11 standalone feature pages;
  - `/tour/*`, `/sample` and `/pa3d` → one "try it" page;
  - pricing, the 13-question quiz and plans → one;
  - `/suppliers` against `/marketplace`;
  - admin double navigation and its 125 pages;
  - couple: 124 routes for about 83 screens (about 8 doors into the website editor);
  - doorless: `/waitlist`, `/onboarding/simple`, `seating/lab`, `studio/setnayan-ai`, `live-studio-control/setup`, `/dashboard/api-keys`;
  - retired names: `/patiktok`, `/pakanta`.
- It also proposes **ONE enforced design system**:
  - a handful of page templates (public · app · admin · guest);
  - shared pieces only: button, pop-up, confirm, error state, press motion;
  - CI guards that block raw hex, `text-[Npx]`, hand-built scrims and off-standard durations;
  so a future redesign is a token or component change.
- Output: `build-sessions/consolidation-audit-2026-12-06/report.md` on branch `audit/consolidation-2026-12-06`, plus a draft PR labelled `do-not-auto-merge`.
- **DELETE and MERGE verdicts go to the owner as decisions.** Nothing is removed in this pass.
