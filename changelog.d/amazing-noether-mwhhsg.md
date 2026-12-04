## 2026-12-01 · feat(guests): the simpler Guests tab — "Needs you" first, Guests · Seats on the top row, Map in Show & sort, March in ⚙

The owner approved the simpler event dashboard on 1 Dec ("Approve it", DECISION_LOG "SIMPLER EVENT DASHBOARD DRAWING APPROVED", answers row ec4181db). Drawing: specs `prototypes/event_dashboard_simpler_2026-12-01/index.html`, frames G1–G4. Brief: `EVENT_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § 3.2. This is the Guests part of the four-builder batch. It is built on the shipped screen (`guests/_components/guests-screen.tsx`).

- **Top row:** the `View ▾` picker is gone. The row names the place as two words, **Guests · Seats** (the shipped `PillSelector`). Seats is there only where the event seats anyone (owner's answer 3). An event that seats nobody reads just "Guests" (G4). March is named on the row only while it is open. The one row, ☑ Select, ⓘ and ⚙ stand (2026-10-30).
- **"Needs you" group** on top of the list, made only of the Show filters the list already has:
  - To invite (`toinvite`), with "Send N invites" on its head (it leaves the count line);
  - No reply (`none`, for guests already sent one, so nobody is drawn twice), with **Nudge**: the one send run on just them;
  - Asking to join, only when someone is waiting; it opens the requests in place.
  - Each head shows three names; "See all" is the filter itself. A name opens the guest's card. The group hides when all three are empty, and under a search, a filter, Select or the requests view.
- **Show & sort:** a new "Look: List · Map" row. The thumb row's List / Map round is gone (🔍 · sliders). The Map's own round lists List · Map as its way back. Seats keeps its List · 2D · 3D round.
- **Guests ⚙:** a "Plan the day" cluster on top with **March › Open**, only where the event has a march. It closes the sheet and opens the shipped March, full screen, unchanged.
- **Every view still opens** and every old address still forwards (`?gview=map|seats|march`, `?gview=walk`, `?view=march`).
- **Guards:**
  - new `guests/needs-you-is-made-of-filters.test.ts`;
  - `guests/the-view-menu-is-places-and-looks.test.ts` renamed and re-aimed to `guests/the-top-row-is-guests-and-seats.test.ts`;
  - re-aimed to the approved row: `guests-top-row-and-full-screen`, `the-pinned-row-is-one-row`, `r4-seats-march-forwards`, `show-and-sort-is-one-button`, `a-search-that-adds-shows-add`, `a-pair-walks-as-one-line`, `the-list-filters-by-invited-part`, `the-run-counts-only-who-is-left`, `the-march-is-reachable-on-a-phone`.
- No migration. No new server action. No price, no email.

SPEC IMPACT: None. It builds the APPROVED drawing (DECISION_LOG 2026-12-01 "SIMPLER EVENT DASHBOARD DRAWING APPROVED"; it already retires the 2026-10-29 Guests view picker and the `View ▾` part of 2026-10-30).
