## 2026-12-06 · fix(supplier): every supplier screen tells full, empty and couldn't-read apart

Controller A4. These are the supplier console screens that set one (`reads-are-honest.test.ts`) and set two had not reached. A refused read on each one could render as an absence, a zero or a lock.

- **Day console** (`on-the-day/live/[eventId]`): a refused grant, granting-shop or event-brief read shows the day's "couldn't read" screen with Try again. Before, a refused grant sent a crew member to the shop-papers page, and a refused brief drew a headcount the console never read.
- **Bookings list:** a refused last-message read says "Couldn't read the last message." on each row, not "No messages yet."
- **Voice match:** a refused plan or voice read is said. Before, a paying shop saw the upgrade pitch, or the house voice that a Save would write over their own.
- **Plan screen, How to pay:** a refused order read says "We couldn't read the amount for this order".
- **Moodboard library:** a refused plan or colour-tag read throws to the dashboard's error screen (Try again). It no longer states the Free cap, or offers to tag colours again.
- **Thread page:** a refused event read draws no date-demand line and dates nothing, instead of counting "none".
- **Recommendations:** the taxonomy refusal is bound where it is read.
- **Live reviews:** a refused refresh keeps the reviews already on screen.
- **Calendar `.ics`:** a refused brief writes the whole timeline.
- **Guard:** `app/vendor-dashboard/set-three-reads-are-honest.test.ts` (rules 1 and 2, as in sets one and two).

`subscription/specialized-tools-purchase.ts` is a purchase flow, where failing closed is correct, so it is out of scope like `actions.ts`.

SPEC IMPACT: None. This applies the honest-read rule (CLAUDE.md § 5 rule 4).
