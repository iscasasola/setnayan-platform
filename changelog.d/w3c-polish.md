## 2026-11-29 · fix(w3c): copy and polish from the 29 Nov walkthrough

- **C12a (owner, 29 Nov):** the guest card's More row says nothing on its right. "Not counted · Passed away · Delete" and the couple's "Can't be removed" are gone; the rows inside More are unchanged.
- **Item 23:** "1 tickets" on Billing. The gift-pack writer has counted through `countNoun` since 27 Nov. A data-only migration rewrites the wording of the three older orders (unpaid, no receipt). Admin Website media ("1 files") and Categories ("all 1 services") are singular at 1.
- **Item 13:** Find's category rows draw their true "· N yours" / "N to decide" at load (`<Count atOnceOnLoad>`, the shared option from main). The count-up started at 0 after hydration and flashed "0 yours"; a save in place still moves the figure.
- **Pass 2 #14:** Supplier contracts draws its title. `PageMasthead` learns `shown`, which draws the one h1 as the screen title.
- **Pass 3:** the supplier's "Not enough shops like yours yet" and "Not enough prices near you yet" graph cards are not drawn with no data. A refused read and "No starting price yet" still are.
- **N6:** Clients has its own loading skeleton. It no longer borrows Today's, and its month carries `#calendar`, where Today's "All dates" lands.
- Not changed, with the reasons in PR #8564: Unihome's test shop (no test-shop marker exists), Studio's Real Stories (still the front door's featuring writer), the Social queue's age (counts failed posts only), and "Marco Testing" (two rows).

Guard: `apps/web/lib/the-w3c-polish-holds.test.ts` (sabotage-checked), plus the existing guest-card, Find-rows and graph-tile tests.

SPEC IMPACT: None. The guest-card drawing `guests_redesign_2026-11-20_fable.html` § 3 still shows More's summary; per the owner's 29 Nov ruling, More's right side is now empty. The drawing needs that note (Fable).
