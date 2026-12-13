-- ═══════════════════════════════════════════════════════════════════════════
-- EVERY PHOTO CARRIES THE DATE IT WAS TAKEN (owner 13 Dec 2026)
-- ═══════════════════════════════════════════════════════════════════════════
--
-- 👤 OWNER, verbatim: "Can we still detect the dates, so they are albumed together?" — after ruling that Papic runs
-- at most six months before the event and "anything before that, they can add it manually". One album per event
-- (the owner confirmed shower and wedding photos are one album), grouped and sorted into DAY sections by the date a
-- photo was TAKEN, preparations first.
--
-- 🔑 TWO NEW COLUMNS, ON THE THREE TABLES THE ALBUM READS (`fetchPapicGallery`): `papic_photos` (seat cameras and the
-- host's own uploads), `papic_guest_captures` (guests' cameras and phone uploads), `vendor_papic_captures` (a
-- booked supplier's camera).
--
--   taken_at          when the photo was taken, as far as we know
--   taken_at_source   how we know: 'shutter' (the camera's own shutter: `captured_at`) · 'exif' (the file's EXIF
--                     DateTimeOriginal, or a video's own creation time) · 'file_modified' (the file's lastModified,
--                     when it carries no EXIF) · 'uploaded' (the upload minute: nothing better was known)
--
-- ⚖ WHY NOT JUST `captured_at`. `captured_at` is the Papic shutter minute and it is GUARDED: `papic_capture_minute`
-- (migration 20271214644139) refuses any claimed time before the event existed on Setnayan and files it under now().
-- That is right for a shutter, and wrong for a photo the host ADDS from before the event was created (the very
-- photos the owner sends to Memories). The story dial, the recap and the chapters keep reading `captured_at`,
-- unchanged; the album reads `taken_at`. Two facts, two columns.
--
-- ✍ WHO WRITES IT.
--   · INSERT, every writer: the trigger below fills `taken_at` from `captured_at` when the writer named none
--     ('shutter'; a guest phone upload — `phone_upload` set — is 'exif', since its route admits only a file whose own
--     taken-date it read; the guest lane also marks it 'exif' in the same write that sets `phone_upload`). No writer
--     function changes, so no capture path at a live event changes.
--   · A host's hand-added file: `recordSeatCapture` (service role, after the record) writes the EXIF date read on the
--     phone, else the file's lastModified, else a server read of the original's EXIF, else the upload minute.
--   Nobody else writes it. Some of these tables carry a TABLE-level UPDATE grant to `authenticated` (row-level RLS
--   decides whose rows), which a column REVOKE cannot narrow — so a second trigger (§ 2b) keeps the stored taken date
--   on any UPDATE made as `authenticated` or `anon`.
--
-- 🔁 BACKFILL. Existing rows take `captured_at`, which is the shutter where it was known (since 20271214644139) and
-- the upload minute (= `created_at`) otherwise, marked honestly: 'shutter' only where the two differ.
--
-- Additive and idempotent. Nullable on purpose (a reader treats NULL as `captured_at`).

-- ── 1 · The columns ────────────────────────────────────────────────────────
ALTER TABLE public.papic_photos           ADD COLUMN IF NOT EXISTS taken_at TIMESTAMPTZ;
ALTER TABLE public.papic_photos           ADD COLUMN IF NOT EXISTS taken_at_source TEXT;
ALTER TABLE public.papic_guest_captures   ADD COLUMN IF NOT EXISTS taken_at TIMESTAMPTZ;
ALTER TABLE public.papic_guest_captures   ADD COLUMN IF NOT EXISTS taken_at_source TEXT;
ALTER TABLE public.vendor_papic_captures  ADD COLUMN IF NOT EXISTS taken_at TIMESTAMPTZ;
ALTER TABLE public.vendor_papic_captures  ADD COLUMN IF NOT EXISTS taken_at_source TEXT;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['papic_photos', 'papic_guest_captures', 'vendor_papic_captures'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = t || '_taken_at_source_chk') THEN
      EXECUTE format(
        'ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (taken_at_source IS NULL OR taken_at_source IN (''shutter'', ''exif'', ''file_modified'', ''uploaded''))',
        t, t || '_taken_at_source_chk'
      );
    END IF;
  END LOOP;
END $$;

COMMENT ON COLUMN public.papic_photos.taken_at IS
  'When the photo was TAKEN (owner 13 Dec 2026: the album is grouped by day on this). The trigger fills it from captured_at; a host''s hand-added file gets its EXIF / lastModified date from recordSeatCapture (service role). NULL reads as captured_at.';
COMMENT ON COLUMN public.papic_photos.taken_at_source IS
  'How taken_at is known: shutter · exif · file_modified · uploaded.';
COMMENT ON COLUMN public.papic_guest_captures.taken_at IS
  'When the photo was TAKEN (owner 13 Dec 2026). The trigger fills it from captured_at (a phone upload''s captured_at is its own EXIF taken-date). NULL reads as captured_at.';
COMMENT ON COLUMN public.papic_guest_captures.taken_at_source IS
  'How taken_at is known: shutter · exif · file_modified · uploaded.';
COMMENT ON COLUMN public.vendor_papic_captures.taken_at IS
  'When the photo was TAKEN (owner 13 Dec 2026). The trigger fills it from captured_at. NULL reads as captured_at.';
COMMENT ON COLUMN public.vendor_papic_captures.taken_at_source IS
  'How taken_at is known: shutter · exif · file_modified · uploaded.';

-- ── 2 · The trigger: every insert gets a taken date ────────────────────────
CREATE OR REPLACE FUNCTION public.papic_taken_at_on_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  -- A signed-in session never dates a row (vendor_papic_captures carries a table-level INSERT grant): only the
  -- service role names a taken date; everyone else gets the shutter.
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.taken_at := NULL;
    NEW.taken_at_source := NULL;
  END IF;
  IF NEW.taken_at IS NULL THEN
    NEW.taken_at := COALESCE(NEW.captured_at, now());
    IF NEW.taken_at_source IS NULL THEN
      -- A guest's phone upload was admitted on its own taken-date (EXIF / the video's mvhd), which is its captured_at.
      NEW.taken_at_source := CASE
        WHEN TG_TABLE_NAME = 'papic_guest_captures' AND (to_jsonb(NEW) ->> 'phone_upload') IS NOT NULL THEN 'exif'
        ELSE 'shutter'
      END;
    END IF;
  ELSIF NEW.taken_at_source IS NULL THEN
    NEW.taken_at_source := 'uploaded';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.papic_taken_at_on_insert() FROM PUBLIC;

