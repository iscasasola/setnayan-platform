## 2026-12-08 · fix(seats 2D): the guest's own seat page gets the real room, and one stacked pair can't shrink the map

Review of #8873: `your-seat.tsx` drew its 2D-only seat picture and the faint not-seated map without `room`, so the guest saw the squashed 4:3 map the couple's preview no longer shows. And `wayScale` let one pair of tables already overlapping in a saved plan drive the factor to 0, drawing every other table at 0 px; such pairs are now skipped. Both pinned by tests that fail on the old code.

SPEC IMPACT: None
