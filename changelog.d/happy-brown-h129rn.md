## 2026-12-05 · feat(articles): Stage 1 of Articles like Reddit: honest anonymous comments

People can post and reply on Articles as **Anonymous** (the default) or under their posting name. Readers see "Anonymous 1", "Anonymous 2": one number per person inside a post, and a fresh count in the next post. The account behind an anonymous row is never handed to a reader's session. The server reads those rows itself and sends out no account.

- **A shop speaks as the shop.** A supplier account has no Anonymous choice, and the database refuses one.
- **An anonymous comment that names a supplier is held** (its name, or its setnayan.com link). Only its writer sees it, with the reason and "Show it now with my posting name". It files one report on Admin › User reports, where "Show it" lifts the hold. It never feeds a supplier's reviews, badges or trust; `anonymous-comments-never-feed-supplier-trust.test.ts` holds that.
- **Admin › User reports** shows the account behind an anonymous held or reported row, for moderation only.
- **Rate limit.** Three new `platform_settings` columns are the owner's numbers and ship empty. Until they are set, every public post and reply is refused with a plain reason ("Posting is paused for now"). Over the limit, the writer sees "Slow down a little", and their words are kept.

Migration `20271379713767_articles_honest_anonymous_comments.sql` (do-not-auto-merge). DB proof: `tests/db/articles-honest-anonymous-comments.db.test.ts`.

SPEC IMPACT: None. This builds Stage 1 of the owner-approved drawing (Setnayan-specs PR #74, `prototypes/articles_reddit_2026-12-05/`) as drawn. The owner's numbers and the reviewer of held comments are asked in the PR, not decided here.
