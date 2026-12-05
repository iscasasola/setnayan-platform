-- ============================================================================
-- 20271370741678_seven_daily_social_slots.sql
--
-- SEVEN DAILY FACEBOOK SLOTS, EACH WITH ITS JOB (owner, 30 Nov 2026: "we can
-- alot up to 7 posts everyday … 8am 10am 12am 2pm 4pm 6pm 8pm … there will be
-- our daily post, a slot for recognition, boost, etc." then "build all 7
-- slots" and "make sure all has their appropriate coding"). Supersedes the
-- three daily slots of 28 Nov (20271365405436).
--
--   08:00 morning    the daily post (the planned library)
--   10:00 suppliers  supplier spotlight: a new shop (vendor_feature)
--   12:00 noon       the true fact of the week (usage_fact); on a holiday the
--                    planned greeting (slot 'holiday') holds this instant
--   14:00 afternoon  recognition and every post with no slot of its own
--   16:00 articles   an Articles teaser
--   18:00 boost      the owner's own post, the one he boosts
--   20:00 evening    commentable (the planned library)
--
-- The only database delta: social_posts.slot may now hold the four new kinds.
-- The one-post-per-slot UNIQUE index is keyed on the instant, and every kind
-- has its own Manila hour (noon and holiday share 12:00 on purpose: one post
-- at noon), so it needs no change. Which source takes which slot is code
-- (lib/social/governor.ts SOURCE_SLOT / reslotKind), held by
-- lib/social/facebook-posts-at-the-owners-times.test.ts.
-- 🛑 NEVER APPLIED BY HAND — the pipeline pushes this file. KEEP IDEMPOTENT.
-- ============================================================================

BEGIN;

ALTER TABLE public.social_posts
  DROP CONSTRAINT IF EXISTS social_posts_slot_check;

ALTER TABLE public.social_posts
  ADD CONSTRAINT social_posts_slot_check
  CHECK (slot IS NULL OR slot IN
    ('morning', 'suppliers', 'noon', 'afternoon', 'articles', 'boost', 'evening', 'holiday'));

COMMENT ON COLUMN public.social_posts.slot IS
  'Owner 2026-11-30: the daily slot this post holds (Manila) — morning 08:00 daily post · suppliers 10:00 · noon 12:00 usage fact · afternoon 14:00 recognition and every post with no slot of its own · articles 16:00 · boost 18:00 the owner''s own post · evening 20:00 commentable · holiday 12:00 (a planned greeting on its date, in place of noon). One post per slot instant; the flush never publishes outside a slot (lib/social/governor.ts).';

COMMIT;
