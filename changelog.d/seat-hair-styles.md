### Seat plan 3D · hair: five new men's cuts, a half-up for women and girls, a hair per role

- `lib/seat-plan-look.ts`: men gain Curtain flow, Layered curtains, French crop and Soft lifted fringe (the owner's references) plus Man bun; women gain Pixie and Half-up; girls gain Braided crown and Half-up. `SEAT_ROLE_HAIR` gives each role a research-based default (bride low bun, ninang sleek low bun, bridesmaid and flower girl half-up, groomsman French crop, male guest curtain flow).
- A cut with its own fringe (`SEAT_HAIR_OWN_FRINGE`) wears no Bangs pick: the guest's look sheet hides the Bangs row for it, and `sanitizeSeatLook` stores "None", so there is no double fringe and no dead control.
- `public/seat-plan/carmina-figs.json` rebaked with 7 new hair caps; every existing piece is byte-identical. The corpus bake needs `build-sessions/seat-hair/bake-new-cuts.patch` applied (checked with `git apply --check`).
- Lab: `/dev/seat-plan-3d-lab?view=hair&fig=male|female` draws each style from the front, three-quarters and the back. Shots: `build-sessions/seat-hair/`.
- Guard: `lib/seat-plan-carmina/hair.test.ts` (every hair is drawn from baked caps; role defaults are in their lists; own-fringe cuts wear exactly one fringe).
- Limit: the caps are shells around the skull, so close up they read as sculpted hair, not strands. That is fine at seat-plan distance.

SPEC IMPACT: Adds to the hair list of the approved Carmina seat plan drawing (v8) and sets role defaults. Needs a DECISION_LOG row and the bake patch applied to the corpus prototype `carmina_seat_plan_3d_2026-12-02/bake/`.
