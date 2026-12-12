# 0003 · This repo holds the master copy of the design rules and tokens

Status: Accepted (6 Dec 2026)
Source: corpus DECISION_LOG, 6 Dec 2026, "CONTROLLER — OPEN DECISIONS ANSWERED ON THE OWNER'S WORD", ruling 3:
*"This repo becomes the MASTER copy of the design rules (`DESIGN.md` + tokens), with the specs file pointing to it."*

## Context
Design values sat in three places that could disagree: the corpus standards, `CLAUDE.md` § 3 and `globals.css`. The
6 Dec drawing session found 11 places where they did.

## Decision
`DESIGN.md` and `design/design-tokens.json` (W3C DTCG) are the master. `globals.css` runs the values. The corpus design
standards point here; where they disagree with `DESIGN.md`, `DESIGN.md` wins and the corpus file is fixed.

## Consequences
- The 11 disagreements are listed in `DESIGN.md`: settled where a written ruling decides them, otherwise left to the
  controller with the default in use.
- Generating `globals.css` from the tokens file is a later step (consolidation Phase 5). Until then the tokens file
  mirrors `globals.css`, and marks where a ruling is ahead of the code.
