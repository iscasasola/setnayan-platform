## 2026-12-05 · fix(seat plan): the faults from Ship's 5 Dec walk of the live seat plan

Owner rulings: DECISION_LOG 2026-12-05 "SEAT PLAN WALK FIXES".

- **A moved table is no longer lost on leaving without Done.** Save's writes are one function (`writeLayoutNow`) that the lock's `beforeRelease` also runs, so in-app navigation, back and a closing tab write the unsaved moves and room size before the lock goes (#8727 did this for held deletes only).
- **+ grows a placed table up to what its shape seats** (ruling 1): `seatCounter` takes the shape's `max`; `updateTableType` accepts a `capacity` for any shape.
- **A VIP table seats the unseated couple first when there is no Sweetheart** (ruling 2): the seater left the couple roles out of every pass, the VIP pass included.
- **The seat count reads the live tables** (a deleted table no longer leaves "10 seats for 6").
- **The Add box ghost draws the chosen shape**; **a new table is drawn at the press** and settles when saved (a failed save takes it away with the not-saved line).
- Small: one table name in the "added" toast and the People sheet; "placed by you" from the press; "More shapes…" opens in place; a search finds a guest already at this table; the Room line says the size once; saved tables paint in place on load; no scale bar on the counts line in Guests.

SPEC IMPACT: None (implements the owner's 5 Dec rulings already in the corpus DECISION_LOG).
