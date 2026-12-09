-- ============================================================================
-- 20271382968264_articles_answers_polls_and_right_of_reply.sql
-- Articles like Reddit · Stage 5a — three of "the eight modern additions" (drawing 5 Dec 2026, screens 27 · 30 ·
-- 31 · 33 · 34; Setnayan-specs PR #74; owner: "follow your recommendations").
--
--   1. "THIS ANSWERED IT" (`article_answers`). The post's writer marks one shown reply; it moves to the top with a
--      check. One answer per post, only the writer marks it, and they can change it or take it back.
--   2. POLLS (`article_polls`, `article_poll_votes`). 2 to 4 choices on a post, one vote per signed-in person, results
--      after voting, closed when the writer says. A poll cannot be edited after its first vote. The results are
--      counted by the server and shown as percent only.
--   3. A SUPPLIER'S RIGHT OF REPLY (`creator_chapter_replies.right_of_reply`). When a shown comment names a shop, the
--      shop's bell says so, and the shop's first reply under that comment is stamped by the database: pinned under it
--      and marked "Reply from …". One per comment. It can be reported like any reply.
-- ============================================================================

-- ── 1 · "This answered it" ─────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.article_answers (
  chapter_id UUID        PRIMARY KEY REFERENCES public.creator_chapters(chapter_id) ON DELETE CASCADE,
  reply_id   UUID        NOT NULL REFERENCES public.creator_chapter_replies(reply_id) ON DELETE CASCADE,
  marked_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.article_answers ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS article_answers_reply_idx ON public.article_answers (reply_id);

COMMENT ON TABLE public.article_answers IS
  'Articles "This answered it" (drawing 5 Dec 2026, screen 27): the one reply the post''s writer marked. The server '
  'reads it for everyone; only the writer writes it.';

-- Is this the writer of the post, and is the reply a shown reply of that same post?
CREATE OR REPLACE FUNCTION public.article_answer_is_allowed(p_chapter_id UUID, p_reply_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM public.creator_chapters c
      JOIN public.creator_chapter_replies r ON r.chapter_id = c.chapter_id
     WHERE c.chapter_id = p_chapter_id
       AND r.reply_id = p_reply_id
       AND c.user_id = auth.uid()
       AND r.removed_at IS NULL AND r.held_at IS NULL
       AND public.article_is_open(c.chapter_id)
  )
$$;
REVOKE ALL ON FUNCTION public.article_answer_is_allowed(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.article_answer_is_allowed(UUID, UUID) TO authenticated;

DROP POLICY IF EXISTS article_answers_writer_read ON public.article_answers;
CREATE POLICY article_answers_writer_read ON public.article_answers
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.creator_chapters c WHERE c.chapter_id = article_answers.chapter_id AND c.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS article_answers_writer_insert ON public.article_answers;
CREATE POLICY article_answers_writer_insert ON public.article_answers
  FOR INSERT TO authenticated
  WITH CHECK (public.article_answer_is_allowed(chapter_id, reply_id));

DROP POLICY IF EXISTS article_answers_writer_update ON public.article_answers;
CREATE POLICY article_answers_writer_update ON public.article_answers
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.creator_chapters c WHERE c.chapter_id = article_answers.chapter_id AND c.user_id = (SELECT auth.uid())))
  WITH CHECK (public.article_answer_is_allowed(chapter_id, reply_id));

DROP POLICY IF EXISTS article_answers_writer_delete ON public.article_answers;
CREATE POLICY article_answers_writer_delete ON public.article_answers
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.creator_chapters c WHERE c.chapter_id = article_answers.chapter_id AND c.user_id = (SELECT auth.uid())));

REVOKE ALL ON public.article_answers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.article_answers TO authenticated;

