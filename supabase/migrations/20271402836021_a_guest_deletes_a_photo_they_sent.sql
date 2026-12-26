-- A GUEST DELETES A PHOTO OR VIDEO THEY SENT THEMSELVES.
--
-- ⚖ Owner, 25 Dec 2026, verbatim "Yes to all three", to "Photos sent by mistake: let guests delete photos they sent
-- themselves." It finishes two older rulings:
--   · 2026-08-07, the deletion matrix: "guests can delete photos they take … nobody can delete photos taken by other
--     except the host."
--   · 2026-08-10, ruling 7: "Delete a photo" means DELETE EVERYWHERE, the one exception to compress-never-delete.
--
-- WHICH ARE THEIRS (the same two lanes "Your shots" lists): a `papic_guest_captures` row with their `guest_id` (the
-- guest camera and photos sent from their phone), and a `papic_photos` row whose camera seat is held as them.
--
-- ── WHY A GUEST-CAMERA ROW STAYS BEHIND, EMPTY ──────────────────────────────────────────────────────────────────────
-- 💰 `papic_record_guest_capture` counts a guest's credits as SUM(points_cost) over these rows, hidden or not. Deleting
-- the row would hand the shot back, and nothing in today's rules says it should. The row is also what answers a phone
-- that sends the same shot again (`client_capture_id`); without it the deleted photo would come back. So every file is
-- deleted and every key cleared, and the row keeps its count and its ids. A seat photo is counted in its own ledger, so
-- its row goes, exactly as when the host deletes it.
--
-- ── IN TWO STEPS ────────────────────────────────────────────────────────────────────────────────────────────────────
-- 1. `papic_guest_delete_own_shot` decides whether it is theirs and takes it out of every gallery in the same write.
-- 2. The app deletes the stored files, then `papic_guest_deleted_shot_files_gone` clears what was deleted. If a file
--    could not be deleted, its key stays and the clean-up tries again (`lib/guest-deletes-own-shot.server.ts`).
--
-- 🔒 `guest_deleted_at` IS WHAT GETS FILES DELETED, so only the function in step 1 can set it. A trigger holds that
-- on both tables, for every other writer.
--
-- A FILE IS DELETED ONLY IF NO OTHER RECORD NAMES IT (`papic_files_named_elsewhere`). One that another photo names is
-- kept, this photo forgets it, and the delete still finishes.
--
-- FINAL: once a guest has deleted it nobody can show it again, the hosts included (2026-09-14, "a guest's own removal is
-- final"). Enforced by a trigger, so it holds for every writer.
--
-- Additive: the live code never reads the new column. Service role only. Safe to apply twice.

BEGIN;

ALTER TABLE public.papic_guest_captures ADD COLUMN IF NOT EXISTS guest_deleted_at TIMESTAMPTZ;
ALTER TABLE public.papic_photos         ADD COLUMN IF NOT EXISTS guest_deleted_at TIMESTAMPTZ;

COMMENT ON COLUMN public.papic_guest_captures.guest_deleted_at IS
  'When the guest who sent it deleted it (owner 25 Dec 2026). Final: the row stays hidden, its files are deleted and its keys cleared; the row stays so the shot is not handed back.';
COMMENT ON COLUMN public.papic_photos.guest_deleted_at IS
  'When the guest who holds this camera seat deleted it (owner 25 Dec 2026). Final. The row goes once its files are deleted.';

-- The clean-up's work list: deleted, and still naming a file.
CREATE INDEX IF NOT EXISTS papic_guest_captures_guest_deleted_idx
  ON public.papic_guest_captures (guest_deleted_at) WHERE guest_deleted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS papic_photos_guest_deleted_idx
  ON public.papic_photos (guest_deleted_at) WHERE guest_deleted_at IS NOT NULL;

-- ── Only the function below may set it ───────────────────────────────────────
-- SECURITY INVOKER, so `current_user` is the writer: the API roles by name, or the owner inside the definer function.
CREATE OR REPLACE FUNCTION public.papic_guest_deleted_is_set_by_its_function()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user IN ('anon', 'authenticated', 'service_role') THEN
    NEW.guest_deleted_at := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['papic_guest_captures', 'papic_photos'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_guest_deleted_on_insert', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT ON public.%I FOR EACH ROW WHEN (NEW.guest_deleted_at IS NOT NULL)
                    EXECUTE FUNCTION public.papic_guest_deleted_is_set_by_its_function()', t || '_guest_deleted_on_insert', t);
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_guest_deleted_on_update', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON public.%I FOR EACH ROW
                    WHEN (OLD.guest_deleted_at IS NULL AND NEW.guest_deleted_at IS NOT NULL)
                    EXECUTE FUNCTION public.papic_guest_deleted_is_set_by_its_function()', t || '_guest_deleted_on_update', t);
  END LOOP;
END $$;

-- ── Final ────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.papic_guest_deleted_is_final()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  -- Its files are about to be deleted by the keys it names, so no session changes anything on it, the keys least of all.
  IF current_user IN ('anon', 'authenticated') THEN
    RETURN OLD;
  END IF;
  -- Whatever a later write asks (an un-hide, "keep" on a waiting phone photo, a late upload step), it stays gone.
  NEW.guest_deleted_at := OLD.guest_deleted_at;
  NEW.hidden_at        := COALESCE(NEW.hidden_at, OLD.hidden_at, OLD.guest_deleted_at);
  NEW.wall_hidden_at   := COALESCE(NEW.wall_hidden_at, OLD.wall_hidden_at, OLD.guest_deleted_at);
  NEW.couple_approved_for_showcase := FALSE;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS papic_guest_captures_guest_deleted_is_final ON public.papic_guest_captures;
CREATE TRIGGER papic_guest_captures_guest_deleted_is_final
  BEFORE UPDATE ON public.papic_guest_captures
  FOR EACH ROW WHEN (OLD.guest_deleted_at IS NOT NULL)
  EXECUTE FUNCTION public.papic_guest_deleted_is_final();

DROP TRIGGER IF EXISTS papic_photos_guest_deleted_is_final ON public.papic_photos;
CREATE TRIGGER papic_photos_guest_deleted_is_final
  BEFORE UPDATE ON public.papic_photos
  FOR EACH ROW WHEN (OLD.guest_deleted_at IS NOT NULL)
  EXECUTE FUNCTION public.papic_guest_deleted_is_final();

-- ── A file another record names is not this photo's to delete ─────────────────
-- Of the files handed in (`r2://bucket/key`, one spelling), the ones some OTHER record of this event also names: another
-- photo or capture in any key column, a supplier's capture, another photo's copy on Memory lane, the event's own media.
-- The columns are `EVENT_MEDIA_KEY_SETS` in lib/event-media-sweep-core.ts, plus Memory lane and the countdown's photos.
-- Two deleted photos naming one file: the one deleted later answers for it, so the file is deleted once, not kept forever.
-- NULL when the photo itself is not there (another press just finished it): no answer, and the app deletes nothing.
CREATE OR REPLACE FUNCTION public.papic_files_named_elsewhere(
  p_source_table TEXT,
  p_source_id    UUID,
  p_refs         TEXT[]
)
RETURNS TEXT[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH me AS (
    SELECT p.event_id, p.photo_id AS id, p.guest_deleted_at AS gone
      FROM public.papic_photos p WHERE p_source_table = 'papic_photos' AND p.photo_id = p_source_id
    UNION ALL
    SELECT c.event_id, c.capture_id, c.guest_deleted_at
      FROM public.papic_guest_captures c WHERE p_source_table = 'papic_guest_captures' AND c.capture_id = p_source_id
  ), named(ref) AS (
    SELECT k.ref FROM me JOIN public.papic_photos o ON o.event_id = me.event_id AND o.photo_id <> me.id
      CROSS JOIN LATERAL unnest(ARRAY[o.r2_object_key, o.display_r2_key, o.thumb_r2_key, o.poster_r2_key, o.tile_r2_key,
        o.wall_safe_r2_key, o.clip_web_r2_key, o.safe_display_r2_key, o.safe_tile_r2_key, o.safe_thumb_r2_key]) AS k(ref)
     WHERE o.guest_deleted_at IS NULL OR me.gone IS NULL OR (o.guest_deleted_at, o.photo_id) > (me.gone, me.id)
    UNION ALL
    SELECT k.ref FROM me JOIN public.papic_guest_captures o ON o.event_id = me.event_id AND o.capture_id <> me.id
      CROSS JOIN LATERAL unnest(ARRAY[o.r2_object_key, o.display_r2_key, o.thumb_r2_key, o.poster_r2_key, o.tile_r2_key,
        o.wall_safe_r2_key, o.clip_web_r2_key, o.safe_display_r2_key, o.safe_tile_r2_key, o.safe_thumb_r2_key]) AS k(ref)
     WHERE o.guest_deleted_at IS NULL OR me.gone IS NULL OR (o.guest_deleted_at, o.capture_id) > (me.gone, me.id)
    UNION ALL
    SELECT k.ref FROM me JOIN public.vendor_papic_captures o ON o.event_id = me.event_id
      CROSS JOIN LATERAL unnest(ARRAY[o.r2_object_key, o.display_r2_key, o.thumb_r2_key, o.poster_r2_key, o.tile_r2_key]) AS k(ref)
    UNION ALL
    SELECT o.wall_safe_r2_key FROM me JOIN public.wall_feed o ON o.event_id = me.event_id
     WHERE (o.source_table, o.source_id) IS DISTINCT FROM (p_source_table, me.id)
    UNION ALL
    SELECT o.qr_r2_key FROM me JOIN public.event_egift_methods o ON o.event_id = me.event_id
    UNION ALL
    SELECT o.photo_r2_key FROM me JOIN public.event_wish_items o ON o.event_id = me.event_id
    UNION ALL
    SELECT o.screenshot_r2_key FROM me JOIN public.event_gift_records o ON o.event_id = me.event_id
    UNION ALL
    SELECT k.ref FROM me JOIN public.events o ON o.event_id = me.event_id
      CROSS JOIN LATERAL unnest(ARRAY[o.landing_page_hero_image_url, o.landing_page_hero_video_r2_key,
        o.site_bg_music_r2_key, o.pakanta_song_r2_key]) AS k(ref)
    UNION ALL
    SELECT j.v #>> '{}' FROM me JOIN public.events o ON o.event_id = me.event_id
      CROSS JOIN LATERAL unnest(ARRAY[to_jsonb(o.our_photos), to_jsonb(o.photo_wall_photos)]) AS a(doc)
      CROSS JOIN LATERAL jsonb_path_query(a.doc, '$.** ? (@.type() == "string")') AS j(v)
    UNION ALL
    SELECT j.v #>> '{}' FROM me JOIN public.event_countdown_videos o ON o.event_id = me.event_id
      CROSS JOIN LATERAL jsonb_path_query(o.photos, '$.** ? (@.type() == "string")') AS j(v)
  )
  SELECT CASE WHEN EXISTS (SELECT 1 FROM me) THEN COALESCE(array_agg(DISTINCT r.ref), '{}'::text[]) END
    FROM unnest(p_refs) AS r(ref)
   WHERE r.ref IN (
     SELECT CASE WHEN btrim(n.ref) LIKE 'r2://%' THEN btrim(n.ref) ELSE 'r2://setnayan-media/' || ltrim(btrim(n.ref), '/') END
       FROM named n WHERE n.ref IS NOT NULL);
$function$;

-- ── A video's small copy comes from the same camera ──────────────────────────
-- `clip_web_r2_key`, when a session sets it, is a file in this camera's own folder: the rule `persistSeatClipWebCopy`
-- already keeps. Asked only when it changes, so no older row is stuck.
CREATE OR REPLACE FUNCTION public.papic_clip_copy_is_from_its_camera()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user IN ('anon', 'authenticated')
     AND (NEW.paparazzi_seat_id IS NULL OR NOT starts_with(NEW.clip_web_r2_key,
          'r2://setnayan-media/papic/event-' || NEW.event_id::text || '/seat-' || NEW.paparazzi_seat_id::text || '/')) THEN
    RAISE EXCEPTION 'this video copy is from another camera, which violates the rule for papic_photos' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS papic_photos_clip_copy_is_from_its_camera ON public.papic_photos;
CREATE TRIGGER papic_photos_clip_copy_is_from_its_camera
  BEFORE UPDATE ON public.papic_photos
  FOR EACH ROW WHEN (NEW.clip_web_r2_key IS NOT NULL AND NEW.clip_web_r2_key IS DISTINCT FROM OLD.clip_web_r2_key)
  EXECUTE FUNCTION public.papic_clip_copy_is_from_its_camera();

-- ── Step 1: is it theirs, and is it gone ─────────────────────────────────────
-- Answers 'deleted' · 'already' (pressed twice) · 'not_yours' · 'held' (the safety screen blocked it: kept for review).
CREATE OR REPLACE FUNCTION public.papic_guest_delete_own_shot(
  p_event_id     UUID,
  p_guest_id     UUID,
  p_source_table TEXT,
  p_source_id    UUID
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_gone  TIMESTAMPTZ;
  v_state TEXT;
  v_keys  TEXT[];
  v_refs  TEXT[];
  v_now   TIMESTAMPTZ := now();
BEGIN
  IF p_event_id IS NULL OR p_guest_id IS NULL OR p_source_id IS NULL THEN
    RETURN 'not_yours';
  END IF;
  -- The guest is on this event's list today. A removed guest has no page to press this from.
  IF NOT EXISTS (
    SELECT 1 FROM public.guests g
     WHERE g.guest_id = p_guest_id AND g.event_id = p_event_id AND g.deleted_at IS NULL
  ) THEN
    RETURN 'not_yours';
  END IF;

  IF p_source_table = 'papic_guest_captures' THEN
    SELECT c.guest_deleted_at, c.moderation_state,
           ARRAY[c.r2_object_key, c.display_r2_key, c.tile_r2_key, c.thumb_r2_key, c.clip_web_r2_key]
      INTO v_gone, v_state, v_keys
      FROM public.papic_guest_captures c
     WHERE c.capture_id = p_source_id AND c.event_id = p_event_id AND c.guest_id = p_guest_id
       FOR UPDATE;
  ELSIF p_source_table = 'papic_photos' THEN
    SELECT p.guest_deleted_at, p.moderation_state,
           ARRAY[p.r2_object_key, p.display_r2_key, p.tile_r2_key, p.thumb_r2_key, p.clip_web_r2_key]
      INTO v_gone, v_state, v_keys
      FROM public.papic_photos p
      JOIN public.paparazzi_seats s ON s.seat_id = p.paparazzi_seat_id
     WHERE p.photo_id = p_source_id AND p.event_id = p_event_id
       AND s.event_id = p_event_id AND s.guest_id = p_guest_id
       FOR UPDATE OF p;
  ELSE
    RETURN 'not_yours';
  END IF;

  IF NOT FOUND THEN RETURN 'not_yours'; END IF;
  IF v_gone IS NOT NULL THEN RETURN 'already'; END IF;
  IF v_state = 'nsfw_blocked' THEN RETURN 'held'; END IF;

  -- `wall_hidden_by_guest_id` says who took it off Memory lane first; a host's own pull keeps its author.
  IF p_source_table = 'papic_guest_captures' THEN
    UPDATE public.papic_guest_captures
       SET guest_deleted_at = v_now,
           hidden_at = COALESCE(hidden_at, v_now),
           wall_hidden_by_guest_id = CASE WHEN wall_hidden_at IS NULL THEN p_guest_id ELSE wall_hidden_by_guest_id END,
           wall_hidden_at = COALESCE(wall_hidden_at, v_now),
           couple_approved_for_showcase = FALSE,
           -- A photo still waiting for the hosts' yes leaves their list.
           phone_upload = CASE WHEN phone_upload = 'waiting' THEN 'left_out' ELSE phone_upload END
     WHERE capture_id = p_source_id;
  ELSE
    UPDATE public.papic_photos
       SET guest_deleted_at = v_now,
           hidden_at = COALESCE(hidden_at, v_now),
           wall_hidden_by_guest_id = CASE WHEN wall_hidden_at IS NULL THEN p_guest_id ELSE wall_hidden_by_guest_id END,
           wall_hidden_at = COALESCE(wall_hidden_at, v_now),
           couple_approved_for_showcase = FALSE
     WHERE photo_id = p_source_id;
  END IF;

  UPDATE public.wall_feed SET wall_hidden_at = COALESCE(wall_hidden_at, v_now)
   WHERE event_id = p_event_id AND source_table = p_source_table AND source_id = p_source_id;

  -- From here on, only the files that are this photo's alone: one that another record names keeps its queued copy and its
  -- place on the poster.
  SELECT array_agg(f.k) INTO v_keys
    FROM (SELECT k, CASE WHEN k LIKE 'r2://%' THEN k ELSE 'r2://setnayan-media/' || ltrim(k, '/') END AS ref
            FROM unnest(v_keys) AS k WHERE k IS NOT NULL) f
   WHERE f.ref <> ALL (public.papic_files_named_elsewhere(p_source_table, p_source_id, ARRAY(
           SELECT CASE WHEN k LIKE 'r2://%' THEN k ELSE 'r2://setnayan-media/' || ltrim(k, '/') END
             FROM unnest(v_keys) AS k WHERE k IS NOT NULL)));

  -- A copy still QUEUED for the couple's own Google Drive is not sent. One already there is theirs and is not touched.
  DELETE FROM public.drive_copy_artifacts
   WHERE event_id = p_event_id AND drive_file_id IS NULL AND r2_object_key = ANY (v_keys);
  IF p_source_table = 'papic_photos' THEN
    DELETE FROM public.photo_delivery_artifacts
     WHERE event_id = p_event_id AND drive_file_id IS NULL
       AND source_table = 'papic_photos' AND source_photo_id = p_source_id;
  END IF;

  -- The Our Day poster keeps a photo by its file, not by its row, so it would draw a hole. The photo comes off the
  -- poster and the poster is a draft again: the builder asks for another. Every other page finds a photo by its row.
  SELECT array_agg(CASE WHEN k LIKE 'r2://%' THEN k ELSE 'r2://setnayan-media/' || ltrim(k, '/') END)
    INTO v_refs FROM unnest(v_keys) AS k WHERE k IS NOT NULL;
  UPDATE public.events e
     SET print_details = jsonb_set(e.print_details, '{day_poster}', (e.print_details->'day_poster') || jsonb_build_object(
           'main', CASE WHEN e.print_details#>>'{day_poster,main,ref}' = ANY (v_refs) THEN NULL
                        ELSE e.print_details#>'{day_poster,main}' END,
           'supporting', (SELECT COALESCE(jsonb_agg(s.p ORDER BY s.n), '[]'::jsonb)
                            FROM jsonb_path_query(e.print_details, '$.day_poster.supporting[*]') WITH ORDINALITY AS s(p, n)
                           WHERE (s.p->>'ref' = ANY (v_refs)) IS NOT TRUE),
           'finalized_at', NULL))
   WHERE e.event_id = p_event_id
     AND jsonb_typeof(e.print_details->'day_poster') = 'object'
     AND (e.print_details#>>'{day_poster,main,ref}' = ANY (v_refs)
          OR EXISTS (SELECT 1 FROM jsonb_path_query(e.print_details, '$.day_poster.supporting[*].ref') AS r(v)
                      WHERE r.v#>>'{}' = ANY (v_refs)));

  RETURN 'deleted';
END;
$function$;

-- ── Step 2: the files that were deleted are no longer named ──────────────────
-- Handed the files that were deleted, and the ones kept because another record names them.
-- Clears only the keys it is handed, so a file that arrived in between keeps its key and the clean-up deletes it too.
-- Answers TRUE once nothing is left to delete.
CREATE OR REPLACE FUNCTION public.papic_guest_deleted_shot_files_gone(
  p_source_table TEXT,
  p_source_id    UUID,
  p_keys         TEXT[]
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_left INTEGER;
  v_keys TEXT[] := COALESCE(p_keys, '{}');
BEGIN
  IF p_source_table = 'papic_guest_captures' THEN
    UPDATE public.papic_guest_captures c
       SET r2_object_key       = CASE WHEN c.r2_object_key       = ANY (v_keys) THEN NULL ELSE c.r2_object_key END,
           display_r2_key      = CASE WHEN c.display_r2_key      = ANY (v_keys) THEN NULL ELSE c.display_r2_key END,
           thumb_r2_key        = CASE WHEN c.thumb_r2_key        = ANY (v_keys) THEN NULL ELSE c.thumb_r2_key END,
           poster_r2_key       = CASE WHEN c.poster_r2_key       = ANY (v_keys) THEN NULL ELSE c.poster_r2_key END,
           tile_r2_key         = CASE WHEN c.tile_r2_key         = ANY (v_keys) THEN NULL ELSE c.tile_r2_key END,
           wall_safe_r2_key    = CASE WHEN c.wall_safe_r2_key    = ANY (v_keys) THEN NULL ELSE c.wall_safe_r2_key END,
           clip_web_r2_key     = CASE WHEN c.clip_web_r2_key     = ANY (v_keys) THEN NULL ELSE c.clip_web_r2_key END,
           safe_display_r2_key = CASE WHEN c.safe_display_r2_key = ANY (v_keys) THEN NULL ELSE c.safe_display_r2_key END,
           safe_tile_r2_key    = CASE WHEN c.safe_tile_r2_key    = ANY (v_keys) THEN NULL ELSE c.safe_tile_r2_key END,
           safe_thumb_r2_key   = CASE WHEN c.safe_thumb_r2_key   = ANY (v_keys) THEN NULL ELSE c.safe_thumb_r2_key END
     WHERE c.capture_id = p_source_id AND c.guest_deleted_at IS NOT NULL;
    IF NOT FOUND THEN RETURN FALSE; END IF;

    SELECT num_nonnulls(c.r2_object_key, c.display_r2_key, c.thumb_r2_key, c.poster_r2_key, c.tile_r2_key,
                        c.wall_safe_r2_key, c.clip_web_r2_key, c.safe_display_r2_key, c.safe_tile_r2_key,
                        c.safe_thumb_r2_key)
      INTO v_left FROM public.papic_guest_captures c WHERE c.capture_id = p_source_id;
    IF v_left > 0 THEN RETURN FALSE; END IF;

    -- No file: it weighs nothing in the storage count, and no "your originals go soon" reminder counts it.
    UPDATE public.papic_guest_captures
       SET orig_bytes = NULL, display_bytes = NULL, thumb_bytes = NULL, tile_bytes = NULL, clip_web_bytes = NULL,
           full_res_dropped_at = COALESCE(full_res_dropped_at, now())
     WHERE capture_id = p_source_id;
    RETURN TRUE;
  ELSIF p_source_table = 'papic_photos' THEN
    DELETE FROM public.papic_photos p
     WHERE p.photo_id = p_source_id AND p.guest_deleted_at IS NOT NULL
       AND array_remove(ARRAY[p.r2_object_key, p.display_r2_key, p.thumb_r2_key, p.poster_r2_key, p.tile_r2_key,
                              p.wall_safe_r2_key, p.clip_web_r2_key, p.safe_display_r2_key, p.safe_tile_r2_key,
                              p.safe_thumb_r2_key], NULL) <@ v_keys;
    RETURN FOUND;
  END IF;
  RETURN FALSE;
END;
$function$;

REVOKE ALL ON FUNCTION public.papic_guest_deleted_is_set_by_its_function() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.papic_guest_deleted_is_final() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.papic_clip_copy_is_from_its_camera() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.papic_files_named_elsewhere(TEXT, UUID, TEXT[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.papic_files_named_elsewhere(TEXT, UUID, TEXT[]) TO service_role;
REVOKE ALL ON FUNCTION public.papic_guest_delete_own_shot(UUID, UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.papic_guest_deleted_shot_files_gone(TEXT, UUID, TEXT[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.papic_guest_delete_own_shot(UUID, UUID, TEXT, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.papic_guest_deleted_shot_files_gone(TEXT, UUID, TEXT[]) TO service_role;

COMMIT;
