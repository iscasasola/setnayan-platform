## 2026-12-09 · docs(booking fee): drawing and plan for a simpler booking fee

A drawing and a plan for the owner. No product code, no price change, no migration.

Owner's ask (via the controller, 9 Dec): is the booking fee the simplest it can be, is it worth enough to a supplier that they book inside Setnayan, and what does paying it unlock?

- **Where:** `build-sessions/booking-fee-simpler-2026-12-09/` (`index.html`, `PLAN.md`, `src/`).
- **Now, read from code:** the rate, when the fee is made, how it is paid, the gate, the test-run waiver, the words, and every place the fee is seen, each with its file and symbol. Five presses on four screens from the supplier's yes to a payment page (Maya on); eight when Maya is off.
- **What a supplier booked here gets,** from the code: each item marked shipped, built but off, or retired.
- **Proposed:** the yes lands on the pay page (two presses, two screens); one sentence about the fee at the yes with the rule behind ⓘ; words that follow the route that is on; a locked event that says what is left and what opens; one panel, "What booking here gets you", built on the owner's seven points of 20 Sep (`lib/event-access-stage.ts`), only from what is live in production.
- **Six owner decisions with a recommendation each** (`PLAN.md` § 5): the rate, the minimum, who pays, when it is due, how it is paid and where the yes lands, and a paid fee on a booking that never happens. No price change is recommended.
- **Second pass, same day** (the owner said the panel missed things): re-mapped from every caller of the fee gate. Added crew passes, the Papic camera (live, not off as first mapped), the event's album in the portfolio, photos on the shop page, the album in the couple's story, and the story credit; each marked fee, booked or plan.
- **Third pass:** the panel follows the owner's seven points in his order and words. Checked: a paid fee still writes portfolio credits in code, though the 24 Nov ruling retired that pool.
- **New owner direction, 9 Dec ("bookings, not booking fees, lift the card"):** a plan section (`PLAN.md` § 4b) and three frames for how registered bookings become a ranking key in Find, category search and Explore; how a booking from outside becomes a registered one; the supplier-facing line; seven anti-gaming rules. Three more owner questions (7 to 9).
- **Found, not fixed** (`PLAN.md` § 7): supplier words still describe the backup route while Maya is on; two pairs of rulings disagree.

SPEC IMPACT: None from this drawing PR. The build PR writes DECISION_LOG rows first for whatever the owner rules on questions 2, 4, 5 and 6.
