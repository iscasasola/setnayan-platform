## 2026-12-23 · chore(articles): a second lock on articles dated ahead, and the day one was edited

- Migration `20271392599322`. The older public read of `creator_chapters` now asks for the date and for a take-down itself. Nothing was readable early before this: the `users` table's own rules kept that read shut. This makes it hold without them.
- `creator_chapters.edited_at`: when the team last edited one of Setnayan's own articles, for the "Updated" line (Articles desk, part 4). A CHECK keeps it empty on people's posts.
- The service role's right to ask which shop a text names is now stated outright.
- Guard: `tests/db/articles-never-early.db.test.ts`.

SPEC IMPACT: None. Builds the approved Articles desk (DECISION_LOG 8 Dec 2026).

The exposure baseline gains `creator_chapters.edited_at` (readers see "Updated") and records the narrower policy.
