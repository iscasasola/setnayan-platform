-- ============================================================================
-- 📰 THE PAPIC ARTICLE SAYS THE QR TAG THAT SHIPS, NOT A SELFIE
-- ============================================================================
-- Specs DECISION_LOG 2026-12-08: face matching does not run in production (lib/face-embed.ts is dormant without its
-- model URL; prod holds one auto_face tag ever), so face sorting is COMING and no public copy may claim it. The
-- December post "every-guest-phone-becomes-your-camera" said a guest adds a selfie and Papic finds their photos — the
-- only Journal post in production that did (measured 8 Dec). What ships is the QR tag: whoever is shooting holds a
-- guest's invitation QR in the shot, and that photo waits for the guest under "Memories of you".
--
-- The post lives in creator_chapters (20271378359155, applied), which is never edited. lib/articles-december-2026.ts
-- carries the same edit and lib/articles-december-2026-edits.ts lists it, so lib/articles-december-2026.test.ts
-- proves the three agree.
--
-- Scope: one row (is_journal, this slug), body only. No schema change. Idempotent: the WHERE matches only while the
-- old passage is present, so a re-run (or a post an admin already rewrote) touches nothing, not even updated_at.
-- ============================================================================

BEGIN;

-- A busy table: wait at most 5 s for its lock, then fail (deploy-prod fails closed; the next run applies it).
SET LOCAL lock_timeout = '5s';

UPDATE public.creator_chapters
   SET body = replace(body, $old$Guests tap "Were you there?" and add a selfie, and Papic finds the photos they're in.

A guest who never adds a selfie is never matched. And a guest who$old$, $new$A photo is tagged to a guest when whoever is shooting holds that guest's invitation QR in the shot, and the photos they're tagged in wait for them under "Memories of you."

A guest who$new$),
       updated_at = now()
 WHERE is_journal IS TRUE
   AND slug = 'every-guest-phone-becomes-your-camera'
   AND position($old$Guests tap "Were you there?" and add a selfie, and Papic finds the photos they're in.

A guest who never adds a selfie is never matched. And a guest who$old$ IN body) > 0;

COMMIT;
