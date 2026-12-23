## 2026-12-23 · feat(admin): the Articles desk, part 4: write and edit Setnayan's own articles

- Catalogue › Articles › All articles gets **Write an article**, and **Edit** on Setnayan's own (owner 8 Dec 2026): title, words, space, tags, and the day and time it shows, in Manila time. No date shows it at once. A time already past is refused.
- An article dated ahead reads "Shows Dec 26" on the desk and is readable by nobody until then. Once public, its date is fixed, and an edit says **"Updated 23 Dec"** beside the date on the article.
- People's posts can't be edited: the write itself asks for one of Setnayan's own. Two people can't overwrite each other, pressing Save twice posts once, and what an article said before is kept in the Admin log.
- The words are plain writing: an empty line starts a paragraph, and a setnayan.com link becomes a card. No headings, because Articles draws none.
- Needs migration `20271392599322` (part 3).
- Guard: `lib/articles-desk.test.ts` (9), `tests/db/articles-desk.db.test.ts` (4).

SPEC IMPACT: None. Builds the approved drawing (DECISION_LOG 8 Dec 2026, "ADMIN ARTICLES DESK"). Its Facebook line is left out: Facebook work is on hold.
