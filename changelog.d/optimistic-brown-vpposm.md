## 2026-12-10 · fix(design): picked tabs go white; "Web V1" leaves the poster card

Owner, 10 Dec 2026 (DECISION_LOG "ONE ORANGE PER SCREEN"): *"too many similar colored buttons. hard to differenatiate
from each other."* The accent fill is the one main button on a screen and nothing else.

- Every pill selector's picked choice, and the thumb that slides under it, is now a white thumb (the card surface;
  the raised surface in dark) with the first ink in semibold and a small lift, on the same grey track. Guests | Seats,
  List | 2D | 3D, Room | Tables | People, the schedule views, the chat tabs and every other `PillSelector` /
  `pillSegClass` track follow. The slide, the bounce, the pulse and the first paint are unchanged.
- Lit chips, a picked calendar day and the ticker's pill keep the accent (`PILL_ON_CLASS` is untouched).
- The Maker's Stages tools and Phases still paint their own accent faces (`lib/maker-stage-room.ts`, held by the local
  Maker builder); one stylesheet rule keeps their thumb in the accent so their words never sit on white, until they move.
- The "Web V1" pill is gone from the Event services poster card, as it left Live Watch (Q36).
- New guard `lib/a-picked-pill-is-not-the-accent.test.ts`; `untrue-lines-stay-gone` holds the poster card.

SPEC IMPACT: The ruling is DECISION_LOG "ONE ORANGE PER SCREEN" (10 Dec 2026). `BACKGROUND_SOURCES_AMEND_2026-10-08_fable.md`
§ 2.E and `INTERACTION_RULES.md` still say the picked pill is the terracotta and need re-typing (this cloud session cannot
reach the specs corpus; left to the controller).
