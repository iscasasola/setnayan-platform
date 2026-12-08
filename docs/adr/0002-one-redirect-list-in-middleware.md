# 0002 · Every retired address forwards from one list, answered in the middleware

Status: Accepted (2 Oct 2026); widened 6 Dec 2026 (B4)
Source: cleanup slice C1, 2 Oct 2026; controller B4, 6 Dec 2026 (consolidation audit § 0 item 4, owner D-R1).

## Context
Vercel refuses a deploy above 2,048 routes (refused at 2,057 on 2 Oct 2026; a preview failed at 2,051 on 6 Dec 2026).
Retired addresses had been kept alive three ways: stub `page.tsx` files that only called `redirect()`,
`next.config.ts` `redirects()` rules, and middleware maps. A stub page with a dynamic segment and every config rule
each cost routes; the three places also drifted.

## Decision
Every retired address is a row in `apps/web/lib/legacy-redirects.ts`, answered by `middleware.ts` before any session
work. A middleware forward is not a Vercel route. A row keeps what its page or rule did: the same target and the same
visitor keys. `next.config.ts` keeps only the one temporary admin row (D-R2).

## Consequences
- Deleting a page means adding its row; `lib/legacy-redirects.test.ts` fails a new redirect-only page or config rule.
- A few stubs stay pages on purpose, each with its reason, in `STUB_PAGES_KEPT` (`lib/legacy-redirects.test.ts`).
- Admin and the supplier console still hold stub pages; consolidation Phase 3 moves them.
