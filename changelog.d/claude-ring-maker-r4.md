## 2026-12-21 · feat(makers): Ring Maker sizes, build sheet and quote (RING_MAKER_PLAN R4)

Owner, verbatim: *"make ring maker and other makers live"*.

- **Two more ways to find a ring size**, one screen each: **print a paper sizer** (a strip and a row of circles at true size, with the 5 cm test square of the gown pattern pages; read the number in mm) and **a ring already worn**, matched on the screen after the screen is set with a bank card or ID. All four ways are offered now (measured · sizer · worn ring · not sure yet). Sizes stay in mm; no size system's numbers are invented.
- **The jeweller's build sheet**: on their copy of a ring design card, *Build sheet* prints each piece's profile, width, thickness, inside measurement and size label, finish, metal, setting, stones, the order on the finger, the engraving and a band weight estimate marked "est.", with a side and a top view of each band drawn 1:1. A size not given says "Size to confirm". A4 or US Letter, through the same print path as the gown pattern pages.
- *Make a quote* stays filled in from the design and the jeweller's own prices (R2/R3).
- 🔒 `lib/ring-print.test.ts`.

SPEC IMPACT: RING_MAKER_PLAN_2026-12-12 R4 done. §11.6 (a Philippine size system checked with a jeweller) is answered by letting each jeweller choose their own scale; none is built in.
