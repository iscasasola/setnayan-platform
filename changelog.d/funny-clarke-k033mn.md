## 2026-12-05 · feat(spaces): a venue reads its floor plan into Spaces

The owner approved the drawing on 5 Dec ("Approve as drawn"; DECISION_LOG 2026-12-05 "VENUES READ A FLOOR PLAN INTO SPACES"). Drawing: specs `prototypes/venue_blueprint_upload_2026-12-05/index.html` + `PLAN.md`.

- `lib/floor-plan-read.ts` (pure, with `floor-plan-read.test.ts`): the prompt, the parser, door snap to left · middle · right, the clash finder, one-length scale maths, the readiness rule and the honest words. A size that could not be read is never guessed.

SPEC IMPACT: None. It builds the approved drawing; no migration.
