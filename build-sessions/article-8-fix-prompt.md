# Builder prompt: fix article 8's "three answers" before 24 Dec

**Owner approval, 5 Dec 2026:** "approve all".

## The problem

The December article `a-shop-page-that-works-while-you-work` publishes on 24 Dec 2026. It still describes the old supplier sign-up. Two lines are out of date:

- The heading: "Open yours in three answers".
- The paragraph: "Opening a shop takes three answers: your shop name, your page address and your main service. It's free, and no card is needed."

Supplier sign-up has been **two steps** since 1 Dec. The owner's ruling and the approved drawing are quoted in `apps/web/app/open-shop/two-steps.test.ts`; the drawing is specs `prototypes/open_shop_two_steps_2026-12-01.html`.

## Where the text lives

- The live text is already in the database, from the applied migration `supabase/migrations/20271378359155_the_december_feature_articles.sql`. **Do not edit that migration.**
- The source copy is `apps/web/lib/articles-december-2026.ts`.

## Do

1. Run the `think-and-build` skill.
2. Read the two-step drawing and `app/open-shop/` to see what the two steps actually ask for.
3. Rewrite the heading and the paragraph so they match the two steps:
   - Follow `docs/brand.md`: "supplier", no price promises, no counts a person can't verify, short lines.
   - Re-check "It's free, and no card is needed" against the corpus. Keep it only if it is product truth and allowed wording.
4. Allocate a **new** migration with `pnpm migration:new`. In it, update only that article's body in `creator_chapters` by slug. Keep `published_at` and everything else unchanged.
5. Make the same change in `lib/articles-december-2026.ts`, so the source and the database agree.
6. Also check the line "The card just does the first three answers for you". It is probably about the service card's answers, not sign-up. Leave it unless it is wrong.
7. Add a changelog fragment with `SPEC IMPACT: None`.
8. Open one PR, labelled `do-not-auto-merge`. The PR must merge and deploy **before 24 Dec 08:00 Manila**.

## Never

- Edit the applied migration.
- Apply SQL to prod by hand.
- Merge.
- Touch any other article.
