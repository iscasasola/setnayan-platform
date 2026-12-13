-- ============================================================================
-- 📰 ARTICLES LIKE REDDIT · STAGE 1 — HONEST ANONYMOUS COMMENTS
-- ============================================================================
-- Drawing: Setnayan-specs PR #74, prototypes/articles_reddit_2026-12-05/ (owner, 5 Dec 2026: "approve all").
-- The principle (owner, 5 Dec): "honest and true". People may speak anonymously; anonymity is never used to fake
-- praise or attack a supplier.
--
--   1. ANONYMOUS TO READERS, KNOWN TO SETNAYAN. A post or reply may be `posted_anonymously`. Readers see
--      "Anonymous 1", "Anonymous 2" (numbered per post, by the app). The account behind it is NEVER handed to a
--      reader's session: the public read policies below admit named rows only, and the app's server reads the
--      anonymous ones with the service role and sends out no account. A writer still reads their own rows.
--   2. A SHOP SPEAKS AS THE SHOP. An account tied to a shop cannot post anonymously — refused here, in the
--      database, whatever the browser sends.
--   3. AN ANONYMOUS COMMENT THAT NAMES A SUPPLIER IS HELD (`held_at`) for a quick look before it shows. "Names a
--      supplier" = it contains a shop's name or its setnayan.com/{shop} link (the drawing's rule). A held row files
--      one report (reason `names_a_supplier`) on the one desk, Admin › User reports. It never feeds a supplier's
--      reviews, badges or trust: those read completed bookings only (guard: lib/anonymous-comments-never-feed-
--      supplier-trust.test.ts). The writer may show it at once under their posting name instead.
--   4. A RATE LIMIT PER ACCOUNT, with an honest "slow down". The numbers live in `platform_settings` and are the
--      OWNER's: this migration ships them NULL, and while any is NULL a post or reply is REFUSED
--      (`articles_limit_not_set`) — it fails closed, it never posts unlimited.
--
-- 🔑 Privileged writers (service role, migrations, the Journal import) pass every check here, the same
-- `current_user NOT IN ('authenticated','anon')` rule as the guards of 20271355258231.
-- ============================================================================

SET LOCAL lock_timeout = '5s';

-- ---------------------------------------------------------------------------
-- 1. The columns
-- ---------------------------------------------------------------------------
ALTER TABLE public.creator_chapters
  ADD COLUMN IF NOT EXISTS posted_anonymously BOOLEAN     NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS held_at            TIMESTAMPTZ NULL;

ALTER TABLE public.creator_chapter_replies
  ADD COLUMN IF NOT EXISTS posted_anonymously BOOLEAN     NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS held_at            TIMESTAMPTZ NULL;

COMMENT ON COLUMN public.creator_chapters.posted_anonymously IS
  'TRUE = readers see "Anonymous N", never the posting name or the account (owner 5 Dec 2026). Never TRUE for an '
  'account tied to a shop (refused by trigger). A writer may change TRUE to FALSE (show it with my posting name), '
  'never back. The public read policies admit named rows only; the app reads anonymous ones server-side.';
COMMENT ON COLUMN public.creator_chapters.held_at IS
  'Set when an anonymous post names a supplier: only its writer and admins see it until a moderator shows it '
  '(Admin › User reports) or the writer posts it under their posting name. Never counts toward a supplier''s '
  'reviews, badges or trust.';
COMMENT ON COLUMN public.creator_chapter_replies.posted_anonymously IS
  'As creator_chapters.posted_anonymously, for a reply.';
COMMENT ON COLUMN public.creator_chapter_replies.held_at IS
  'As creator_chapters.held_at, for a reply.';

CREATE INDEX IF NOT EXISTS creator_chapters_held_idx
  ON public.creator_chapters (held_at) WHERE held_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS creator_chapter_replies_held_idx
  ON public.creator_chapter_replies (held_at) WHERE held_at IS NOT NULL;
