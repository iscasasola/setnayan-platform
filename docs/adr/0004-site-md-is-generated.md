# 0004 · `SITE.md` is generated from the page files and the redirect list

Status: Accepted (8 Dec 2026)
Source: consolidation plan, `build-sessions/consolidation-final-2026-12-08/PLAN.md` § 3, Phase 3: *"`SITE.md`:
Generated, from the page files plus the redirect list. It is never hand-edited."*

## Context
The 6 Dec audit kept a hand-made `SITE.draft.md`. Its own summary and its table disagreed within a day.

## Decision
`SITE.md` is written by `apps/web/scripts/gen-site-md.ts` from `apps/web/app/**/page.tsx`, the one redirect list, the
admin merged-page forwards and `next.config.ts`. Each forward's target is computed by the same function the middleware
calls. `apps/web/lib/site-md-is-fresh.test.ts` (and `pnpm site:check`) fail when the file is stale.

## Consequences
A PR that adds, moves or removes a page or a forward runs `pnpm --filter @setnayan/web site:gen` and commits
`SITE.md`. The Phase 4 `site-row` guard builds on this file.