-- ── 2 · Polls ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- 2 to 4 choices, each 1 to 80 characters (a CHECK cannot hold a subquery, so the rule is one immutable function).
CREATE OR REPLACE FUNCTION public.article_poll_choices_ok(p_choices TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT cardinality(p_choices) BETWEEN 2 AND 4
     AND NOT EXISTS (SELECT 1 FROM unnest(p_choices) AS x WHERE x IS NULL OR length(btrim(x)) NOT BETWEEN 1 AND 80)
$$;

CREATE TABLE IF NOT EXISTS public.article_polls (
  chapter_id UUID        PRIMARY KEY REFERENCES public.creator_chapters(chapter_id) ON DELETE CASCADE,
  question   TEXT        CHECK (question IS NULL OR length(btrim(question)) BETWEEN 1 AND 140),
  choices    TEXT[]      NOT NULL CHECK (public.article_poll_choices_ok(choices)),
  closed_at  TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.article_polls ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.article_polls IS
  'Articles polls (drawing 5 Dec 2026, screens 33 · 34): 2 to 4 choices on a post. The writer adds it with the post and '
  'closes it; it cannot be edited after its first vote. The server reads it for everyone.';

CREATE TABLE IF NOT EXISTS public.article_poll_votes (
  chapter_id UUID        NOT NULL REFERENCES public.article_polls(chapter_id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  choice     SMALLINT    NOT NULL CHECK (choice BETWEEN 0 AND 3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (chapter_id, user_id)
);

ALTER TABLE public.article_poll_votes ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.article_poll_votes IS
  'One vote per signed-in person on an Articles poll. Own rows only; nobody reads who voted for what. The server '
  'counts them and shows percent only.';

-- The writer of the post adds its poll (Write a post: one statement after the post).
DROP POLICY IF EXISTS article_polls_writer_read ON public.article_polls;
CREATE POLICY article_polls_writer_read ON public.article_polls
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.creator_chapters c WHERE c.chapter_id = article_polls.chapter_id AND c.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS article_polls_writer_insert ON public.article_polls;
CREATE POLICY article_polls_writer_insert ON public.article_polls
  FOR INSERT TO authenticated
  WITH CHECK (
    closed_at IS NULL
    AND EXISTS (SELECT 1 FROM public.creator_chapters c WHERE c.chapter_id = article_polls.chapter_id AND c.user_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS article_polls_writer_update ON public.article_polls;
CREATE POLICY article_polls_writer_update ON public.article_polls
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.creator_chapters c WHERE c.chapter_id = article_polls.chapter_id AND c.user_id = (SELECT auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.creator_chapters c WHERE c.chapter_id = article_polls.chapter_id AND c.user_id = (SELECT auth.uid())));

REVOKE ALL ON public.article_polls FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.article_polls TO authenticated;

-- A poll's words never change after its first vote; once closed it stays closed.
CREATE OR REPLACE FUNCTION public.article_polls_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.chapter_id := OLD.chapter_id;
  NEW.created_at := OLD.created_at;
  IF (NEW.question IS DISTINCT FROM OLD.question OR NEW.choices IS DISTINCT FROM OLD.choices)
     AND EXISTS (SELECT 1 FROM public.article_poll_votes v WHERE v.chapter_id = OLD.chapter_id) THEN
    RAISE EXCEPTION 'article_poll_has_votes' USING ERRCODE = 'P0001';
  END IF;
  IF OLD.closed_at IS NOT NULL THEN
    NEW.closed_at := OLD.closed_at;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.article_polls_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS article_polls_guard ON public.article_polls;
CREATE TRIGGER article_polls_guard
  BEFORE UPDATE ON public.article_polls
  FOR EACH ROW EXECUTE FUNCTION public.article_polls_guard();

-- A poll speaks with its post (review of #8815, 10 Dec 2026). An Anonymous post whose poll question or choices name a
-- supplier is held exactly as its title and body would be: the post's `held_at` is set, which files the one report on
-- the desk (`article_hold_files_a_report`) and keeps the post from readers until a moderator shows it or the writer
-- posts it under their posting name. Only a change to the words asks again; a hold a moderator cleared stays cleared
-- while the poll's words stand. SECURITY DEFINER: Setnayan holds it, the writer cannot (`held_at` is not theirs).
CREATE OR REPLACE FUNCTION public.article_poll_hold()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.question IS NOT DISTINCT FROM OLD.question AND NEW.choices IS NOT DISTINCT FROM OLD.choices THEN
    RETURN NULL;
  END IF;
  IF public.article_names_a_supplier(coalesce(NEW.question, '') || ' ' || array_to_string(NEW.choices, ' ')) IS NOT NULL THEN
    UPDATE public.creator_chapters c
       SET held_at = now()
     WHERE c.chapter_id = NEW.chapter_id
       AND c.posted_anonymously
       AND c.held_at IS NULL;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.article_poll_hold() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS article_poll_hold ON public.article_polls;
CREATE TRIGGER article_poll_hold
  AFTER INSERT OR UPDATE ON public.article_polls
  FOR EACH ROW EXECUTE FUNCTION public.article_poll_hold();

-- One vote, for a choice the poll has, while it is open, on a post readers can see. Asked past the voter's own RLS
-- (a voter cannot read the poll row itself; the server serves it).
CREATE OR REPLACE FUNCTION public.article_poll_takes(p_chapter_id UUID, p_choice SMALLINT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.article_is_open(p_chapter_id)
     AND EXISTS (
       SELECT 1 FROM public.article_polls p
        WHERE p.chapter_id = p_chapter_id AND p.closed_at IS NULL AND p_choice < cardinality(p.choices)
     )
$$;
REVOKE ALL ON FUNCTION public.article_poll_takes(UUID, SMALLINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.article_poll_takes(UUID, SMALLINT) TO authenticated;

DROP POLICY IF EXISTS article_poll_votes_own_read ON public.article_poll_votes;
CREATE POLICY article_poll_votes_own_read ON public.article_poll_votes
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS article_poll_votes_own_insert ON public.article_poll_votes;
CREATE POLICY article_poll_votes_own_insert ON public.article_poll_votes
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.article_poll_takes(chapter_id, choice));

REVOKE ALL ON public.article_poll_votes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.article_poll_votes TO authenticated;

-- ── 3 · A supplier's right of reply ────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.creator_chapter_replies
  ADD COLUMN IF NOT EXISTS right_of_reply BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.creator_chapter_replies.right_of_reply IS
  'A shop''s one reply under a comment that names it (drawing 5 Dec 2026, screens 30 · 31): pinned under that comment '
  'and marked "Reply from …". Stamped by article_right_of_reply_stamp, never typed.';

CREATE UNIQUE INDEX IF NOT EXISTS creator_chapter_replies_one_right_of_reply
  ON public.creator_chapter_replies (parent_reply_id, posted_as_vendor_id)
  WHERE right_of_reply;

-- Does this text name THIS shop (its name, 4+ letters, on word edges, or its setnayan.com link)? The same matcher as
-- `article_names_a_supplier` (`article_text_names_shop`), asked of one shop.
CREATE OR REPLACE FUNCTION public.article_names_shop(p_text TEXT, p_vendor_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.vendor_profiles vp
     WHERE vp.vendor_profile_id = p_vendor_profile_id
       AND p_text IS NOT NULL
       -- On word edges, the one matcher (20271379713767 § 3): never a plain substring.
       AND public.article_text_names_shop(p_text, vp.business_name, vp.business_slug)
  )
$$;
REVOKE ALL ON FUNCTION public.article_names_shop(TEXT, UUID) FROM PUBLIC, anon, authenticated;

-- The shop's FIRST reply under a shown comment that names it is its right of reply; the mark never changes after.
CREATE OR REPLACE FUNCTION public.article_right_of_reply_stamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_shop UUID;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.right_of_reply := OLD.right_of_reply;
    RETURN NEW;
  END IF;
  -- Who the reply speaks for, from the account (as the fields guard decides it; a typed shop id is never trusted).
  v_shop := public.article_shop_of(NEW.user_id);
  NEW.right_of_reply := v_shop IS NOT NULL
    AND NEW.parent_reply_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.creator_chapter_replies p
       WHERE p.reply_id = NEW.parent_reply_id
         AND p.removed_at IS NULL AND p.held_at IS NULL
         AND p.posted_as_vendor_id IS DISTINCT FROM v_shop
         AND public.article_names_shop(p.body, v_shop)
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.creator_chapter_replies o
       WHERE o.parent_reply_id = NEW.parent_reply_id AND o.posted_as_vendor_id = v_shop AND o.right_of_reply
    );
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.article_right_of_reply_stamp() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS article_right_of_reply_stamp ON public.creator_chapter_replies;
CREATE TRIGGER article_right_of_reply_stamp
  BEFORE INSERT OR UPDATE ON public.creator_chapter_replies
  FOR EACH ROW EXECUTE FUNCTION public.article_right_of_reply_stamp();

-- The door for the shop: which shown comments on this post name the CALLER's shop and still wait for its one reply.
-- The same rule the stamp uses (`article_names_shop`), so the "Reply as …" button and the mark never disagree. It
-- returns reply ids only, and only for the caller's own shop: an account without a shop gets nothing.
CREATE OR REPLACE FUNCTION public.article_replies_naming_my_shop(p_chapter_id UUID)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.reply_id
    FROM public.creator_chapter_replies p
   CROSS JOIN LATERAL (SELECT public.article_shop_of(auth.uid()) AS shop) me
   WHERE me.shop IS NOT NULL
     AND p.chapter_id = p_chapter_id
     AND p.removed_at IS NULL AND p.held_at IS NULL
     AND p.posted_as_vendor_id IS DISTINCT FROM me.shop
     AND public.article_names_shop(p.body, me.shop)
     AND NOT EXISTS (
       SELECT 1 FROM public.creator_chapter_replies o
        WHERE o.parent_reply_id = p.reply_id AND o.posted_as_vendor_id = me.shop AND o.right_of_reply
     )
$$;
REVOKE ALL ON FUNCTION public.article_replies_naming_my_shop(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.article_replies_naming_my_shop(UUID) TO authenticated;

-- ── 4 · The bell, re-stated from 20271382571649 with one more person: the shop a shown comment names ───────────────
CREATE OR REPLACE FUNCTION public.article_reply_tells()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_post   RECORD;
  v_parent UUID;
  v_named  UUID;
  v_who    TEXT;
  v_url    TEXT;
  v_post_url TEXT;
  v_to     UUID;
  v_what   TEXT;
  v_id     UUID;
  v_secret TEXT;
  v_hook   TEXT;
BEGIN
  IF NEW.held_at IS NOT NULL OR NEW.removed_at IS NOT NULL THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.held_at IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT c.user_id, c.title, c.slug, c.is_journal INTO v_post
    FROM public.creator_chapters c
   WHERE c.chapter_id = NEW.chapter_id
     AND c.status = 'published' AND c.slug IS NOT NULL AND c.removed_at IS NULL AND c.held_at IS NULL;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  v_who := CASE
    WHEN NEW.posted_as_vendor_id IS NOT NULL THEN
      (SELECT NULLIF(btrim(vp.business_name), '') FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = NEW.posted_as_vendor_id)
    WHEN NEW.posted_anonymously THEN 'Anonymous'
    ELSE (SELECT u.posting_name FROM public.users u WHERE u.user_id = NEW.user_id)
  END;
  v_who := COALESCE(v_who, 'Someone');
  v_post_url := '/articles/' || v_post.slug || '#';
  v_url := v_post_url || 'reply-' || NEW.reply_id::text;

  IF NEW.parent_reply_id IS NOT NULL THEN
    SELECT r.user_id INTO v_parent
      FROM public.creator_chapter_replies r
     WHERE r.reply_id = NEW.parent_reply_id AND r.removed_at IS NULL;
  END IF;

  -- 🏪 The shop this comment names may answer it once (its right of reply): its owner hears of it. Never the shop's
  -- own words about itself.
  SELECT vp.user_id INTO v_named
    FROM public.vendor_profiles vp
   WHERE vp.vendor_profile_id = public.article_names_a_supplier(NEW.body)
     AND vp.vendor_profile_id IS DISTINCT FROM NEW.posted_as_vendor_id;

  FOR v_to, v_what IN
    SELECT DISTINCT ON (t.uid) t.uid, t.what
      FROM (VALUES (v_parent, 'reply', 1),
                   (CASE WHEN v_post.is_journal THEN NULL ELSE v_post.user_id END, 'post', 2),
                   (v_named, 'shop', 3)) AS t(uid, what, rank)
     WHERE t.uid IS NOT NULL AND t.uid <> NEW.user_id
     ORDER BY t.uid, t.rank
  LOOP
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM public.notifications n
       WHERE n.user_id = v_to AND n.type = 'article_reply'::public.notification_type AND n.related_url = v_url
    );
    INSERT INTO public.notifications (user_id, type, title, body, related_url)
    VALUES (
      v_to,
      'article_reply'::public.notification_type,
      left(CASE v_what
             WHEN 'shop' THEN format('%s named your shop in a reply', v_who)
             ELSE format('%s replied to your %s', v_who, v_what)
           END, 160),
      left(CASE v_what
             WHEN 'shop' THEN format('“%s” · You may reply once, as your shop.', v_post.title)
             ELSE format('“%s”', v_post.title)
           END, 500),
      v_url
    )
    RETURNING notification_id INTO v_id;

    IF EXISTS (SELECT 1 FROM public.article_reply_email_optins o WHERE o.user_id = v_to)
       AND NOT EXISTS (
         SELECT 1 FROM public.notifications n
          WHERE n.user_id = v_to AND n.type = 'article_reply'::public.notification_type
            AND left(n.related_url, length(v_post_url)) = v_post_url
            AND n.created_at > now() - interval '24 hours'
            AND n.notification_id <> v_id
       ) THEN
      IF v_secret IS NULL THEN
        SELECT s.decrypted_secret INTO v_secret FROM vault.decrypted_secrets s WHERE s.name = 'notify_webhook_secret' LIMIT 1;
        SELECT s.decrypted_secret INTO v_hook FROM vault.decrypted_secrets s WHERE s.name = 'notify_webhook_url' LIMIT 1;
      END IF;
      IF v_secret IS NULL OR btrim(v_secret) = '' THEN
        RAISE LOG 'article_reply_tells: vault secret ''notify_webhook_secret'' is unset — email skipped';
      ELSE
        PERFORM net.http_post(
          url := COALESCE(NULLIF(btrim(v_hook), ''), 'https://www.setnayan.com/api/notify'),
          body := jsonb_build_object('kind', 'article_reply', 'notification_id', v_id),
          headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
          timeout_milliseconds := 5000
        );
      END IF;
    END IF;
  END LOOP;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.article_reply_tells() FROM PUBLIC, anon, authenticated;
