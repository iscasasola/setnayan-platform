## 2026-12-06 · fix(guests): "Claire is editing Guests" sits under the pinned row, and the row stays pressable

The owner's phone, 6 Dec ("Notification issue again"): the one-editor-per-part bar was drawn by `PartEditGate` above the Guests screen. Guests pins its top row FIXED under the shell bar and keeps its height with a holder, so the row drew over the bar and its Take over, and the holder left an empty gap. This is the same shape as the reply notice fixed on 2 Dec. The row also sat inside the inert, faded body, so Guests ▾ · ⓘ · ⚙ were dead while someone else held the list.

- **The bar's seat:** Guests draws `data-part-edit-bar-slot` after `data-guests-stick-hold`, beside its own notice slot. The gate portals the bar there. A part with no seat (Schedule, Mood Board) keeps the bar above its body.
- **Read-only around what stays free:** the gate no longer sets `inert` on its whole body. `read-only-around.ts` marks every branch around `data-part-edit-free` pieces (Guests' pinned row and the bar's seat). With no free piece it marks the body whole, as before. The opacity now follows the `data-part-edit-readonly` mark.
- **New guard:** `app/_components/part-edit/the-lock-bar-sits-under-the-pinned-row.test.ts`. Sabotages seen red: free marker dropped from the holder; the walker marking a free piece.
- No migration, no server action, no new words.

SPEC IMPACT: None. A fix to the approved desktop split view + one editor per part drawing (`prototypes/desktop_split_view_2026-11-21/desktop_split_view_v2_fable.html`).
