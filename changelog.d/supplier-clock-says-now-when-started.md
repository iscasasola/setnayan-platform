## 2026-12-29 · fix(supplier): the live Hub's clock says "Now" only once a part has been started

Found by the whole-event walk. The clock said "Now" as soon as a part's planned time came, so on a late day the supplier read "Now · Ceremony" while the couple's Schedule said "Not started yet".

- A started part reads "Now", with the next part and its countdown under it.
- A part past its time that nobody started reads "Due to start".
- One rule, `floorClockWords` (`lib/vendor-dayof-countdown.ts`). The walk now checks the clock before and after the couple starts the ceremony.

SPEC IMPACT: DECISION_LOG row (the supplier's clock follows the started part, as the couple's Schedule does).