-- The rate limit counts one account's recent rows.
-- Posts are counted by the time they went out (published_at, the database's clock: 20271384112618).
CREATE INDEX IF NOT EXISTS creator_chapters_user_published_idx
  ON public.creator_chapters (user_id, published_at DESC);
CREATE INDEX IF NOT EXISTS creator_chapter_replies_user_created_idx
  ON public.creator_chapter_replies (user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 2. The limits — the owner's numbers, shipped NULL (no number is typed here)
-- ---------------------------------------------------------------------------
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS articles_posts_per_window     INTEGER NULL CHECK (articles_posts_per_window IS NULL OR articles_posts_per_window > 0),
  ADD COLUMN IF NOT EXISTS articles_replies_per_window   INTEGER NULL CHECK (articles_replies_per_window IS NULL OR articles_replies_per_window > 0),
  ADD COLUMN IF NOT EXISTS articles_limit_window_minutes INTEGER NULL CHECK (articles_limit_window_minutes IS NULL OR articles_limit_window_minutes BETWEEN 1 AND 10080);

COMMENT ON COLUMN public.platform_settings.articles_posts_per_window IS
  'Articles: how many public posts one account may make inside articles_limit_window_minutes. The OWNER''s number; '
  'NULL = not set, and while any of the three is NULL every post and reply is refused (fail closed).';
COMMENT ON COLUMN public.platform_settings.articles_replies_per_window IS
  'Articles: how many replies one account may make inside articles_limit_window_minutes. The OWNER''s number; NULL = not set.';
COMMENT ON COLUMN public.platform_settings.articles_limit_window_minutes IS
  'Articles: the window, in minutes, both limits count over. The OWNER''s number; NULL = not set.';

-- ---------------------------------------------------------------------------
-- 3. Does this text name a supplier? A LIVE shop's name (4+ letters) or its setnayan.com/{shop} link.
--    (Review of #8815, 10 Dec 2026.)
--      · On word edges, never as a plain substring: a shop named with a common word would otherwise be "named" by
--        every comment that holds the word (a bell and a pinned "Reply from …" slot each time, and the hold desk
--        flooded).
--      · Live shops only (the one definition of live: verified listing AND verified state, as
--        `vendor_profiles_public_read` / isShopLive). A hidden or unapproved shop is never matched, so no answer here
--        tells anyone that a hidden shop exists.
--      · The id is internal. The browser's guards ask only yes or no (`article_text_names_a_supplier`), and only about
--        live shops, whose names are public already; no signed-in account can fish shop ids by name.
--      · When two live shops match, the older one answers, every time.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.article_text_names_shop(p_text TEXT, p_name TEXT, p_slug TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  WITH t AS (
    SELECT lower(coalesce(p_text, '')) AS s,
           lower(btrim(coalesce(p_name, ''))) AS n,
           lower(btrim(coalesce(p_slug, ''))) AS g
  )
  SELECT (
           length(t.n) >= 4
           AND position(t.n IN t.s) > 0
           AND t.s ~ ('(^|[^[:alnum:]])'
                      || regexp_replace(t.n, '([.^$*+?()\[\]{}|\\])', '\\\1', 'g')
                      || '($|[^[:alnum:]])')
         )
      OR (
           t.g <> ''
           AND position(('setnayan.com/' || t.g) IN t.s) > 0
           AND t.s ~ ('setnayan\.com/'
                      || regexp_replace(t.g, '([.^$*+?()\[\]{}|\\])', '\\\1', 'g')
                      || '($|[^a-z0-9-])')
         )
    FROM t
$$;
REVOKE ALL ON FUNCTION public.article_text_names_shop(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- Which live shop does this text name? Internal: the triggers and the bell ask it as Setnayan; no browser role may.
CREATE OR REPLACE FUNCTION public.article_names_a_supplier(p_text TEXT)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT vp.vendor_profile_id
    FROM public.vendor_profiles vp
   WHERE p_text IS NOT NULL
     AND vp.public_visibility = 'verified'::public.vendor_public_visibility
     AND vp.verification_state = 'verified'::public.vendor_verification_state
     -- A cheap first look before the word-edge test.
     AND (position(lower(btrim(coalesce(vp.business_name, ''))) IN lower(p_text)) > 0
          OR position(('setnayan.com/' || lower(coalesce(vp.business_slug, ''))) IN lower(p_text)) > 0)
     AND public.article_text_names_shop(p_text, vp.business_name, vp.business_slug)
   ORDER BY vp.created_at, vp.vendor_profile_id
   LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.article_names_a_supplier(TEXT) FROM PUBLIC, anon, authenticated;

-- The browser's guards (SECURITY INVOKER, so they run as the writer) ask only this: does the text name a live shop?
-- One boolean, about public names only; never an id.
CREATE OR REPLACE FUNCTION public.article_text_names_a_supplier(p_text TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.article_names_a_supplier(p_text) IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.article_text_names_a_supplier(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.article_text_names_a_supplier(TEXT) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Is this article open to replies and readers? One answer for every policy below, seen past the reader's own
--    RLS (an anonymous post is not in the reader's session read, but its thread is open).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.article_is_open(p_chapter_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.creator_chapters c
     WHERE c.chapter_id = p_chapter_id
       AND c.status = 'published' AND c.slug IS NOT NULL AND c.removed_at IS NULL AND c.held_at IS NULL
       AND c.published_at <= now()
       AND (c.posted_anonymously OR public.article_author_is_public(c.user_id, c.is_journal, c.posted_as_vendor_id))
  )
$$;
REVOKE ALL ON FUNCTION public.article_is_open(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.article_is_open(UUID) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. The rate limit. 'ok' · 'not_set' · 'slow_down'. SECURITY DEFINER: it reads platform_settings and counts the
--    caller's own recent rows whatever their RLS (and only the caller's: see below).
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
  v_replies INTEGER;
  v_minutes INTEGER;
  v_since   TIMESTAMPTZ;
  v_count   INTEGER;
BEGIN
  SELECT articles_posts_per_window, articles_replies_per_window, articles_limit_window_minutes
    INTO v_posts, v_replies, v_minutes
    FROM public.platform_settings WHERE id = 1;
  IF v_posts IS NULL OR v_replies IS NULL OR v_minutes IS NULL THEN
    RETURN 'not_set';
  END IF;
  -- Only ever the caller's own count: asked about anyone else, it says nothing ('ok'), so a signed-in account cannot
  -- learn whether another account posted recently. The trigger always asks about NEW.user_id, which the insert
  -- policies require to be auth.uid(); a row for someone else is refused by RLS right after.
  IF p_user_id IS DISTINCT FROM auth.uid() THEN
    RETURN 'ok';
  END IF;
  v_since := now() - make_interval(mins => v_minutes);
  IF p_kind = 'post' THEN
    SELECT count(*) INTO v_count FROM public.creator_chapters
     WHERE user_id = p_user_id AND status = 'published' AND created_at > v_since;
    RETURN CASE WHEN v_count >= v_posts THEN 'slow_down' ELSE 'ok' END;
  END IF;
  SELECT count(*) INTO v_count FROM public.creator_chapter_replies
   WHERE user_id = p_user_id AND created_at > v_since;
  RETURN CASE WHEN v_count >= v_replies THEN 'slow_down' ELSE 'ok' END;
END;
$$;
REVOKE ALL ON FUNCTION public.article_rate_limit_check(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.article_rate_limit_check(UUID, TEXT) TO authenticated;

-- SECURITY INVOKER, so `current_user` is the caller (the 2026-08-24 trap). A public post (inserted published) or
-- any reply counts; a draft does not.
CREATE OR REPLACE FUNCTION public.article_rate_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_answer TEXT;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN RETURN NEW; END IF;
  -- Through jsonb: a replies row has no `status`, and plpgsql resolves NEW.status even behind the AND.
  IF TG_TABLE_NAME = 'creator_chapters' AND (to_jsonb(NEW) ->> 'status') IS DISTINCT FROM 'published' THEN
    RETURN NEW;
  END IF;
  v_answer := public.article_rate_limit_check(
    NEW.user_id, CASE WHEN TG_TABLE_NAME = 'creator_chapters' THEN 'post' ELSE 'reply' END);
  IF v_answer = 'not_set' THEN
    RAISE EXCEPTION 'articles_limit_not_set' USING ERRCODE = 'P0001',
      HINT = 'Set the three articles_* limits in platform_settings.';
  ELSIF v_answer = 'slow_down' THEN
    RAISE EXCEPTION 'articles_slow_down' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS creator_chapters_article_rate_guard ON public.creator_chapters;
CREATE TRIGGER creator_chapters_article_rate_guard
  BEFORE INSERT ON public.creator_chapters
  FOR EACH ROW EXECUTE FUNCTION public.article_rate_guard();

DROP TRIGGER IF EXISTS creator_chapter_replies_rate_guard ON public.creator_chapter_replies;
CREATE TRIGGER creator_chapter_replies_rate_guard
  BEFORE INSERT ON public.creator_chapter_replies
  FOR EACH ROW EXECUTE FUNCTION public.article_rate_guard();

-- ---------------------------------------------------------------------------
-- 6. The guards: re-stated from 20271355258231 with the anonymous choice, the shop lock and the hold added.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.creator_chapters_article_fields_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_privileged BOOLEAN := current_user NOT IN ('authenticated', 'anon');
  v_text_changed BOOLEAN;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT v_privileged THEN
      NEW.is_journal := FALSE;
      NEW.removed_at := NULL;
      NEW.slug := NULL;           -- always minted, never typed
      NEW.posted_as_vendor_id := public.article_shop_of(NEW.user_id);
      NEW.posted_anonymously := coalesce(NEW.posted_anonymously, FALSE);
      -- 🔒 A shop speaks as the shop (owner, 5 Dec): no anonymous post from an account tied to a shop.
      IF NEW.posted_anonymously AND NEW.posted_as_vendor_id IS NOT NULL THEN
        RAISE EXCEPTION 'article_shop_speaks_as_shop' USING ERRCODE = 'P0001';
      END IF;
      NEW.held_at := CASE
        WHEN NEW.posted_anonymously
         AND public.article_text_names_a_supplier(coalesce(NEW.title, '') || ' ' || coalesce(NEW.body, ''))
        THEN now() END;
    END IF;
    IF NEW.slug IS NULL THEN
      NEW.slug := public.article_unique_slug(NEW.title, NEW.chapter_id);
    END IF;
  ELSE
    IF NOT v_privileged THEN
      NEW.is_journal := OLD.is_journal;
      NEW.removed_at := OLD.removed_at;
      NEW.slug := OLD.slug;
      NEW.posted_as_vendor_id := OLD.posted_as_vendor_id;
      -- Anonymous may become named ("Show it now with my posting name"); named never becomes anonymous.
      NEW.posted_anonymously := OLD.posted_anonymously AND coalesce(NEW.posted_anonymously, FALSE);
      v_text_changed := NEW.title IS DISTINCT FROM OLD.title OR NEW.body IS DISTINCT FROM OLD.body;
      IF OLD.posted_anonymously AND NOT NEW.posted_anonymously THEN
        NEW.held_at := NULL;      -- shown under the writer's name: nothing anonymous left to hold
      ELSIF NEW.posted_anonymously AND v_text_changed THEN
        -- An edit that adds a supplier's name is held like a new post; a hold already on stays until a moderator.
        NEW.held_at := coalesce(OLD.held_at, CASE
          WHEN public.article_text_names_a_supplier(coalesce(NEW.title, '') || ' ' || coalesce(NEW.body, ''))
          THEN now() END);
      ELSE
        NEW.held_at := OLD.held_at;
      END IF;
    END IF;
    IF NEW.slug IS NULL THEN
      NEW.slug := public.article_unique_slug(NEW.title, NEW.chapter_id);
    END IF;
  END IF;
  NEW.tags := coalesce(ARRAY(
    SELECT DISTINCT ON (t) t FROM (
      SELECT lower(btrim(x)) AS t FROM unnest(coalesce(NEW.tags, '{}'::text[])) AS x
    ) s WHERE t <> '' AND length(t) <= 30
  ), '{}'::text[]);
  RETURN NEW;
END;
$$;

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
    NEW.held_at := CASE
      WHEN NEW.posted_anonymously AND public.article_text_names_a_supplier(NEW.body) THEN now() END;
  ELSE
    NEW.chapter_id := OLD.chapter_id;
    NEW.user_id := OLD.user_id;
    NEW.posted_as_vendor_id := OLD.posted_as_vendor_id;
    NEW.removed_at := OLD.removed_at;
    NEW.posted_anonymously := OLD.posted_anonymously AND coalesce(NEW.posted_anonymously, FALSE);
    IF OLD.posted_anonymously AND NOT NEW.posted_anonymously THEN
      NEW.held_at := NULL;
    ELSIF NEW.posted_anonymously AND NEW.body IS DISTINCT FROM OLD.body THEN
      NEW.held_at := coalesce(OLD.held_at, CASE
        WHEN public.article_text_names_a_supplier(NEW.body) THEN now() END);
    ELSE
      NEW.held_at := OLD.held_at;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. A hold files ONE report on the one desk; showing it under the writer's name closes that report.
--    SECURITY DEFINER: Setnayan files it (reporter NULL), not the writer.
-- ---------------------------------------------------------------------------
ALTER TABLE public.user_reports DROP CONSTRAINT IF EXISTS user_reports_reason_check;
ALTER TABLE public.user_reports
  ADD CONSTRAINT user_reports_reason_check CHECK (
    reason = ANY (ARRAY[
      'nudity_sexual'::text,
      'violence'::text,
      'hate_harassment'::text,
      'spam'::text,
      'not_my_event'::text,
      'remove_my_likeness'::text,
      'other'::text,
      -- 2026-12-05 (Articles Stage 1): filed by Setnayan itself when an Anonymous post or reply names a supplier.
      'names_a_supplier'::text
    ])
  );

CREATE OR REPLACE FUNCTION public.article_hold_files_a_report()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_type TEXT := CASE WHEN TG_TABLE_NAME = 'creator_chapters' THEN 'chapter' ELSE 'chapter_reply' END;
  -- Read through jsonb: plpgsql cannot name NEW.reply_id on a chapters row, even inside a CASE branch.
  v_target_id   TEXT := to_jsonb(NEW) ->> CASE WHEN TG_TABLE_NAME = 'creator_chapters' THEN 'public_id' ELSE 'reply_id' END;
BEGIN
  IF NEW.held_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.held_at IS NULL) THEN
    INSERT INTO public.user_reports (reporter_user_id, event_id, target_type, target_id, reason, details)
    VALUES (NULL, NULL, v_target_type, v_target_id, 'names_a_supplier',
            'Held for a quick look: an Anonymous comment that names a supplier.');
  ELSIF TG_OP = 'UPDATE' AND OLD.held_at IS NOT NULL AND NEW.held_at IS NULL
        AND OLD.posted_anonymously AND NOT NEW.posted_anonymously THEN
    UPDATE public.user_reports
       SET status = 'dismissed',
           action_taken = 'The writer showed it under their posting name.',
           reviewed_at = now()
     WHERE target_type = v_target_type AND target_id = v_target_id
       AND reason = 'names_a_supplier' AND status = 'open';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.article_hold_files_a_report() FROM PUBLIC, anon, authenticated;

-- Not `UPDATE OF held_at`: the guard sets held_at itself when the writer only changes `posted_anonymously`, and an
-- `OF` trigger fires only for columns the statement names. The function compares OLD and NEW instead.
DROP TRIGGER IF EXISTS creator_chapters_hold_files_a_report ON public.creator_chapters;
CREATE TRIGGER creator_chapters_hold_files_a_report
  AFTER INSERT OR UPDATE ON public.creator_chapters
  FOR EACH ROW EXECUTE FUNCTION public.article_hold_files_a_report();

DROP TRIGGER IF EXISTS creator_chapter_replies_hold_files_a_report ON public.creator_chapter_replies;
CREATE TRIGGER creator_chapter_replies_hold_files_a_report
  AFTER INSERT OR UPDATE ON public.creator_chapter_replies
  FOR EACH ROW EXECUTE FUNCTION public.article_hold_files_a_report();

-- ---------------------------------------------------------------------------
-- 8. Who reads what. Named and shown rows only, for readers. A writer still reads their own (creator_owns_chapter ·
--    replies_author_reads_own, unchanged).
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS public_can_read_published_article ON public.creator_chapters;
CREATE POLICY public_can_read_published_article ON public.creator_chapters
  FOR SELECT TO anon, authenticated
  USING (
    status = 'published' AND slug IS NOT NULL AND removed_at IS NULL
    AND published_at <= now()
    AND NOT posted_anonymously AND held_at IS NULL
    AND public.article_author_is_public(user_id, is_journal, posted_as_vendor_id)
  );

-- Re-stated from 20270815042234 + the anonymous clause: an anonymous post never shows on its writer's public
-- profile — that would be the one place it could be followed back to a person.
DROP POLICY IF EXISTS public_can_read_published_chapter ON public.creator_chapters;
CREATE POLICY public_can_read_published_chapter ON public.creator_chapters
  FOR SELECT TO anon, authenticated
  USING (
    status = 'published'
    AND NOT posted_anonymously AND held_at IS NULL
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = creator_chapters.user_id
        AND u.public_profile_enabled = TRUE
    )
  );

DROP POLICY IF EXISTS replies_public_read ON public.creator_chapter_replies;
CREATE POLICY replies_public_read ON public.creator_chapter_replies
  FOR SELECT TO anon, authenticated
  USING (
    removed_at IS NULL AND held_at IS NULL AND NOT posted_anonymously
    AND public.article_is_open(chapter_id)
  );

DROP POLICY IF EXISTS replies_author_inserts ON public.creator_chapter_replies;
CREATE POLICY replies_author_inserts ON public.creator_chapter_replies
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND public.article_is_open(chapter_id)
  );

-- The writer may change who readers see (anonymous → named) on their own reply; the guard allows only that way.
GRANT UPDATE (posted_anonymously) ON public.creator_chapter_replies TO authenticated;
