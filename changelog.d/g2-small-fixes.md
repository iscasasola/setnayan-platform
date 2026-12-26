## 2026-12-26 · fix: review stars on a narrow phone, E-Gifts words for a helper, a voted removal signs out

- The review page's stars go under a long question when the line is too short, so nothing passes the edge at 360px. The stars stay 44px.
- The E-Gifts page no longer says "your account" and "you add here" to somebody who may not change the ways to give.
- A manager voted off a shop's team is signed out, the same as one taken off by hand. The vote's own row goes with the seat, so the team is asked instead (`lib/team-vote-removal.ts`).
- No migration.
