-- =============================================================================
-- Articles like Reddit · Stage 2 · threads and Helpful votes (owner-approved drawing, 5 Dec 2026:
-- Setnayan-specs PR #74, prototypes/articles_reddit_2026-12-05; owner "approve all", then 6 Dec "finish them all").
--
-- 1. A reply can answer a reply: `creator_chapter_replies.parent_reply_id`, inside the same post, set once.
--    (The table was one level deep on purpose, owner 2026-11-17; the 5 Dec drawing replaces that call: "Replies
--    under replies, three levels on screen".) The screen draws three levels; deeper answers sit at the third.
-- 2. Helpful votes, up only (`article_helpful_votes`). One per person per post or reply. A score only sorts:
--    it never appears on a shop page, a badge, a review or in marketing (the drawing's rule 5), and
--    lib/anonymous-comments-never-feed-supplier-trust.test.ts holds that no review/badge/trust reader reads it.
--    Readers never read the table: a person reads only their own votes (to draw "you found this helpful"); the
--    server counts the scores with the service role and sends out numbers only, never who voted.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Replies under replies
-- ---------------------------------------------------------------------------
ALTER TABLE public.creator_chapter_replies
  ADD COLUMN IF NOT EXISTS parent_reply_id UUID NULL
    REFERENCES public.creator_chapter_replies(reply_id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS creator_chapter_replies_parent_idx
  ON public.creator_chapter_replies (parent_reply_id) WHERE parent_reply_id IS NOT NULL;

COMMENT ON COLUMN public.creator_chapter_replies.parent_reply_id IS
  'The reply this one answers, in the same post; NULL answers the post itself. Set once, at insert. A writer who '
  'deletes their reply lifts its answers to the post (ON DELETE SET NULL); a reply Setnayan takes down keeps its '
  'answers under a "Taken down by Setnayan" marker.';

-- The replies guard, re-stated from 20271379713767 with the parent rule. A reply answers a live, shown reply of
-- the SAME post (never one taken down, held, or in another thread), and its parent never changes afterwards.
CREATE OR REPLACE FUNCTION public.creator_chapter_replies_fields_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_privileged BOOLEAN := current_user NOT IN ('authenticated', 'anon');
BEGIN
  IF v_privileged THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.removed_at := NULL;
    NEW.posted_as_vendor_id := public.article_shop_of(NEW.user_id);
    NEW.posted_anonymously := coalesce(NEW.posted_anonymously, FALSE);
    IF NEW.posted_anonymously AND NEW.posted_as_vendor_id IS NOT NULL THEN
      RAISE EXCEPTION 'article_shop_speaks_as_shop' USING ERRCODE = 'P0001';
    END IF;
    IF NEW.parent_reply_id IS NOT NULL AND NOT public.article_reply_takes_answers(NEW.parent_reply_id, NEW.chapter_id) THEN
      RAISE EXCEPTION 'article_reply_parent_closed' USING ERRCODE = 'P0001';
    END IF;
    NEW.held_at := CASE
      WHEN NEW.posted_anonymously AND public.article_names_a_supplier(NEW.body) IS NOT NULL THEN now() END;
  ELSE
    NEW.chapter_id := OLD.chapter_id;
    NEW.user_id := OLD.user_id;
    NEW.parent_reply_id := OLD.parent_reply_id;
    NEW.posted_as_vendor_id := OLD.posted_as_vendor_id;
    NEW.removed_at := OLD.removed_at;
    NEW.posted_anonymously := OLD.posted_anonymously AND coalesce(NEW.posted_anonymously, FALSE);
    IF OLD.posted_anonymously AND NOT NEW.posted_anonymously THEN
      NEW.held_at := NULL;
    ELSIF NEW.posted_anonymously AND NEW.body IS DISTINCT FROM OLD.body THEN
      NEW.held_at := coalesce(OLD.held_at, CASE
        WHEN public.article_names_a_supplier(NEW.body) IS NOT NULL THEN now() END);
    ELSE
      NEW.held_at := OLD.held_at;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Does this reply take answers? Shown (not taken down, not held), in the given post, on a post that is open.
-- SECURITY DEFINER: an anonymous reply is never served to a reader's session (20271379713767), so the writer of an
-- answer cannot see its parent row through RLS. One boolean, nothing else; authenticated only (it is called from
-- the guard above and the vote policy below, both of which run as the writer).
CREATE OR REPLACE FUNCTION public.article_reply_takes_answers(p_reply_id UUID, p_chapter_id UUID DEFAULT NULL)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.creator_chapter_replies r
     WHERE r.reply_id = p_reply_id
       AND (p_chapter_id IS NULL OR r.chapter_id = p_chapter_id)
       AND r.removed_at IS NULL AND r.held_at IS NULL
       AND public.article_is_open(r.chapter_id)
  )
$$;
REVOKE ALL ON FUNCTION public.article_reply_takes_answers(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.article_reply_takes_answers(UUID, UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. Helpful votes, up only
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.article_helpful_votes (
  vote_id    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  chapter_id UUID        NULL REFERENCES public.creator_chapters(chapter_id) ON DELETE CASCADE,
  reply_id   UUID        NULL REFERENCES public.creator_chapter_replies(reply_id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT article_helpful_votes_one_target CHECK (num_nonnulls(chapter_id, reply_id) = 1)
);

ALTER TABLE public.article_helpful_votes ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS article_helpful_votes_one_per_post
  ON public.article_helpful_votes (user_id, chapter_id) WHERE chapter_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS article_helpful_votes_one_per_reply
  ON public.article_helpful_votes (user_id, reply_id) WHERE reply_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS article_helpful_votes_chapter_idx
  ON public.article_helpful_votes (chapter_id) WHERE chapter_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS article_helpful_votes_reply_idx
  ON public.article_helpful_votes (reply_id) WHERE reply_id IS NOT NULL;

COMMENT ON TABLE public.article_helpful_votes IS
  'Helpful votes on Articles posts and replies (drawing 5 Dec 2026). Up only, one per person per target; taking a '
  'vote back deletes it. The score only sorts the feed and a thread: never on a shop page, a badge, a review or '
  'in marketing. A person reads only their own rows; scores are counted by the server (service role).';

-- Own-row read · own-row write, and only on what is open: a shown post, or a shown reply on one.
DROP POLICY IF EXISTS article_helpful_votes_own_read ON public.article_helpful_votes;
CREATE POLICY article_helpful_votes_own_read ON public.article_helpful_votes
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS article_helpful_votes_own_insert ON public.article_helpful_votes;
CREATE POLICY article_helpful_votes_own_insert ON public.article_helpful_votes
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (
      (chapter_id IS NOT NULL AND public.article_is_open(chapter_id))
      OR (reply_id IS NOT NULL AND public.article_reply_takes_answers(reply_id))
    )
  );

DROP POLICY IF EXISTS article_helpful_votes_own_delete ON public.article_helpful_votes;
CREATE POLICY article_helpful_votes_own_delete ON public.article_helpful_votes
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON public.article_helpful_votes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.article_helpful_votes TO authenticated;
