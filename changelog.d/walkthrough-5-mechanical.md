## 2026-12-01 · fix: walkthrough 5, the mechanical ones (settings ✕, card-maker ✕, Today tab, desktop title, Papic dead end, Budget words, supplier veil)

The green (mechanical) issues from Walkthrough 5 (1 Dec 2026). The purple ones wait for drawings.

- **C1 · Event settings.**
  - ✕ closes it for good. The page's `?settings=1` prop outlived the close, so a later render or a remount (a resize) opened it again. The address now decides (`addressAsksForSettings`).
  - "Apply 2 changes" was a real Event Hub draft: a Logo Maker logo from 28 Sep that was never applied. It was counted as two changes (the drawing and its design). One logo is now one change (`hubDraftCountedChanges`).
  - The sheet loads as a Ghost of its rows (`FoldRowsSkeleton`), not the line "Opening your event's details…".
- **S1 · Service card editor ✕ (1440).** The panel closed by state while the Sheet's history entry was still on top. `RiseRoute` read that as a tab re-tap and stepped back twice, the Sheet stepped back once more, and the moves cancelled out. ✕ now steps back through the Sheet's entry, as the phone's ✕ already did (`ShopDoorPanel`).
- **C2 · Today tab.** Today lights the service pages (`/studio/…`), so a visit to Event services became Today's "last view". A tab can now name pages it lights but never keeps (`forgets`). Today forgets `/studio`.
- **C3 · Desktop event Today.** From 1280 the cover card is `relative` but kept its sticky `top: calc(… − band + 52px)`, which lifted it 62 px under the top bar. `xl:top-0`.
- **G1 · Papic camera blocked.** The card adds "Back to the event" (the camera's own ✕ door) and short iPhone and Android steps. The Android line is hidden in the iPhone app. "Add credits" leaves whenever the camera has stopped (blocked, or turned off by the host).
- **C5 · Budget headline.** When nothing is dated but money is owed, it says "₱13,400 still owed · no payment dates set", never "Nothing to settle" (`budgetPaysHeadline`, using the card's own `owingPhp`).
- **S2 · Supplier console loading.** No brand veil ("Opening your dashboard ••• DASHBOARD") on console moves: the destination's Ghost is the loading state. Chats drew its skeleton twice because the `client` slot borrowed it; the slot now loads as nothing (`messages/@client/loading.tsx`, like Clients).
- **Tour Skip confetti:** already fixed on main by #8594 (Skip closes). Nothing more here.
- **Guards:** `lib/walkthrough-5-mechanical-fixes.test.ts`, plus new cases in `every-tab-keeps-its-last-view.test.ts` (§ 5), `the-budget-card-counts-the-list.test.ts` and `the-home-leads-with-one-next.test.ts`.
- No migration. No new server action. No email.

SPEC IMPACT: None. These are fixes to shipped, already-drawn screens.
