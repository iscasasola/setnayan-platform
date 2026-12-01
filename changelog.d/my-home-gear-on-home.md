## 2026-12-02 · fix(my-home): Home's ⚙ opens ⚙ My Home (Q6), not the old account sheet

The batch's parts merged with builder C's ⚙ My Home sheet unreachable: Home (`/dashboard`, the Yours list) still
mounted the shipped account sheet in its ⚙ slot, and C's sheet only rendered on `?seg=events|shop`, which part A
forwards to the list. Home now reads the handle (`readHomeHandle`) in its one batched wait and puts `HomeGearSheet`
(Profile · Public page · Shops · Your story) in the Yours list's ⚙ slot, beside Show & sort, where the drawing's
frames 1 and 4 place it. The once-only "We made @handle from your name" line, which that read stamps seen, is said on
the face under the name line. Guards: `unihome-is-the-drawing.test.ts` 4 re-aimed to C's sheet; the address guard in
`the-ipad-and-layout-polish-holds.test.ts` 3 cuts out the once-only line before looking for the address.

SPEC IMPACT: None (implements DECISION_LOG 2026-12-02 "MY HOME SIMPLER: YES TO ALL 10" answer 6 and "MY HOME SIMPLER DRAWING APPROVED").
