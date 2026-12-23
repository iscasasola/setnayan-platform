## 2026-12-23 · feat(admin): the Articles desk, part 1: To review and All articles

- Admin › Catalogue › Articles (owner 8 Dec 2026, "Approve all picks"). **To review** shows held comments and posts, and reports on articles and comments, oldest first. They are the same rows as Work › User reports, settled by the same action, so one settled at either door leaves both.
- A held card says which shop is named and whether the account booked that shop on Setnayan. A read that fails says "Couldn't read", never "No".
- **All articles** lists every article with its state (Public, Shows on a date, Held, Taken down), a search, and Show & sort. Any article, and any comment under one, can be taken down with a reason, reported or not, and put back.
- The writer gets the in-app notice both times. Who did it, when and why is kept in the Admin log. A take-down settles every open report on the same article or comment.
- User reports' "Take it down" now runs the same helper (`lib/article-take-down.server.ts`), so the two doors cannot drift.
- What is taken down now also leaves the writer's profile, its share page, the Storytellers shelf and the event page. Those reads did not check it before.
- Nobody's words can be edited here. The desk opens for whoever can open User reports.
- Guard: `lib/articles-desk.test.ts`, `tests/db/articles-desk.db.test.ts`; `lib/the-writer-is-told-once.test.ts` and `lib/articles-are-findable.test.ts` now read the shared helper. Lab: `/dev/admin-articles-lab`.

SPEC IMPACT: None. Builds the approved drawing (DECISION_LOG 8 Dec 2026, "ADMIN ARTICLES DESK").
