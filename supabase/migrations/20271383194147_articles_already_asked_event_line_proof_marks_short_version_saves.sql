-- articles_already_asked_event_line_proof_marks_short_version_saves
-- Created via `pnpm migration:new`. Prefix auto-allocated to sort AFTER every
-- existing migration. KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied):
--   • CREATE TABLE IF NOT EXISTS …   (+ ALTER TABLE … ENABLE ROW LEVEL SECURITY in the SAME migration)
--   • ALTER TABLE … ADD COLUMN IF NOT EXISTS …
--   • CREATE INDEX IF NOT EXISTS …
--   • CREATE OR REPLACE FUNCTION …
--   • DROP POLICY IF EXISTS … ; CREATE POLICY …   (policies have no IF NOT EXISTS)

--
-- ARTICLES LIKE REDDIT · STAGE 5b (drawing 5 Dec 2026, Setnayan-specs PR #74, owner "approve all"; screens 25 · 26 ·
-- 28 · 29 · 32 · 33 · 35 · 36). Five of the eight additions, each read from real data and decided in the database:
--
--   1 · "Already asked?"  — while a title is typed, up to three open posts with the same words. It only suggests.
--   2 · The event line     — "Wedding · about 150 guests · Tagaytay · March", read from the writer's OWN event
--                            (ranges and the month only), never typed; and "Like my event" matches its type.
--   3 · Proof marks        — "Hosted a wedding on Setnayan", "Booked this supplier · completed". Off by default; words
--                            only. "Booked" only on a comment that names that supplier.
--   4 · The short version  — Setnayan AI's three lines over a thread of five replies or more, stored here by the
--                            server alone (no browser writes it).
--   5 · Save to my event   — a post or a reply saved as a Checklist task of the person's own event, with the way back.

-- ── 1 · "Already asked?" ──────────────────────────────────────────────────────────────────────────────────────────
-- Words of four letters or more, matched against open posts' titles (the same "open" rule a reply uses:
-- `article_is_open`). A title of two or more such words needs two of them; one word needs that one. Title, address,
-- space and the shown-reply count only: never a writer.
CREATE OR REPLACE FUNCTION public.article_similar_posts(p_title TEXT)
RETURNS TABLE (slug TEXT, title TEXT, space_key TEXT, replies INTEGER)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH words AS (
    SELECT DISTINCT w
      FROM regexp_split_to_table(lower(left(coalesce(p_title, ''), 160)), '[^a-z0-9ñ]+') AS w
     WHERE length(w) >= 4
     LIMIT 12
  ), n AS (SELECT count(*)::int AS k FROM words)
  SELECT c.slug, c.title, c.space_key,
         (SELECT count(*)::int FROM public.creator_chapter_replies r
           WHERE r.chapter_id = c.chapter_id AND r.removed_at IS NULL AND r.held_at IS NULL)
    FROM public.creator_chapters c
   CROSS JOIN n
   CROSS JOIN LATERAL (SELECT count(*)::int AS hits FROM words WHERE lower(c.title) LIKE '%' || words.w || '%') h
   WHERE n.k > 0
     AND c.status = 'published' AND c.removed_at IS NULL AND c.held_at IS NULL
     AND h.hits >= LEAST(2, n.k)
     AND public.article_is_open(c.chapter_id)
   ORDER BY h.hits DESC, c.published_at DESC
   LIMIT 3
