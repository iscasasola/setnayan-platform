## 2026-12-04 · fix(seat plan): a read-only seat plan says why, and a touch tries again

Walkthrough on setnayan.com (Guests › Seats): the plan opened read-only with no Done, no "editing" and no "Add people" in the table sheet, and nothing said why; only a reload got out. When the editing lock could not be reached (or was refused), the lock settled on view-only with no reason, the steps' status line said nothing, a touch only repeated "try again in a moment", and a People-step table tap never asked for the lock.

- `useSeatingLock` now reports why it is view-only: `held` (someone else is editing), `failed` (the lock could not be reached) or `denied` (this account may only view).
- The steps' status line says it: "· Ana is editing", "· couldn’t open for editing — tap the plan to try again", or "· view only" (`seatLockWords`).
- After a failed open, a touch asks for the lock again. Opening a table's sheet in People counts as a touch.
- The hook's comment about a "Retry editing" control that never existed is corrected.

Held by `a-view-only-plan-says-why.test.ts`.

SPEC IMPACT: None
