## 2026-12-05 · content(help, articles): answers come first — help and Journal posts restructured for long questions 

Google's AI Mode splits a long question into many searches and builds one answer from passages across sites; Google's
own guide asks for ordinary good writing (clear headings, first-hand content, accurate facts). So the help answers and
Journal posts change **structure, not facts**:

- Each section opens with the direct answer in one or two sentences, then the detail.
- A heading becomes the question a host or guest types, where that reads naturally.
- The obvious follow-up is answered on the same page, only with what ships (read from the code that does it).
- A Journal post's closing link points at the live feature page instead of `/signup`.

**Scope.** All 314 help answers were read; about 75 changed (titles became questions, answers moved first, follow-ups
split out) and the rest already led with a direct answer under a question title. All 91 imported Journal posts and the
13 December feature posts were restructured; every `/signup` link now lands on a live `/features/…` page or article.

**False answers fixed on the way (each checked in code):** `rsvp-from-link` (the reply-by date closes nothing),
`send-invitations-one-by-one` (only "Sent" marks a guest), `guest-camera-not-open` (the guest's photo share is 0),
`supplier-upgrade-plan` (supplier plans are monthly only), and the Papic answers that promised face matching
(`what-is-papic`, `share-wedding-photos-with-guests-automatically`, `how-papic-tagging-works`, `add-your-face`,
`photos-of-you`, `papic-guest-camera`, `papic-crew-how-to-shoot`, `photo-wall`, `find-your-table`, `meal-preference`):
photos reach a guest by a tag, not automatically.

**How the posts ship.** Both migrations that carry them are applied, so a change is a NEW UPDATE migration
(`20271378568432_journal_posts_answer_the_question_first.sql`): imported posts list their edits in
`lib/blog-batches/edits-after-import-2026-12-05.ts`; the December posts gain the same route —
`DECEMBER_EDITS_AFTER_APPLY` (`lib/articles-december-2026-edits.ts`), `decemberArticlesSql(articles, textOf)`, and
`lib/articles-december-2026.test.ts` now undoes the edits before comparing with the applied file (1) and proves the
new migration carries them (1b). `HELP_LASTMOD` → 2026-12-05.

SPEC IMPACT: None — wording and structure only; no product fact, price or rule changes.