$$;
REVOKE ALL ON FUNCTION public.article_similar_posts(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.article_similar_posts(TEXT) TO authenticated;

-- ── 2 · The event line ────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.creator_chapters ADD COLUMN IF NOT EXISTS event_line_type TEXT NULL;
ALTER TABLE public.creator_chapters ADD COLUMN IF NOT EXISTS event_line_pax INTEGER NULL;
ALTER TABLE public.creator_chapters ADD COLUMN IF NOT EXISTS event_line_region TEXT NULL;
ALTER TABLE public.creator_chapters ADD COLUMN IF NOT EXISTS event_line_month SMALLINT NULL;
COMMENT ON COLUMN public.creator_chapters.event_line_type IS
  'Articles Stage 5b: the writer''s own event type, stamped from their event when they chose "Add my event" (never typed). '
  'NULL = no event line. With event_line_pax (rounded to 50), event_line_region (a region code) and event_line_month '
  '(1–12): ranges and the month only — never the date, the names or the venue. Fixed at posting.';
CREATE INDEX IF NOT EXISTS creator_chapters_event_line_type_idx
  ON public.creator_chapters (event_line_type) WHERE event_line_type IS NOT NULL;

-- The person's event for the line: the next one they host, else the latest; never an archived or unnamed type.
CREATE OR REPLACE FUNCTION public.article_my_event(p_user_id UUID)
RETURNS TABLE (event_type TEXT, pax_about INTEGER, region TEXT, month SMALLINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT e.event_type::text,
         CASE WHEN coalesce(e.estimated_pax, 0) <= 0 THEN NULL
              ELSE GREATEST(50, (round(e.estimated_pax / 50.0) * 50)::int) END,
         NULLIF(btrim(e.region), ''),
         CASE WHEN e.event_date IS NULL THEN NULL ELSE extract(month FROM e.event_date)::smallint END
    FROM public.event_members m
    JOIN public.events e ON e.event_id = m.event_id
   WHERE m.user_id = p_user_id
     AND m.member_type = 'couple'
     AND NOT coalesce(e.archived, FALSE)
     AND e.event_type::text <> 'unspecified'
   ORDER BY (e.event_date IS NOT NULL AND e.event_date >= current_date) DESC,
            CASE WHEN e.event_date >= current_date THEN e.event_date END ASC NULLS LAST,
            e.event_date DESC NULLS LAST
   LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.article_my_event(UUID) FROM PUBLIC, anon, authenticated;

-- What the Write sheet offers the signed-in person: their own line, nobody else's.
CREATE OR REPLACE FUNCTION public.article_my_event_line()
RETURNS TABLE (event_type TEXT, pax_about INTEGER, region TEXT, month SMALLINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT * FROM public.article_my_event(auth.uid())
$$;
REVOKE ALL ON FUNCTION public.article_my_event_line() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.article_my_event_line() TO authenticated;

-- The line is stamped from the writer's own event: a part the writer kept (non-NULL) takes the event's TRUE value; a
-- part they left out stays NULL; a shop or a Journal post gets none. After posting it never changes.
-- 🕶 An Anonymous post never carries one (review of #8815, 10 Dec 2026): "Wedding · about 150 guests · Tagaytay ·
-- March" is enough for a supplier who served that event to know who wrote it. Whatever is sent, the four parts are NULL.
-- Named to fire AFTER creator_chapters_article_fields_guard (BEFORE triggers run by name), so the shop and the
-- anonymous choice are known.
CREATE OR REPLACE FUNCTION public.creator_chapters_event_line_stamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v RECORD;
BEGIN
  IF coalesce(NEW.posted_anonymously, FALSE) THEN
    NEW.event_line_type := NULL;
    NEW.event_line_pax := NULL;
    NEW.event_line_region := NULL;
    NEW.event_line_month := NULL;
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    NEW.event_line_type := OLD.event_line_type;
    NEW.event_line_pax := OLD.event_line_pax;
    NEW.event_line_region := OLD.event_line_region;
    NEW.event_line_month := OLD.event_line_month;
    RETURN NEW;
  END IF;
  IF NEW.event_line_type IS NOT NULL AND NEW.posted_as_vendor_id IS NULL AND NOT coalesce(NEW.is_journal, FALSE) THEN
    SELECT * INTO v FROM public.article_my_event(NEW.user_id);
    IF FOUND THEN
      NEW.event_line_type := v.event_type;
      NEW.event_line_pax := CASE WHEN NEW.event_line_pax IS NOT NULL THEN v.pax_about END;
      NEW.event_line_region := CASE WHEN NEW.event_line_region IS NOT NULL THEN v.region END;
      NEW.event_line_month := CASE WHEN NEW.event_line_month IS NOT NULL THEN v.month END;
      RETURN NEW;
    END IF;
  END IF;
  NEW.event_line_type := NULL;
  NEW.event_line_pax := NULL;
  NEW.event_line_region := NULL;
  NEW.event_line_month := NULL;
  RETURN NEW;
END;
$$;
-- A trigger function: it fires on the table's writes and is never called by name, so no role may call it.
REVOKE ALL ON FUNCTION public.creator_chapters_event_line_stamp() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS creator_chapters_event_line_stamp ON public.creator_chapters;
CREATE TRIGGER creator_chapters_event_line_stamp
  BEFORE INSERT OR UPDATE ON public.creator_chapters
  FOR EACH ROW EXECUTE FUNCTION public.creator_chapters_event_line_stamp();

-- ── 3 · Proof marks ───────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS article_proof_marks BOOLEAN NOT NULL DEFAULT FALSE;
COMMENT ON COLUMN public.users.article_proof_marks IS
  'Articles Stage 5b: "Show my proof mark" — the person''s own switch (off by default) for the marks read from their own '
  'events (article_proof_marks()). Never their name, never a number.';

-- The marks on one post's writers who switched them on. A person (never a shop) who hosted an event that has passed:
-- "hosted" with its type; and "booked" when this very post or reply names a supplier booked for one of those events.
-- Server only (the service role reads it for the page); the browser never asks.
-- 🕶 Never on an Anonymous post or reply (review of #8815, 10 Dec 2026): the switch is account-wide, and "Booked this
-- supplier · completed" with the event type lets that supplier narrow down who wrote an anonymous complaint.
CREATE OR REPLACE FUNCTION public.article_proof_marks(p_chapter_id UUID)
RETURNS TABLE (reply_id UUID, mark TEXT, event_type TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH rows AS (
    SELECT NULL::uuid AS reply_id, c.user_id, c.body, c.posted_as_vendor_id
      FROM public.creator_chapters c
     WHERE c.chapter_id = p_chapter_id AND NOT c.is_journal AND NOT c.posted_anonymously
    UNION ALL
    SELECT r.reply_id, r.user_id, r.body, r.posted_as_vendor_id
      FROM public.creator_chapter_replies r
     WHERE r.chapter_id = p_chapter_id AND r.removed_at IS NULL AND NOT r.posted_anonymously
  ), opted AS (
    SELECT x.* FROM rows x JOIN public.users u ON u.user_id = x.user_id
     WHERE u.article_proof_marks AND x.posted_as_vendor_id IS NULL
  ), done AS (
    SELECT m.user_id, e.event_id, e.event_type::text AS event_type, e.event_date
      FROM public.event_members m
      JOIN public.events e ON e.event_id = m.event_id
     WHERE m.member_type = 'couple'
       AND e.event_date < current_date
       AND e.event_type::text <> 'unspecified'
       AND m.user_id IN (SELECT o.user_id FROM opted o)
  )
  SELECT o.reply_id, CASE WHEN b.yes THEN 'booked' ELSE 'hosted' END, h.event_type
    FROM opted o
   CROSS JOIN LATERAL (
     SELECT d.event_type FROM done d WHERE d.user_id = o.user_id ORDER BY d.event_date DESC LIMIT 1
   ) h
   CROSS JOIN LATERAL (
     SELECT EXISTS (
       SELECT 1 FROM done d
         JOIN public.event_vendors ev ON ev.event_id = d.event_id
        WHERE d.user_id = o.user_id
          AND ev.marketplace_vendor_id IS NOT NULL
          AND ev.status::text = ANY (public.booked_event_vendor_statuses())
          AND public.article_names_shop(o.body, ev.marketplace_vendor_id)
     ) AS yes
   ) b
$$;
REVOKE ALL ON FUNCTION public.article_proof_marks(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.article_proof_marks(UUID) TO service_role;

-- ── 4 · The short version ─────────────────────────────────────────────────────────────────────────────────────────
-- Up to three lines, each with the replies it came from: [{"text": "...", "replies": ["<reply_id>", ...]}, ...].
-- Written and read by the server alone (RLS on, no policy: the browser has no door), remade when the thread grows.
-- Every TRY is recorded before the model is asked (`tried_at`, `tried_reply_count`; review of #8815, 10 Dec 2026), and
-- the server claims a try with one conditional write, so a failed answer is not asked again on every page view and two
-- readers arriving together start one call, not two. `lines` stays NULL until a try passes its check; a later failed
-- try keeps the lines a good one stored.
CREATE TABLE IF NOT EXISTS public.article_short_versions (
  chapter_id        UUID        PRIMARY KEY REFERENCES public.creator_chapters(chapter_id) ON DELETE CASCADE,
  lines             JSONB       NULL CHECK (lines IS NULL OR (jsonb_typeof(lines) = 'array' AND jsonb_array_length(lines) BETWEEN 1 AND 3)),
  reply_count       INTEGER     NULL CHECK (reply_count IS NULL OR reply_count >= 0),
  made_at           TIMESTAMPTZ NULL DEFAULT now(),
  tried_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  tried_reply_count INTEGER     NOT NULL DEFAULT 0 CHECK (tried_reply_count >= 0),
  CHECK ((lines IS NULL) = (reply_count IS NULL))
);
ALTER TABLE public.article_short_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.article_short_versions FROM anon, authenticated;
COMMENT ON TABLE public.article_short_versions IS
  'Articles Stage 5b: "The short version" by Setnayan AI — three lines over a thread of five shown replies or more, '
  'each naming the replies it came from. Server-only (written by lib/article-short-version.server.ts, read by '
  'articleBySlug); remade when the thread has grown. It adds nothing that is not in the replies.';

-- ── 5 · Save to my event ──────────────────────────────────────────────────────────────────────────────────────────
-- A saved post or reply becomes a real task on the event's Checklist (Planning › To do), carrying the way back.
ALTER TABLE public.event_checklist_items ADD COLUMN IF NOT EXISTS source_href TEXT NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'event_checklist_items_source_href_shape') THEN
    ALTER TABLE public.event_checklist_items ADD CONSTRAINT event_checklist_items_source_href_shape
      CHECK (source_href IS NULL OR source_href ~ '^/articles/[a-z0-9][a-z0-9-]{0,200}(#reply-[0-9a-f-]{36})?$');
  END IF;
END;
$$;
COMMENT ON COLUMN public.event_checklist_items.source_href IS
  'Articles Stage 5b "Save to my event": the post (or #reply-…) this task was saved from, so Planning can lead back to '
  'it. Only an /articles/ address is accepted. NULL for every other task.';
