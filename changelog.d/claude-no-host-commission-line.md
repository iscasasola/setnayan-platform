## 2026-12-06 · fix(copy): no commission line anywhere, "Hosts pay 0% commission." retired

Owner, verbatim: "Exactly. So saying 0% commission for hosts is wrong." then "Change that and never use those lines". Other booking sites charge hosts nothing either, and hosts pay for event plans, so the line sold nothing and could read as "free".

- Six Journal articles lose the sentence: source in `lib/blog-batches/*`, and migration `20271380512189_articles_drop_the_hosts_pay_0_commission_line.sql` makes the same six one-sentence edits in production. They're listed in `edits-after-import-2026-12-06.ts`. The pricing article's opening now reads "you pay your suppliers directly, and Setnayan adds nothing to the price".
- `/setnayan-ai` closing, the `/refunds` "charges no commission" clause and the admin payment-methods note drop the line.
- Guard `lib/no-commission-line-anywhere.test.ts`: no "0% commission", "zero commission", "no commission", "commission-free" or "Hosts pay 0%" in comment-stripped `app/`, `lib/` or `components/`. It was sabotage-checked on two pages. The `/setnayan-ai` words test and the article DB test now ban the sentence instead of requiring it.
- The pricing article's address moves from `/articles/what-zero-commission-means-for-couples` to `/articles/how-setnayan-pricing-works-for-hosts` (owner: "Change them as well"). The same migration renames the row after its body edit. The old `/articles/…` address permanently redirects, the old `/blog/…` address forwards too, and both go through `JOURNAL_SLUG_RENAMES_AFTER_IMPORT` in `lib/journal-move.ts`. `journal-move.test.ts` proves the import still matches, with the post mapped back to its imported slug.

SPEC IMPACT: specs `DECISION_LOG.md` row 6 Dec 2026 (77b4e7d5) records the ruling; `docs/brand.md` claim 2 and `docs/SETNAYAN_MASTER_BRIEF.md` are updated in this PR.
