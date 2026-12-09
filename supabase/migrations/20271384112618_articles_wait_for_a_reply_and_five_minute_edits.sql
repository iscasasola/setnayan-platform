-- articles_wait_for_a_reply_and_five_minute_edits
--
-- 💬 THE OWNER'S COMMENT RULE (owner, 6 Dec 2026, verbatim: "you cannot comment again until someone else comments
-- under your comment. replies can be unlimited. you can edit your comment on the first 5 minutes.").
--
--   1. A COMMENT is a reply straight on a post (`parent_reply_id IS NULL`). On one post, a person's next comment waits
--      until someone else has answered their latest one: a shown reply by another account anywhere under it. A
--      comment taken down by Setnayan no longer counts; a held one still does (it waits for its look first).
--   2. A REPLY under a comment has no limit. The per-window reply count from 20271379713767 is retired:
--      `platform_settings.articles_replies_per_window` is dropped, and a reply no longer waits for the owner's numbers.
--      Posts keep their limit (`articles_posts_per_window` per `articles_limit_window_minutes`), still failing closed
--      while either is unset.
--   3. AN EDIT to a comment's or a reply's words is open for its first 5 minutes, then refused. Going from
--      Anonymous to the posting name ("Show it now with my posting name") is not an edit of the words and stays open.
--
-- One rule, read twice: the insert guard refuses a waiting comment, and the page asks the same rule
-- (`article_may_comment`) so the box says so before anyone types. Service-role writes (imports, Setnayan) are not limited.

