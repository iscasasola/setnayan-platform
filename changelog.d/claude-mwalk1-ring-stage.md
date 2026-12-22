## 2026-12-22 · fix(makers): the Jewellery Maker's view chips and corner mark keep their own size

- **Front · Side · On the hand are small chips again,** top-right of the preview. The ring and jewellery designers borrow the Cake Maker's stage, whose `.stage > *` makes every child full height, so the chips stood as three tall pillars over the ring and the "made with Setnayan" mark was a white column down the left — on a phone and on a computer.
- The ring stage now keeps its chips and its corner mark their own height, the way the Shoe Maker already does.

Guard: `lib/the-jewellery-stage-keeps-its-chips-small.test.ts` (sabotage-checked).

SPEC IMPACT: None — a layout bug.
