## 2026-12-23 · feat(articles): the posting limit defaults to 3 posts a day

Owner decision, 23 Dec 2026: "yes to all" (Articles posting limit: 3 posts per shop per 1440 minutes).

- **Migration** `supabase/migrations/20271391366874_articles_post_limit_default_three_a_day.sql` (applied by the deploy pipeline only):
  - fills `platform_settings.articles_posts_per_window` = 3 and `articles_limit_window_minutes` = 1440 where either is still unset; a number the admin already typed is kept;
  - sets the two columns' defaults to 3 and 1440.
- **Admin › Business** still edits both numbers, as before. Blanking a field still pauses posting (fails closed).
- **Unchanged:** the trigger and its rule (counted per posting account, by `published_at`), replies (unlimited), the five-minute edit window. No price, fee or legal text.
- **Guards:** `tests/db/articles-honest-anonymous-comments.db.test.ts` test 6 now expects the migrated row to be 3 / 1440; new test 6b re-applies the migration and checks it never overwrites the admin's numbers and fills them again when blanked.
- **Server actions:** no new export. No email.

SPEC IMPACT: DECISION_LOG 2026-12-23 row (owner "yes to all").
