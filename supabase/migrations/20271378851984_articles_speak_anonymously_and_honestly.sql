-- ============================================================================
-- 🕶 ARTICLES · STAGE 1 · HONEST ANONYMOUS COMMENTS (drawing "Articles like Reddit", owner-approved 2026-12-05)
-- ============================================================================
-- Owner, 5 Dec 2026, verbatim: "we want people to comment anonymously" · "give good and bad commentary" · "yes. we
-- always want to be honest and true" · and on the whole drawing "approve all". Spec: Setnayan-specs
-- prototypes/articles_reddit_2026-12-05/README.md § "Decided by the owner".
--
-- The five honesty rules this migration holds IN THE DATABASE (the browser writes these tables directly through
-- PostgREST, so a screen-only rule is no rule):
--   1. ANONYMOUS TO READERS, KNOWN TO SETNAYAN. `is_anonymous` on a post and on a reply. The account stays on the
--      row (user_id), so Report, blocks and the supplier rule still work. An anonymous row is NOT readable through
--      the public policies at all: its user_id would let anyone follow "Anonymous 2" from post to post. The
--      Articles server reads anonymous rows with the service role through ONE shared filter and never sends the
--      account to the browser (lib/articles.server.ts, lib/public-articles.ts).
--   2. A SHOP SPEAKS AS THE SHOP. An account tied to a shop can never be anonymous: the guard forces it off, and a
--      CHECK makes the pair impossible even for a privileged writer.
--   3. AN ANONYMOUS COMMENT THAT NAMES A SUPPLIER IS HELD. "Names" = a shop's business name on word edges, or its
--      setnayan.com/{business_slug} link (the drawing's rule). Held = only the writer reads it; a row lands on the
--      ONE moderation desk (user_reports, reason 'names_a_supplier', no reporter: Setnayan filed it). The writer may
--      "Show it now with my posting name" (is_anonymous → false clears the hold). Nothing here, or anywhere, feeds a
--      supplier's reviews, badges or trust from these tables (guard: articles-never-feed-supplier-trust.test.ts).
--   4. THE RATE LIMIT IS THE OWNER'S. Two platform_settings columns, NULL until the owner sets them. While either is
--      NULL a signed-in post or reply is REFUSED with `articles_rate_limit_unset` (fail closed, plain reason); over
--      the limit it is refused with `articles_slow_down`. No number is written in this file or in code.
--   5. THE TEAM SEES THE ACCOUNT behind a held or reported anonymous row, on Admin › User reports only.
--
-- "Privileged" is `current_user NOT IN ('authenticated','anon')`, as in 20271355258231 (the replay lesson): the
-- Journal import and the service role are never rate limited, held or flipped.
-- ============================================================================

SET LOCAL lock_timeout = '5s';

-- ---------------------------------------------------------------------------
-- 1. The identity and the hold, on posts and replies
-- ---------------------------------------------------------------------------
ALTER TABLE public.creator_chapters
  ADD COLUMN IF NOT EXISTS is_anonymous   BOOLEAN     NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS held_at        TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS held_vendor_id UUID        NULL
                             REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE SET NULL;

ALTER TABLE public.creator_chapter_replies
  ADD COLUMN IF NOT EXISTS is_anonymous   BOOLEAN     NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS held_at        TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS held_vendor_id UUID        NULL
                             REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE SET NULL;

-- A shop is never anonymous · the Journal is never anonymous · only an anonymous row can be held.
ALTER TABLE public.creator_chapters DROP CONSTRAINT IF EXISTS creator_chapters_a_shop_is_never_anonymous;
ALTER TABLE public.creator_chapters
  ADD CONSTRAINT creator_chapters_a_shop_is_never_anonymous
  CHECK (NOT (is_anonymous AND (posted_as_vendor_id IS NOT NULL OR is_journal)));
ALTER TABLE public.creator_chapters DROP CONSTRAINT IF EXISTS creator_chapters_only_anonymous_is_held;
ALTER TABLE public.creator_chapters
  ADD CONSTRAINT creator_chapters_only_anonymous_is_held
  CHECK (held_at IS NULL OR is_anonymous);

ALTER TABLE public.creator_chapter_replies DROP CONSTRAINT IF EXISTS creator_chapter_replies_a_shop_is_never_anonymous;
ALTER TABLE public.creator_chapter_replies
  ADD CONSTRAINT creator_chapter_replies_a_shop_is_never_anonymous
  CHECK (NOT (is_anonymous AND posted_as_vendor_id IS NOT NULL));
ALTER TABLE public.creator_chapter_replies DROP CONSTRAINT IF EXISTS creator_chapter_replies_only_anonymous_is_held;
ALTER TABLE public.creator_chapter_replies
  ADD CONSTRAINT creator_chapter_replies_only_anonymous_is_held
  CHECK (held_at IS NULL OR is_anonymous);

CREATE INDEX IF NOT EXISTS creator_chapters_held_idx
  ON public.creator_chapters (held_at) WHERE held_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS creator_chapter_replies_held_idx
  ON public.creator_chapter_replies (held_at) WHERE held_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS creator_chapters_user_created_idx
  ON public.creator_chapters (user_id, created_at);
CREATE INDEX IF NOT EXISTS creator_chapter_replies_user_created_idx
  ON public.creator_chapter_replies (user_id, created_at);

COMMENT ON COLUMN public.creator_chapters.is_anonymous IS
  'TRUE = readers see "Anonymous N" (a fresh number in every post), never the posting name (owner 2026-12-05). The '
  'account stays on the row for Report and moderation. Never TRUE for a shop or the Journal (CHECK). Not readable '
  'through the public policies: the Articles server reads it with the service role and never sends user_id.';
COMMENT ON COLUMN public.creator_chapters.held_at IS
  'Set by trigger when an ANONYMOUS post names a supplier (shop name or setnayan.com page link). While set, only the '
  'writer and admins read it. Cleared by an admin (Show it) or by the writer showing it under their posting name.';
COMMENT ON COLUMN public.creator_chapters.held_vendor_id IS
  'The shop the held words named. Moderation context only: it never feeds that shop''s reviews, badges or trust.';
COMMENT ON COLUMN public.creator_chapter_replies.is_anonymous IS 'As creator_chapters.is_anonymous, for a reply.';
COMMENT ON COLUMN public.creator_chapter_replies.held_at IS 'As creator_chapters.held_at, for a reply.';
COMMENT ON COLUMN public.creator_chapter_replies.held_vendor_id IS 'As creator_chapters.held_vendor_id, for a reply.';

-- ---------------------------------------------------------------------------
-- 2. The owner's rate limit (NULL = not set = posting is paused; never a default)
-- ---------------------------------------------------------------------------
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS article_write_limit          INTEGER NULL,
  ADD COLUMN IF NOT EXISTS article_write_window_minutes INTEGER NULL;

ALTER TABLE public.platform_settings DROP CONSTRAINT IF EXISTS platform_settings_article_write_limit_range;
ALTER TABLE public.platform_settings
  ADD CONSTRAINT platform_settings_article_write_limit_range
  CHECK (article_write_limit IS NULL OR article_write_limit BETWEEN 1 AND 1000);
ALTER TABLE public.platform_settings DROP CONSTRAINT IF EXISTS platform_settings_article_write_window_range;
ALTER TABLE public.platform_settings
  ADD CONSTRAINT platform_settings_article_write_window_range
  CHECK (article_write_window_minutes IS NULL OR article_write_window_minutes BETWEEN 1 AND 1440);

COMMENT ON COLUMN public.platform_settings.article_write_limit IS
  'Articles: how many posts + replies one account may send inside the window (owner''s number, 2026-12-05). NULL = '
  'not set: every signed-in post and reply is refused with a plain reason until the owner sets it (fail closed).';
COMMENT ON COLUMN public.platform_settings.article_write_window_minutes IS
  'Articles: the window, in minutes, for article_write_limit. NULL = not set (see article_write_limit).';

-- ---------------------------------------------------------------------------
-- 3. The one desk gains a reason Setnayan files itself. Re-listed from the LIVE constraint
--    (20271179297156, the last to define it) + 'names_a_supplier'.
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
      -- 2026-12-05 Articles Stage 1: an anonymous post or reply named a supplier and waits for a quick look.
      -- Filed by the trigger below, with no reporter.
      'names_a_supplier'::text
    ])
  );

