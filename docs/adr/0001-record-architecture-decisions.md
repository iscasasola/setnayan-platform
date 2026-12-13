# 0001 · Record architecture decisions here

Status: Accepted (8 Dec 2026)
Source: consolidation plan, `build-sessions/consolidation-final-2026-12-08/PLAN.md` § 3, Phase 3 ("the six files"),
answered by the owner on 8 Dec 2026 (DECISION_LOG "CONSOLIDATION PLAN — 34 QUESTIONS ANSWERED").

## Context
Why the code is shaped as it is was spread across `CLAUDE.md`, `docs/HISTORY.md`, file headers and PR bodies. A
builder who could not find the reason re-argued it or undid it.

## Decision
Each decision that shapes how the code is built gets one short record in `docs/adr/`, with its source. Product
decisions stay in the corpus `DECISION_LOG.md`.

## Consequences
A record is the place to point a reviewer to. It never replaces the guard test that holds the decision in code.
