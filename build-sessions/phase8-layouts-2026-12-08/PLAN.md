# Phase 8 · build plan for the eight missing layouts · 8 Dec 2026 · PLAN · APPROVED 8 Dec 2026

> Plan only. No app code is touched by this folder. Fable drew; Opus builds.
> The order is the consolidation plan's (PR #8867, § 3 "Phase 8"): **supplier → payments and receipts → host → guest**.
> Public and admin wait (owner, 8 Dec).
> **APPROVED, owner 8 Dec 2026, verbatim: "yes to all even your 37,44,47".** All 49 questions are answered as recommended on
> `index.html`; every recommendation stands as the decision. The three owner-only calls: **37** remove the Live Watch "no refunds …
> Papic credits" line; **44** remove the vinyl floor-sticker line from the retired Video booth page; **47** until a perk is named,
> Refer a couple's words say only what happened ("Booked their first service"), never "perk". Specs `DECISION_LOG.md` row
> 2026-12-08 "Phase 8 layouts, all 49 owner answers". Batches still wait on the PRs named below (#8843, #8866, #8863).
> **Build started 12 Dec 2026 (owner).** This drawing PR is never merged.
> "Question n" below means the numbered list on `index.html` (the same numbers as the PR and the hand-over).

## The boards

| # | Board | Owner questions |
|---|---|---|
| 1 | `layout-chat-thread.html` | 1–7 |
| 2 | `layout-shop-editor.html` | 8–13 |
| 3 | `layout-start-flow.html` | 14–19 |
| 4 | `layout-sample-event.html` | 20–25 |
| 5 | `layout-photo-gallery.html` | 26–32 |
| 6 | `layout-lock-card.html` | 33–44 |
| 7 | `layout-qr-share-card.html` | 45–49 |
| 8 | `layout-home-dashboard.html` | none |

## Batches, in order

Each batch is one builder with one scope. A screen moves once: it is listed in one batch only.

### Supplier 1 · the small, already-shaped screens

| Screen | Board | What the build does |
|---|---|---|
| `/vendor-dashboard` (Today) | 8 | Nothing. Drawn as shipped. |
| `/vendor-dashboard/shop` (the tab's face) | 8 | Its own Ghost loading file; so does Shop › Business. |
| `/vendor-dashboard/invite` | 7 | Already on `QrCard`. A bare visit forwards to My QRs › Shortlist. |
| `/vendor-dashboard/shop/qrs/[code]` | 7 | Already on `QrCard`. The matching Ghost only. |
| `/open-shop`, `/open-shop/logo` | 3 | The Ghost loading and the failed state. Steps stay two unless question 18 says otherwise. |

Blocks: none for Today, Shop and the QR pages. `/open-shop` waits on **question 18**.

### Supplier 2 · the merges

| Screen | Board | What the build does |
|---|---|---|
| `/vendor-dashboard/shop` + `/website` + `/profile` (and the two risen copies) | 2 | One editor behind the Shop tab. The two old addresses forward; every `#anchor` keeps landing. |
| `/vendor-dashboard/collections`, `/collections/albums`, `/services/their-work` | 5 | One albums list on the gallery grid; "their work" forwards into it. |
| `/vendor-dashboard/moodboard-library` | 5 | Grid and Ghost only. Its tag editor stays its own sheet. |
| `/vendor-dashboard/clients/[eventId]/challenge-photos` | 5 | Gains the house viewer. |
| `/vendor-dashboard/clients/[eventId]` | 1 | Stays chat-home (question 1). Folds only inside Details and Book & Budget. |
| `/vendor-dashboard/messages/[threadId]` | 1 | **Built last of all** (plan question 30). Tokens, the failed state, one list. |

Blocks:
- The shop editor waits on **questions 8–13** (the way of saving decides the whole build) and on PRs **#8843** (supplier panels) and **#8866** (Branches) merging: they touch the same files.
- The albums merge waits on **question 26** and on the parity check the plan asks for (plan question 9).
- The word "Supplier Plus" in a server refusal in the shop page actions is wrong (the plan is Plus). Fix it in this batch.
- Chat is last: it waits for every other batch, and for **questions 1–7**.

### Payments and receipts · the lock card

| Screen | Board | What the build does |
|---|---|---|
| `/dashboard/[eventId]/studio/live-studio-control` | 6 | The 16 Nov card, as drawn. One filled button. |
| `/dashboard/[eventId]/studio/about/[addon]` | 6 | Every sold add-on on the same card. |
| `/dashboard/[eventId]/apple-pro` | 6 | The same card; the price is Apple's. |
| `/vendor-dashboard/shop/store/[shelf]/[item]` | 6 | The same card in supplier colours. |
| `/panood/control/[eventId]` | 6 | Only the End confirm and the status words. Not one of the eight. |

Off this layout: `/dashboard/[eventId]/alaala` (question 40). Never redrawn: Music Maker and the Video booth pages (retired; kept as shipped for events that own them).

Blocks:
- **Questions 33–44.** Four of them touch money or a promise and must be answered before any code: one way to buy (34), the refund line (37), the plan the Apple unlock grants (39), and the retired sticker promise (44).
- Every price on the card is read from the catalog. A failed read shows "Couldn't read", never ₱0 or "Free".
- The checkout door of every plan is held by `every-plan-has-a-checkout-door.test.ts`. The build must keep it green.

### Host 1 · the ways in

| Screen | Board | What the build does |
|---|---|---|
| `/start`, `/dashboard/create-event` | 3 | The type picker, unchanged; "Who is it for?" asked once. |
| `/onboarding/[type]`, `/onboarding/wedding`, `/onboarding/simple` | 3 | One creator on the shipped step frame. The other two forward into it. |
| `/dashboard/[eventId]/guests/invite` | 7 | Moves onto `QrCard`. Gains Share and the full-screen plate. |
| `/dashboard/[eventId]/event-qr`, `/studio/papic/crew` | 7 | Onto `QrCard`. One join-link builder for both. |
| `/dashboard/[eventId]/refer` | 7 | Link-only variant. Behind the referral switch. |

Blocks:
- The start flow is **blocked on PR #8863** (the guided first login) merging; it rewrites the same files and its run is the base of the one creator. Then **questions 14–17 and 19**.
- The one creator must clean up after a failed second write (two of today's four creators leave an event with no owner), must carry a samahan's `community_id`, and must not break `planNextYearEvent` or `startTheNextCelebration`.
- The QR pages wait on **questions 45–49**. The Refer page's "perk" must be named before its switch goes on (47).
- Found in code: the crew page and the Invite page build the join link two ways. One builder, in this batch.

### Host 2 · Memories

| Screen | Board | What the build does |
|---|---|---|
| `/dashboard/[eventId]/memories` | 5 | Already on the grid. The matching Ghost. Galleries' three extra doors become rows in its ⚙ sheet. |
| `/dashboard/life-flash` | 5 | The story-card variant. Behind the life-story switch. |

Blocks: **questions 27 and 30–32** (where the three doors go; how long originals are kept, read from the plan; "Show more"; Moodboard delete).

### Host 3 · home, the sample's host view, chat

| Screen | Board | What the build does |
|---|---|---|
| `/dashboard`, `/dashboard?hub=1` | 8 | As shipped. A Ghost loading (it loads blank today). |
| `/dashboard/[eventId]` (Today) | 8 | As shipped. Its loading file is redrawn to match the page. |
| The sample's host view (new address under `/sample`) | 4 | The real five tabs fed by the sample, look-only first. |
| `/dashboard/[eventId]/messages/[threadId]`, `/samahan/chat/[threadId]` | 1 | **Built last** (plan question 30). |

Blocks:
- Home and Today wait on PR **#8863** merging; it touches those pages. (#8884 merged on 8 Dec: build on top of it.) Found in code: Home's "coming" count does not use the named headcount reader. Fix it in this batch.
- The sample's host view waits on **questions 20–22** and on sample shops existing (or the one empty line).
- Chat waits for everything else and for **questions 1–7**.

### Guest

| Screen | Board | What the build does |
|---|---|---|
| `/papic/pool` and its risen twin | 5 | Hub theme; a tap opens the photo large with "I'm in this" (question 29). |
| `/sample`, `/sample/hub/[guestKey]` | 4 | The landing gains the hosts' row; the guest view becomes the real hub body. |

Blocks: **question 29**; the sample waits on **questions 20–25**.

### Waits (not in these batches)

- The five tour pages, `/maria-and-jose`, `/papic/try` and `/pa3d/try`: they forward into the sample only after it is updated and switched on (plan questions 14 and 15). Public batch.
- `/admin/catalogue` and the admin demo inquiry thread: admin layouts wait.
- The Samahan community chatroom: stays its own page (question 2).

## One fix that should not wait for a batch

The live tour's wedding date is fixed at 12 December 2026. From next week it describes a wedding in the past. Reading the rolling date is a small fix on its own (question 23).

## What blocks each batch, in one table

| Batch | Waits on the owner | Waits on other work |
|---|---|---|
| Supplier 1 | 18 (`/open-shop` only) | nothing |
| Supplier 2 | 1, 8–13, 26, 28 | #8843, #8866; the albums parity check; chat last |
| Payments and receipts | 33–44 | nothing |
| Host 1 | 14–17, 19, 45–49 | **#8863** |
| Host 2 | 27, 30–32 | nothing |
| Host 3 | 1–7, 20–22 | #8863; sample shops; chat last |
| Guest | 20–25, 29 | the sample switched on |

## What every build in these batches must prove

The house rule (BUILD_RULES § 4, `.claude/rules/design-and-wiring.md` § E): screenshots at 375 in light and in dark and at desktop, side by side with the board named here; every way in walked; the full preflight green except the generated baselines, which the ship controller regenerates.
