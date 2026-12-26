-- A PHOTO THE HOSTS DELETE FOREVER COMES OFF THE OUR DAY POSTER.
--
-- The poster keeps a photo by its file, so one whose files are deleted would leave an empty place on it. A guest's own
-- delete already takes it off (20271402836021). That rule moves here, unchanged, into one function, and both deletes call
-- it: the guest's below, and the hosts' "Delete forever" (`deletePhotoForever`).
--
-- Only that photo comes off; the others keep their order and everything else on the poster stays. The poster is a draft
-- again and the builder asks for another photo. A poster that does not have the photo is not touched.
--
-- No table, column or policy changes. Service role only. Safe to apply twice.

BEGIN;

CREATE OR REPLACE FUNCTION public.papic_day_poster_lets_go(p_event_id UUID, p_files TEXT[])
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_refs TEXT[];
BEGIN
  SELECT array_agg(CASE WHEN k LIKE 'r2://%' THEN k ELSE 'r2://setnayan-media/' || ltrim(k, '/') END)
    INTO v_refs FROM unnest(p_files) AS k WHERE k IS NOT NULL;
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
  RETURN FOUND;
END;
$function$;

-- The same function as before, with that rule called instead of written out.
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

  -- And off the Our Day poster, by the one rule the hosts' delete uses too.
  PERFORM public.papic_day_poster_lets_go(p_event_id, v_keys);

  RETURN 'deleted';
END;
$function$;

REVOKE ALL ON FUNCTION public.papic_day_poster_lets_go(UUID, TEXT[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.papic_day_poster_lets_go(UUID, TEXT[]) TO service_role;
REVOKE ALL ON FUNCTION public.papic_guest_delete_own_shot(UUID, UUID, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.papic_guest_delete_own_shot(UUID, UUID, TEXT, UUID) TO service_role;

COMMIT;
