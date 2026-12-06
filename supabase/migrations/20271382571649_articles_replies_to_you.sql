-- ============================================================================
-- 20271382571649_articles_replies_to_you.sql
-- Articles like Reddit · Stage 4 — "Replies to you" (drawing 5 Dec 2026, screen 14: the bell and one "Email me too"
-- switch, "One email per post a day at most. No SMS."; Setnayan-specs PR #74, owner "approve all").
--
--   1. `article_reply_email_optins` — the "Email me too" switch. A row means on; no row means off (email is asked
--      for, never assumed). The person writes and reads only their own row.
--   2. `article_reply_tells` — when a reply SHOWS (written shown, or its hold lifts), the writer of the post and the
--      writer of the reply it answers each get one bell row: "ninang.bea replied to your post", the post's title
--      under it, a link to the reply. Never the replier themselves, never twice for one reply, never for a Journal
--      post. An anonymous replier stays "Anonymous" here too.
--      A person who switched "Email me too" on is also emailed — at most once per post in 24 hours: only the first
--      bell row for that post in a day calls /api/notify (the shipped webhook, secret and address from Vault exactly
--      as `notify_chat_message_webhook`; no secret = no call). The email itself is written by the app.
--
-- The bell row is written HERE because the reply is written through the replier's own session (RLS decides what a
-- reply may be), and a session cannot write another person's notification.
-- ============================================================================

-- ── 1 · "Email me too" ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.article_reply_email_optins (
  user_id    UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.article_reply_email_optins ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.article_reply_email_optins IS
  'Articles "Email me too" (drawing 5 Dec 2026, screen 14): a row means this person is emailed when someone replies '
  'to their post or reply — at most once per post a day (article_reply_tells). Own row only.';

DROP POLICY IF EXISTS article_reply_email_optins_own_read ON public.article_reply_email_optins;
CREATE POLICY article_reply_email_optins_own_read ON public.article_reply_email_optins
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS article_reply_email_optins_own_insert ON public.article_reply_email_optins;
CREATE POLICY article_reply_email_optins_own_insert ON public.article_reply_email_optins
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS article_reply_email_optins_own_delete ON public.article_reply_email_optins;
CREATE POLICY article_reply_email_optins_own_delete ON public.article_reply_email_optins
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON public.article_reply_email_optins FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.article_reply_email_optins TO authenticated;

-- ── 2 · the bell row, and the one email a day ──────────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS notifications_article_reply_idx
  ON public.notifications (user_id, related_url)
  WHERE type = 'article_reply'::public.notification_type;

CREATE OR REPLACE FUNCTION public.article_reply_tells()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_post   RECORD;
  v_parent UUID;
  v_who    TEXT;
  v_url    TEXT;
  v_post_url TEXT;
  v_to     UUID;
  v_what   TEXT;
  v_id     UUID;
  v_secret TEXT;
  v_hook   TEXT;
BEGIN
  -- Only a reply readers can see tells anyone: written shown, or a hold just lifted.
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

  -- Who replied, as readers see them: the shop, "Anonymous", or the posting name.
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

  -- One row per person: answering someone's reply on their own post says "your reply".
  FOR v_to, v_what IN
    SELECT DISTINCT ON (t.uid) t.uid, t.what
      FROM (VALUES (v_parent, 'reply', 1),
                   (CASE WHEN v_post.is_journal THEN NULL ELSE v_post.user_id END, 'post', 2)) AS t(uid, what, rank)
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
      left(format('%s replied to your %s', v_who, v_what), 160),
      left(format('“%s”', v_post.title), 500),
      v_url
    )
    RETURNING notification_id INTO v_id;

    -- 📧 "Email me too": the first bell row for this post in 24 hours calls the app; later ones stay in the bell.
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

COMMENT ON FUNCTION public.article_reply_tells() IS
  'Articles "Replies to you": a shown reply puts one bell row in front of the post''s writer and the answered '
  'reply''s writer (never the replier, never twice per reply), and calls /api/notify for "Email me too" at most once '
  'per post a day. 20271382571649.';

DROP TRIGGER IF EXISTS article_reply_tells ON public.creator_chapter_replies;
CREATE TRIGGER article_reply_tells
  -- Plain UPDATE, not UPDATE OF held_at: "Show it now with my posting name" sets only posted_anonymously, and the
  -- fields guard lifts the hold in a BEFORE trigger — a column list would never see it.
  AFTER INSERT OR UPDATE ON public.creator_chapter_replies
  FOR EACH ROW EXECUTE FUNCTION public.article_reply_tells();
