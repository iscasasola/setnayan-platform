## 2026-12-05 · content(help, articles): answers come first — help and Journal posts restructured for long questions (sample)

Google's AI Mode splits a long question into many searches and builds one answer from passages across sites; Google's
own guide asks for ordinary good writing (clear headings, first-hand content, accurate facts). So the help answers and
Journal posts change **structure, not facts**:

- Each section opens with the direct answer in one or two sentences, then the detail.
- A heading becomes the question a host or guest types, where that reads naturally.
- The obvious follow-up is answered on the same page, only with what ships (read from the code that does it).
- A Journal post's closing link points at the live feature page instead of `/signup`.

**Sample (awaiting the owner's OK on the voice):** help `rsvp-from-link` (also fixes a stale line: the reply-by date
closes nothing, the couple sets when replies close), `how-papic-works` (drops "each guest can find the photos they're
in": face matching is not running in production), `plan-a-debut-christening-or-other-event`; Journal
`how-to-handle-wedding-rsvps` and `wedding-seating-plan-guide-philippines`. The Journal edits ship the established way
for posts already in production: source + `lib/blog-batches/edits-after-import-2026-12-05.ts` + a new UPDATE
migration (`20271378568432_journal_posts_answer_the_question_first.sql`). `HELP_LASTMOD` → 2026-12-05.

SPEC IMPACT: None — wording and structure only; no product fact, price or rule changes.