-- ---------------------------------------------------------------------------
-- 1. The rule. SECURITY DEFINER: an anonymous reply is never served to a reader's session (20271379713767), so the
--    answers under a comment are counted here, not through RLS. Internal: no browser role calls it directly.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.article_comment_waits(p_chapter_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH latest AS (
    SELECT r.reply_id
      FROM public.creator_chapter_replies r
     WHERE r.chapter_id = p_chapter_id
       AND r.user_id = p_user_id
       AND r.parent_reply_id IS NULL
       AND r.removed_at IS NULL
     ORDER BY r.created_at DESC
     LIMIT 1
  )
  SELECT EXISTS (SELECT 1 FROM latest)
     AND NOT EXISTS (
       WITH RECURSIVE under AS (
         SELECT c.reply_id, c.user_id, c.removed_at, c.held_at
           FROM public.creator_chapter_replies c
          WHERE c.parent_reply_id = (SELECT reply_id FROM latest)
         UNION ALL
         SELECT c.reply_id, c.user_id, c.removed_at, c.held_at
           FROM public.creator_chapter_replies c
           JOIN under u ON c.parent_reply_id = u.reply_id
       )
       SELECT 1 FROM under
        WHERE under.user_id IS DISTINCT FROM p_user_id
          AND under.removed_at IS NULL
          AND under.held_at IS NULL
     );
$$;
REVOKE ALL ON FUNCTION public.article_comment_waits(UUID, UUID) FROM PUBLIC, anon, authenticated;

-- The page's question, for the signed-in caller only: may I comment on this post now?
CREATE OR REPLACE FUNCTION public.article_may_comment(p_chapter_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND NOT public.article_comment_waits(p_chapter_id, auth.uid());
$$;
REVOKE ALL ON FUNCTION public.article_may_comment(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.article_may_comment(UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. The limits, re-stated from 20271379713767: posts per window as before; a comment waits for an answer; a reply
--    under a comment is never limited. Only ever the caller's own answer (asked about anyone else: 'ok').
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.article_rate_limit_check(p_user_id UUID, p_kind TEXT)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_posts   INTEGER;
  v_minutes INTEGER;
  v_count   INTEGER;
BEGIN
  IF p_user_id IS DISTINCT FROM auth.uid() THEN
    RETURN 'ok';
  END IF;
  IF p_kind IS DISTINCT FROM 'post' THEN
    RETURN 'ok';
  END IF;
  SELECT articles_posts_per_window, articles_limit_window_minutes
    INTO v_posts, v_minutes
    FROM public.platform_settings WHERE id = 1;
  IF v_posts IS NULL OR v_minutes IS NULL THEN
    RETURN 'not_set';
  END IF;
  -- Counted by the time each post went out (`published_at`, which the guard below stamps from the database's clock),
  -- not by `created_at`: a draft written last month and published now is a post made now.
  SELECT count(*) INTO v_count FROM public.creator_chapters
   WHERE user_id = p_user_id AND status = 'published' AND published_at > now() - make_interval(mins => v_minutes);
  RETURN CASE WHEN v_count >= v_posts THEN 'slow_down' ELSE 'ok' END;
END;
$$;
REVOKE ALL ON FUNCTION public.article_rate_limit_check(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.article_rate_limit_check(UUID, TEXT) TO authenticated;

-- SECURITY INVOKER, so `current_user` is the caller (the 2026-08-24 trap).
-- A post is counted when it GOES OUT (review of #8815, 10 Dec 2026): inserted as published, or updated from any other
-- audience to published (a draft, then "Everyone": `setChapterAudience`). Before this, only an insert that was already
-- published was counted, so draft-then-publish posted without limit, even while the limit was unset. On that moment the
-- database stamps `published_at` itself, so a typed past date cannot hide a post from the count; while a post stays
-- published its `published_at` does not move.
CREATE OR REPLACE FUNCTION public.article_rate_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_answer TEXT;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'creator_chapter_replies' THEN
    -- Through jsonb, as the post branch below: plpgsql resolves NEW.<column> even behind a guard. The page's own
    -- question, asked as the writer (the insert policy holds `user_id = auth.uid()`); no session, no answer here:
    -- the insert policy refuses it.
    IF (to_jsonb(NEW) ->> 'parent_reply_id') IS NULL
       AND auth.uid() IS NOT NULL
       AND NOT public.article_may_comment(NEW.chapter_id) THEN
      RAISE EXCEPTION 'articles_wait_for_a_reply' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
  END IF;
  IF (to_jsonb(NEW) ->> 'status') IS DISTINCT FROM 'published' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND (to_jsonb(OLD) ->> 'status') = 'published' THEN
    -- Already out: counted when it went out, and the time it was counted by stays.
    NEW.published_at := OLD.published_at;
    RETURN NEW;
  END IF;
  v_answer := public.article_rate_limit_check(NEW.user_id, 'post');
  IF v_answer = 'not_set' THEN
    RAISE EXCEPTION 'articles_limit_not_set' USING ERRCODE = 'P0001',
      HINT = 'Set articles_posts_per_window and articles_limit_window_minutes in platform_settings.';
  ELSIF v_answer = 'slow_down' THEN
    RAISE EXCEPTION 'articles_slow_down' USING ERRCODE = 'P0001';
  END IF;
  NEW.published_at := now();
  RETURN NEW;
END;
$$;

-- On an update too (file 20271379713767 fired it on insert only). Replies stay insert-only: the comment rule is about a
-- new comment, and an edit is timed by its own trigger below.
DROP TRIGGER IF EXISTS creator_chapters_article_rate_guard ON public.creator_chapters;
CREATE TRIGGER creator_chapters_article_rate_guard
  BEFORE INSERT OR UPDATE ON public.creator_chapters
  FOR EACH ROW EXECUTE FUNCTION public.article_rate_guard();

ALTER TABLE public.platform_settings DROP COLUMN IF EXISTS articles_replies_per_window;

COMMENT ON COLUMN public.platform_settings.articles_limit_window_minutes IS
  'Articles: the window, in minutes, for articles_posts_per_window. NULL = posting paused (fails closed). Replies are not counted: a comment waits for an answer, a reply under it is unlimited (owner 6 Dec 2026).';

-- ---------------------------------------------------------------------------
-- 3. Five minutes to edit the words. A separate BEFORE UPDATE trigger (it fires before the fields guard, by name);
--    only a change to `body` is timed, so the switch to a posting name is never refused.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.creator_chapter_replies_edit_window()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  IF NEW.body IS DISTINCT FROM OLD.body AND OLD.created_at < now() - interval '5 minutes' THEN
    RAISE EXCEPTION 'articles_edit_window_closed' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS creator_chapter_replies_edit_window ON public.creator_chapter_replies;
CREATE TRIGGER creator_chapter_replies_edit_window
  BEFORE UPDATE ON public.creator_chapter_replies
  FOR EACH ROW EXECUTE FUNCTION public.creator_chapter_replies_edit_window();

-- ---------------------------------------------------------------------------
-- 4. The clock is the database's (review of #8815, 10 Dec 2026).
--    The comment rule takes a person's LATEST comment by `created_at`, the post limit counts posts by `created_at`,
--    and the 5-minute edit window is timed from `created_at`. A browser session could set that column itself: a
--    comment dated in the past is never the latest (comments without limit), a post dated in the past is never
--    counted (posts without limit), a reply dated in the future can be edited for ever. So for the browser's roles
--    the time a row was written is now() on insert and never moves on update. Privileged writers (seeds, the
--    service role, tests that age a row) are left as they are.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.article_rows_written_now()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := now();
  ELSE
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END;
$$;
-- A trigger function: it fires on the table's writes and is never called by name, so no role may call it.
REVOKE ALL ON FUNCTION public.article_rows_written_now() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS creator_chapters_written_now ON public.creator_chapters;
CREATE TRIGGER creator_chapters_written_now
  BEFORE INSERT OR UPDATE ON public.creator_chapters
  FOR EACH ROW EXECUTE FUNCTION public.article_rows_written_now();

DROP TRIGGER IF EXISTS creator_chapter_replies_written_now ON public.creator_chapter_replies;
CREATE TRIGGER creator_chapter_replies_written_now
  BEFORE INSERT OR UPDATE ON public.creator_chapter_replies
  FOR EACH ROW EXECUTE FUNCTION public.article_rows_written_now();
