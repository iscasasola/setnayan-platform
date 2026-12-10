# 0002 · Every retired address forwards from one list, answered in the middleware

Status: Accepted (2 Oct 2026); widened 6 Dec 2026 (B4) and 8 Dec 2026 (consolidation Phase 3)
Source: cleanup slice C1, 2 Oct 2026; controller B4, 6 Dec 2026 (consolidation audit § 0 item 4, owner D-R1);
consolidation plan § 3, Phase 3, answered by the owner on 8 Dec 2026.

## Context
Vercel refuses a deploy above 2,048 routes (refused at 2,057 on 2 Oct 2026; a preview failed at 2,051 on 6 Dec 2026).
Retired addresses had been kept alive three ways: stub `page.tsx` files that only called `redirect()`,
`next.config.ts` `redirects()` rules, and middleware maps. A stub page with a dynamic segment and every config rule
each cost routes; the three places also drifted.

## Decision
Every retired address is a row in `apps/web/lib/legacy-redirects.ts`, answered by `middleware.ts` before any session
work. A middleware forward is not a Vercel route. A row keeps exactly what its page or rule did: the same target, the
same visitor keys and the same status (308 for the older rows; 307 for the stub pages moved on 8 Dec, because a page's
`redirect()` answered 307 and admin forwards stay temporary, D-R2). `next.config.ts` keeps only the one temporary admin
row.

## Consequences
- Deleting a page means adding its row; `lib/legacy-redirects.test.ts` fails a new redirect-only page or config rule.
- The moved stubs are proven against what they answered before they went:
  `lib/legacy-redirects.stub-answers.json`, held by `lib/legacy-redirects-moved-stubs.test.ts`.
- A few stubs stay pages on purpose, each with its reason, in `STUB_PAGES_KEPT` (`lib/legacy-redirects.test.ts`).