COMMENT ON FUNCTION public.papic_taken_at_on_insert() IS
  'Fills taken_at / taken_at_source on every Papic capture insert from captured_at (owner 13 Dec 2026: every photo carries the date it was taken). Never refuses a row.';

DROP TRIGGER IF EXISTS papic_photos_taken_at ON public.papic_photos;
CREATE TRIGGER papic_photos_taken_at
  BEFORE INSERT ON public.papic_photos
  FOR EACH ROW EXECUTE FUNCTION public.papic_taken_at_on_insert();

DROP TRIGGER IF EXISTS papic_guest_captures_taken_at ON public.papic_guest_captures;
CREATE TRIGGER papic_guest_captures_taken_at
  BEFORE INSERT ON public.papic_guest_captures
  FOR EACH ROW EXECUTE FUNCTION public.papic_taken_at_on_insert();

DROP TRIGGER IF EXISTS vendor_papic_captures_taken_at ON public.vendor_papic_captures;
CREATE TRIGGER vendor_papic_captures_taken_at
  BEFORE INSERT ON public.vendor_papic_captures
  FOR EACH ROW EXECUTE FUNCTION public.papic_taken_at_on_insert();

-- ── 2b · Only the service role re-dates a photo ────────────────────────────
-- A signed-in session that may update a row (the couple hiding a photo) cannot move its taken date: the change is
-- quietly kept at the stored value, never raised — an UPDATE of another column must never fail because of this.
CREATE OR REPLACE FUNCTION public.papic_taken_at_keep_on_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.taken_at := OLD.taken_at;
    NEW.taken_at_source := OLD.taken_at_source;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.papic_taken_at_keep_on_update() FROM PUBLIC;

COMMENT ON FUNCTION public.papic_taken_at_keep_on_update() IS
  'Keeps taken_at / taken_at_source as stored on an UPDATE made as authenticated or anon: only the service role re-dates a photo (owner 13 Dec 2026).';

DROP TRIGGER IF EXISTS papic_photos_taken_at_keep ON public.papic_photos;
CREATE TRIGGER papic_photos_taken_at_keep
  BEFORE UPDATE OF taken_at, taken_at_source ON public.papic_photos
  FOR EACH ROW EXECUTE FUNCTION public.papic_taken_at_keep_on_update();

DROP TRIGGER IF EXISTS papic_guest_captures_taken_at_keep ON public.papic_guest_captures;
CREATE TRIGGER papic_guest_captures_taken_at_keep
  BEFORE UPDATE OF taken_at, taken_at_source ON public.papic_guest_captures
  FOR EACH ROW EXECUTE FUNCTION public.papic_taken_at_keep_on_update();

DROP TRIGGER IF EXISTS vendor_papic_captures_taken_at_keep ON public.vendor_papic_captures;
CREATE TRIGGER vendor_papic_captures_taken_at_keep
  BEFORE UPDATE OF taken_at, taken_at_source ON public.vendor_papic_captures
  FOR EACH ROW EXECUTE FUNCTION public.papic_taken_at_keep_on_update();

-- ── 3 · Backfill ───────────────────────────────────────────────────────────
UPDATE public.papic_photos
   SET taken_at = captured_at,
       taken_at_source = CASE WHEN captured_at < created_at - INTERVAL '1 second' THEN 'shutter' ELSE 'uploaded' END
 WHERE taken_at IS NULL;

UPDATE public.papic_guest_captures
   SET taken_at = captured_at,
       taken_at_source = CASE
         WHEN phone_upload IS NOT NULL THEN 'exif'
         WHEN captured_at < created_at - INTERVAL '1 second' THEN 'shutter'
         ELSE 'uploaded'
       END
 WHERE taken_at IS NULL;

UPDATE public.vendor_papic_captures
   SET taken_at = captured_at,
       taken_at_source = CASE WHEN captured_at < created_at - INTERVAL '1 second' THEN 'shutter' ELSE 'uploaded' END
 WHERE taken_at IS NULL;
