-- ============================================================================
-- 📰 THE ARTICLES DROP "HOSTS PAY 0% COMMISSION."
-- ============================================================================
-- Owner 6 Dec 2026 (specs DECISION_LOG): "saying 0% commission for hosts is wrong" and "never use those lines".
-- Six Journal posts in `creator_chapters` (imported by 20271355899662, already applied) carry the sentence once
-- each. An applied migration is never edited, so this NEW migration replaces one exact passage in each named post;
-- `lib/blog-batches/*` carries the same edits and `lib/blog-batches/edits-after-import-2026-12-06.ts` lists them, so
-- lib/journal-move.test.ts and tests/db/articles-say-only-hosts-pay-0-commission.db.test.ts prove they match.
--
-- Scope: six rows (is_journal, each slug), plus the pricing post's slug renamed. Idempotent: each WHERE matches only while the old passage is present,
-- so a re-run (or a post an admin already rewrote) touches nothing, not even updated_at.
-- ============================================================================

BEGIN;

-- A busy table: wait at most 5 s for its lock, then fail (deploy-prod fails closed; the next run applies it).
SET LOCAL lock_timeout = '5s';

UPDATE public.creator_chapters
   SET body = replace(body, $old$one plain rule protects you. Hosts pay 0% commission. The price$old$, $new$one plain rule protects you. The price$new$),
       updated_at = now()
 WHERE is_journal IS TRUE
   AND slug = 'how-to-budget-a-philippine-wedding-step-by-step'
   AND position($old$one plain rule protects you. Hosts pay 0% commission. The price$old$ IN body) > 0;

UPDATE public.creator_chapters
   SET body = replace(body, $old$side by side. Hosts pay 0% commission. You deal$old$, $new$side by side. You deal$new$),
       updated_at = now()
 WHERE is_journal IS TRUE
   AND slug = 'garden-vs-ballroom-vs-beach-wedding'
   AND position($old$side by side. Hosts pay 0% commission. You deal$old$ IN body) > 0;

UPDATE public.creator_chapters
   SET body = replace(body, $old$the answer for hosts is short. Hosts pay 0% commission. Here is what$old$, $new$the answer for hosts is short: you pay your suppliers directly, and Setnayan adds nothing to the price. Here is what$new$),
       updated_at = now()
 WHERE is_journal IS TRUE
   AND slug = 'what-zero-commission-means-for-couples'
   AND position($old$the answer for hosts is short. Hosts pay 0% commission. Here is what$old$ IN body) > 0;

UPDATE public.creator_chapters
   SET body = replace(body, $old$the week it lands. Hosts pay 0% commission. The only amounts$old$, $new$the week it lands. The only amounts$new$),
       updated_at = now()
 WHERE is_journal IS TRUE
   AND slug = 'wedding-payment-schedule-deposits-explained'
   AND position($old$the week it lands. Hosts pay 0% commission. The only amounts$old$ IN body) > 0;

UPDATE public.creator_chapters
   SET body = replace(body, $old$Hosts pay 0% commission. The price you agree is the price you pay.$old$, $new$Pay your suppliers directly. The price you agree is the price you pay.$new$),
       updated_at = now()
 WHERE is_journal IS TRUE
   AND slug = 'how-to-save-money-on-your-wedding-philippines'
   AND position($old$Hosts pay 0% commission. The price you agree is the price you pay.$old$ IN body) > 0;

UPDATE public.creator_chapters
   SET body = replace(body, $old$at the start. Hosts pay 0% commission. The price you agree with a supplier is the price you pay.$old$, $new$at the start. The price you agree with a supplier is the price you pay.$new$),
       updated_at = now()
 WHERE is_journal IS TRUE
   AND slug = 'how-to-set-a-wedding-budget-philippines'
   AND position($old$at the start. Hosts pay 0% commission. The price you agree with a supplier is the price you pay.$old$ IN body) > 0;

-- The address said it too: rename the pricing post's slug (its old /articles and /blog addresses forward in the app,
-- lib/journal-move.ts JOURNAL_SLUG_RENAMES_AFTER_IMPORT). Runs AFTER the body edit above, which is keyed on the old
-- slug. Idempotent: only while the old slug exists and the new one is free.
UPDATE public.creator_chapters
   SET slug = 'how-setnayan-pricing-works-for-hosts',
       updated_at = now()
 WHERE is_journal IS TRUE
   AND slug = 'what-zero-commission-means-for-couples'
   AND NOT EXISTS (SELECT 1 FROM public.creator_chapters c2 WHERE c2.slug = 'how-setnayan-pricing-works-for-hosts');

UPDATE public.journal_vendor_spotlights SET blog_slug = 'how-setnayan-pricing-works-for-hosts' WHERE blog_slug = 'what-zero-commission-means-for-couples';

COMMIT;