-- ---------------------------------------------------------------------------
-- 4. Helpers
-- ---------------------------------------------------------------------------
-- 4a. Which shop do these words name? A business name on word edges (case ignored, 4+ letters so "Tala" counts but a
--     two-letter name never matches every post), or its setnayan.com/{slug} link. SECURITY DEFINER: the answer must
--     not depend on which shops the writer's own RLS can see. Returns ONE shop (the first found) or NULL.
CREATE OR REPLACE FUNCTION public.article_named_shop(p_text TEXT)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH t AS (SELECT lower(coalesce(p_text, '')) AS s)
  SELECT vp.vendor_profile_id
    FROM public.vendor_profiles vp, t
   WHERE (
           length(btrim(coalesce(vp.business_name, ''))) >= 4
           AND position(lower(btrim(vp.business_name)) IN t.s) > 0
           AND t.s ~ ('(^|[^[:alnum:]])'
                      || regexp_replace(lower(btrim(vp.business_name)), '([.^$*+?()\[\]{}|\\])', '\\\1', 'g')
                      || '($|[^[:alnum:]])')
         )
      OR (
           coalesce(vp.business_slug, '') <> ''
           AND position('setnayan.com/' || lower(vp.business_slug) IN t.s) > 0
           AND t.s ~ ('setnayan\.com/'
                      || regexp_replace(lower(vp.business_slug), '([.^$*+?()\[\]{}|\\])', '\\\1', 'g')
                      || '($|[^a-z0-9-])')
         )
   ORDER BY vp.created_at
   LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.article_named_shop(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.article_named_shop(TEXT) TO authenticated;

-- 4b. The rate gate. Reads the owner's two numbers and the writer's own posts + replies in the window. Raises
--     `articles_rate_limit_unset` while either number is missing, `articles_slow_down` over the limit. SECURITY
--     DEFINER so the count sees both tables whatever the writer's RLS; it counts by created_at (the writer cannot
--     type it to a past time and escape: created_at defaults to now() and nothing reads a typed value here).
CREATE OR REPLACE FUNCTION public.article_write_gate(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit  INTEGER;
  v_window INTEGER;
  v_since  TIMESTAMPTZ;
  v_count  INTEGER;
BEGIN
  -- It answers only about the caller's own account: a signed-in person calling it with someone else's id would
  -- otherwise learn whether that account posted lately. The guards only call it for a browser writer, whose row
  -- policy already pins user_id = auth.uid(), so this never refuses a real post. (Keyed on auth.uid(), not
  -- current_user: inside SECURITY DEFINER current_user is the owner. A service-role caller carries no uid.)
  IF auth.uid() IS NOT NULL AND p_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'articles_rate_gate_self_only' USING ERRCODE = '42501';
  END IF;
  SELECT article_write_limit, article_write_window_minutes INTO v_limit, v_window
    FROM public.platform_settings WHERE id = 1;
  IF v_limit IS NULL OR v_window IS NULL THEN
    RAISE EXCEPTION 'articles_rate_limit_unset' USING ERRCODE = 'P0001',
      HINT = 'The owner has not set platform_settings.article_write_limit and article_write_window_minutes yet.';
  END IF;
  v_since := now() - make_interval(mins => v_window);
  SELECT (SELECT count(*) FROM public.creator_chapters c
           WHERE c.user_id = p_user_id AND c.status = 'published' AND c.created_at >= v_since)
       + (SELECT count(*) FROM public.creator_chapter_replies r
           WHERE r.user_id = p_user_id AND r.created_at >= v_since)
    INTO v_count;
  IF v_count >= v_limit THEN
    RAISE EXCEPTION 'articles_slow_down' USING ERRCODE = 'P0001';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.article_write_gate(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.article_write_gate(UUID) TO authenticated;

-- 4c. Is this article open to read and to reply to, as a whole? Published · has an address · not taken down · its
--     day has come · not held · and either anonymous or by an author readers may see (the 20271355258231 rule).
--     SECURITY DEFINER returning a boolean, never a row, because the reply policies must not depend on whether the
--     caller can read the article row itself (an anonymous article is not readable through the public policy).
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
       AND c.status = 'published' AND c.slug IS NOT NULL AND c.removed_at IS NULL
       AND c.published_at <= now()
       AND c.held_at IS NULL
       AND (c.is_anonymous OR public.article_author_is_public(c.user_id, c.is_journal, c.posted_as_vendor_id))
  )
$$;
REVOKE ALL ON FUNCTION public.article_is_open(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.article_is_open(UUID) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. The guards, re-stated from 20271355258231 (the only file that defines them) + the Stage 1 rules
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.creator_chapters_article_fields_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_privileged BOOLEAN := current_user NOT IN ('authenticated', 'anon');
  v_shop UUID;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT v_privileged THEN
      NEW.is_journal := FALSE;
      NEW.removed_at := NULL;
      NEW.slug := NULL;           -- always minted, never typed
      NEW.posted_as_vendor_id := public.article_shop_of(NEW.user_id);
      -- 🕶 A shop speaks as the shop: no Anonymous choice for an account tied to one.
      IF NEW.posted_as_vendor_id IS NOT NULL THEN NEW.is_anonymous := FALSE; END IF;
      NEW.held_at := NULL;
      NEW.held_vendor_id := NULL;
      IF NEW.status = 'published' THEN
        PERFORM public.article_write_gate(NEW.user_id);
      END IF;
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
      -- The writer may stop being anonymous (show it under their posting name), never start: a row read as a name
      -- does not later vanish behind a mask.
      NEW.is_anonymous := OLD.is_anonymous AND NEW.is_anonymous;
      IF NEW.is_anonymous THEN
        NEW.held_at := OLD.held_at;
        NEW.held_vendor_id := OLD.held_vendor_id;
      ELSE
        NEW.held_at := NULL;      -- shown under a name: nothing is anonymous, nothing to hold
        NEW.held_vendor_id := NULL;
      END IF;
      IF NEW.status = 'published' AND OLD.status IS DISTINCT FROM 'published' THEN
        PERFORM public.article_write_gate(NEW.user_id);
      END IF;
    END IF;
    IF NEW.slug IS NULL THEN
      NEW.slug := public.article_unique_slug(NEW.title, NEW.chapter_id);
    END IF;
  END IF;
  -- 🕶 The hold: an anonymous, published post that names a supplier waits for a quick look. Checked on insert and
  -- whenever the words change (an edit cannot slip a name in after a release).
  IF NOT v_privileged AND NEW.is_anonymous AND NEW.status = 'published' AND NEW.held_at IS NULL
     AND (TG_OP = 'INSERT' OR NEW.title IS DISTINCT FROM OLD.title OR NEW.body IS DISTINCT FROM OLD.body
          OR OLD.status IS DISTINCT FROM 'published') THEN
    v_shop := public.article_named_shop(coalesce(NEW.title, '') || E'\n' || coalesce(NEW.body, ''));
    IF v_shop IS NOT NULL THEN
      NEW.held_at := now();
      NEW.held_vendor_id := v_shop;
    END IF;
  END IF;
  -- Tags are stored the way they are matched: trimmed, lower-case, de-duplicated, empties dropped.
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
  v_shop UUID;
BEGIN
  IF v_privileged THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.removed_at := NULL;
    NEW.posted_as_vendor_id := public.article_shop_of(NEW.user_id);
    IF NEW.posted_as_vendor_id IS NOT NULL THEN NEW.is_anonymous := FALSE; END IF;
    NEW.held_at := NULL;
    NEW.held_vendor_id := NULL;
    PERFORM public.article_write_gate(NEW.user_id);
  ELSE
    NEW.chapter_id := OLD.chapter_id;
    NEW.user_id := OLD.user_id;
    NEW.posted_as_vendor_id := OLD.posted_as_vendor_id;
    NEW.removed_at := OLD.removed_at;
    NEW.is_anonymous := OLD.is_anonymous AND NEW.is_anonymous;
    IF NEW.is_anonymous THEN
      NEW.held_at := OLD.held_at;
      NEW.held_vendor_id := OLD.held_vendor_id;
    ELSE
      NEW.held_at := NULL;
      NEW.held_vendor_id := NULL;
    END IF;
  END IF;
  IF NEW.is_anonymous AND NEW.held_at IS NULL
     AND (TG_OP = 'INSERT' OR NEW.body IS DISTINCT FROM OLD.body) THEN
    v_shop := public.article_named_shop(NEW.body);
    IF v_shop IS NOT NULL THEN
      NEW.held_at := now();
      NEW.held_vendor_id := v_shop;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 5b. The desk row. AFTER the row is written: a hold that starts files one open report (reason 'names_a_supplier',
--     no reporter: Setnayan filed it); a hold the WRITER ends by showing their name closes its open report.
--     An admin's Show it / Hide goes through Admin › User reports, which resolves the report itself.
--     SECURITY DEFINER: the writer has no right to write user_reports rows without a reporter, and must not.
CREATE OR REPLACE FUNCTION public.article_hold_reaches_the_desk()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_type   TEXT;
  v_target TEXT;
BEGIN
  -- IF, never one CASE: PL/pgSQL resolves every field a CASE names, and a reply row has no public_id.
  -- A post is reported by its public_id and a reply by its reply_id, as the shipped Report sheet does.
  IF TG_TABLE_NAME = 'creator_chapters' THEN
    v_type := 'chapter';
    v_target := to_jsonb(NEW) ->> 'public_id';
  ELSE
    v_type := 'chapter_reply';
    v_target := to_jsonb(NEW) ->> 'reply_id';
  END IF;
  IF NEW.held_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.held_at IS NULL) THEN
    INSERT INTO public.user_reports (event_id, target_type, target_id, reason, details)
    VALUES (NULL, v_type, v_target, 'names_a_supplier',
            'Held automatically: an Anonymous ' || CASE WHEN v_type = 'chapter' THEN 'post' ELSE 'reply' END
            || ' names a supplier. It shows only after a quick look.');
  ELSIF TG_OP = 'UPDATE' AND OLD.held_at IS NOT NULL AND NEW.held_at IS NULL AND NOT NEW.is_anonymous THEN
    UPDATE public.user_reports
       SET status = 'dismissed',
           action_taken = 'The writer showed it with their posting name.',
           reviewed_at = now()
     WHERE target_type = v_type AND target_id = v_target
       AND reason = 'names_a_supplier' AND status = 'open';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.article_hold_reaches_the_desk() FROM PUBLIC, anon, authenticated;

-- Two triggers with WHEN, never `UPDATE OF held_at`: the writer's flip sets held_at inside the BEFORE guard, and a
-- column-list trigger fires only for columns named in the UPDATE statement itself.
DROP TRIGGER IF EXISTS creator_chapters_hold_reaches_the_desk ON public.creator_chapters;
DROP TRIGGER IF EXISTS creator_chapters_hold_reaches_the_desk_ins ON public.creator_chapters;
CREATE TRIGGER creator_chapters_hold_reaches_the_desk_ins
  AFTER INSERT ON public.creator_chapters
  FOR EACH ROW WHEN (NEW.held_at IS NOT NULL)
  EXECUTE FUNCTION public.article_hold_reaches_the_desk();
DROP TRIGGER IF EXISTS creator_chapters_hold_reaches_the_desk_upd ON public.creator_chapters;
CREATE TRIGGER creator_chapters_hold_reaches_the_desk_upd
  AFTER UPDATE ON public.creator_chapters
  FOR EACH ROW WHEN (OLD.held_at IS DISTINCT FROM NEW.held_at)
  EXECUTE FUNCTION public.article_hold_reaches_the_desk();

-- Two triggers with WHEN, never `UPDATE OF held_at`: the writer's flip sets held_at inside the BEFORE guard, and a
-- column-list trigger fires only for columns named in the UPDATE statement itself.
DROP TRIGGER IF EXISTS creator_chapter_replies_hold_reaches_the_desk ON public.creator_chapter_replies;
DROP TRIGGER IF EXISTS creator_chapter_replies_hold_reaches_the_desk_ins ON public.creator_chapter_replies;
CREATE TRIGGER creator_chapter_replies_hold_reaches_the_desk_ins
  AFTER INSERT ON public.creator_chapter_replies
  FOR EACH ROW WHEN (NEW.held_at IS NOT NULL)
  EXECUTE FUNCTION public.article_hold_reaches_the_desk();
DROP TRIGGER IF EXISTS creator_chapter_replies_hold_reaches_the_desk_upd ON public.creator_chapter_replies;
CREATE TRIGGER creator_chapter_replies_hold_reaches_the_desk_upd
  AFTER UPDATE ON public.creator_chapter_replies
  FOR EACH ROW WHEN (OLD.held_at IS DISTINCT FROM NEW.held_at)
  EXECUTE FUNCTION public.article_hold_reaches_the_desk();

-- The writer flips `is_anonymous` (Show it now with my posting name): the reply column grant gains it. Posts carry
-- table-level privileges only (20271140092009), so they need no grant.
GRANT UPDATE (body, updated_at, is_anonymous) ON public.creator_chapter_replies TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. Who reads what. An anonymous row leaves every public policy (its user_id must never reach a reader); a held
--    row is read by its writer (creator_owns_chapter / replies_author_reads_own) and admins only.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS public_can_read_published_article ON public.creator_chapters;
CREATE POLICY public_can_read_published_article ON public.creator_chapters
  FOR SELECT TO anon, authenticated
  USING (
    status = 'published' AND slug IS NOT NULL AND removed_at IS NULL
    AND published_at <= now()
    AND NOT is_anonymous
    AND public.article_author_is_public(user_id, is_journal, posted_as_vendor_id)
  );

-- Re-stated from 20270815042234 (the last to define it) + NOT is_anonymous: an anonymous article by a person with a
-- public profile must not be readable through the profile rule either.
DROP POLICY IF EXISTS public_can_read_published_chapter ON public.creator_chapters;
CREATE POLICY public_can_read_published_chapter ON public.creator_chapters
  FOR SELECT TO anon, authenticated
  USING (
    status = 'published'
    AND NOT is_anonymous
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
    removed_at IS NULL
    AND NOT is_anonymous
    AND public.article_is_open(chapter_id)
  );

-- Signing in is required to reply (TO authenticated); the article must be open, anonymous articles included.
DROP POLICY IF EXISTS replies_author_inserts ON public.creator_chapter_replies;
CREATE POLICY replies_author_inserts ON public.creator_chapter_replies
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND public.article_is_open(chapter_id)
  );
