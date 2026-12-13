## 2026-12-10 · fix(press): an icon-only ActionButton presses at 44 × 44 (cloud brief 5)

A live walk at 375 measured icon-only ActionButtons (the settings cog, Select, Minimize, Close) pressing 40 wide. The shared `.ab::after` press reached 46 only in height. Now an icon-only `.ab` also reaches 46 across (`.sn-hit-2d`'s reach), and the 40-px circle it paints does not change.

- **Not in a `useFitRow` row.** The fit pass marks each button `data-fit-seen` before it measures, and the halo skips a seen button. A sideways bleed there would add to the row's `scrollWidth` and strip words the row has room for.
- **Not in a group whose buttons sit < 4 px apart.** `[data-press-tight]` keeps the halo vertical: the chat composer's tools row (2 px) and the mood board's ＋ beside the last colour (0 px). The seat plan's zoom pill (three touching buttons) is named in the same rule, because its file is in a local builder's scope.
- **Guards:**
  - `tests/e2e/an-icon-only-button-presses-at-44.spec.ts` runs the walk's `tapTargetsProbe()` and `elementFromPoint` on the shipped stylesheet, without a server. It fails at 40×46 on the old CSS.
  - `lib/an-icon-only-button-presses-at-44.test.ts` holds the source side.

SPEC IMPACT: None (the house 44-px press rule, already written; no new ruling).
