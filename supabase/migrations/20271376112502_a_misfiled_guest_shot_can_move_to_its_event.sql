-- ============================================================================
-- A MISFILED GUEST SHOT CAN MOVE TO THE EVENT IT WAS TAKEN FOR — ONE DOOR, ADMIN ONLY.
--
-- Owner 2026-12-03: he opened Papic from his own event's Event Hub (Kale & Ice) and every shot was filed to another
-- couple's event (Ana & Miguel), under a seat his account holds there ("Fred"). The camera took the browser's active
-- pass instead of the event it was opened from — fixed in PR #8709. This is the repair for the shots ALREADY filed
-- wrong: *"Make a build to safely transfer them."*
--
-- 🔒 WHY IT NEEDS A DOOR AT ALL. `tg_stamp_guest_capturer_person` (20271171474426) PINS `guest_id` on every UPDATE,
-- unconditionally: *"a capture does not move between guests, not for a browser and not for us."* That stays the rule.
-- This migration teaches the trigger ONE exception — a runtime hatch, `setnayan.allow_guest_capture_move`, opened only
-- inside `papic_move_guest_captures` around its own UPDATE and restored on every exit (the shape
-- `admin_correct_business_slug` proved against prod). NOT a function-level `SET`: prod refuses that (42501) while the
-- PGlite replay allows it — `lint-no-function-level-custom-set` holds the line.
--
-- WHAT MOVES WITH A SHOT, AND WHAT DOES NOT (every table that names a guest capture, enumerated from the schema):
--   · papic_guest_captures        → event_id + guest_id to the target seat; every storage key rewritten to the copy
--                                    the app made under the target guest's folder (`p_key_map`, all-or-nothing);
--                                    `client_capture_id` cleared (a retry's dedupe key, long past, keyed per guest);
--                                    `wall_hidden_by_guest_id` cleared (a guest of the OLD event).
--                                    `captured_by_person_id` is re-derived by the trigger from the new seat.
--   · photo_messages (Kwento)     → the shooter's own words move with the shot; anyone else's (a guest of the OLD
--                                    event writing on it) are deleted — they belong to that event.
--   · wall_feed                   → follows the shot (event_id + its wall-safe key).
--   · photo_tags                  → DELETED: each one names a guest of the OLD event. Re-tag at the new one.
--   · person_story_items          → DELETED: derived from those tags/that event.
--   · papic_chapter_captures      → DELETED: a chapter is an OLD-event schedule block.
--   · papic_mission_completions   → DELETED: a challenge of the OLD event; its credit was not earned there.
--   · vendor_guest_reviews        → capture_id set NULL (the review stays; it just no longer points at the photo).
--   · the OLD event's photo pot   → given back what these shots took from it, conservatively: the moved credits less
--                                    anything the shooter's own camera seat spent (spent first, and the split is not
--                                    recorded per shot), never below zero, never more than the pot used.
--   · the TARGET event's pot      → NOT charged. The shots were misfiled by our bug; the couple is not billed again
--                                    for a correction. (Owner may reverse: one UPDATE.)
--
-- 🧑 WHOSE SHOT. By default the two seats must be held by the SAME ACCOUNT (`event_members.user_id`) — a person's
-- photographs move between their own seats, never into somebody else's hands. `p_allow_other_person` exists for the
-- case a seat is not linked yet, and is recorded in the audit row with the reason.
--
-- 🧾 Every apply writes one `admin_audit_log` row (before: the old event, seat and shot ids; after: the new ones and
-- every count). A preview (`p_apply = false`) writes nothing and returns exactly what an apply would do.
-- service_role only — the admin action checks the admin before calling.
-- ============================================================================

BEGIN;

-- ── 1 · The trigger learns its ONE exception ─────────────────────────────────
CREATE OR REPLACE FUNCTION public.tg_stamp_guest_capturer_person()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  /*
    🪤 NO `current_user` GATE HERE, AND THAT IS DELIBERATE.

    Inside a SECURITY DEFINER function `current_user` is the function's OWNER,
    never the caller — so a gate written with it can never be true, and the pin
    below would never fire. The pin is UNCONDITIONAL except for ONE runtime hatch:
    `setnayan.allow_guest_capture_move`, opened only by
    `papic_move_guest_captures` (service_role only) around its own UPDATE and
    restored on every exit path. A browser cannot set it — PostgREST exposes no
    `set_config`, and a GUC set in one request does not outlive it.
  */
  IF TG_OP = 'UPDATE' THEN
    IF NEW.guest_id IS DISTINCT FROM OLD.guest_id
       AND COALESCE(current_setting('setnayan.allow_guest_capture_move', true), '') <> 'on' THEN
      NEW.guest_id := OLD.guest_id;
    END IF;
  END IF;

  -- The one hop. `guests.person_id` is resolved from the guest's email by the
  -- shipped `set_guest_person` trigger; a guest row is unique by guest_id, so
  -- this cannot fan out. SELECT INTO does not raise on zero rows, so a guest
  -- with no person leaves the column NULL — an absence, not a guess.
  SELECT g.person_id
    INTO NEW.captured_by_person_id
    FROM public.guests g
   WHERE g.guest_id = NEW.guest_id;

  RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.tg_stamp_guest_capturer_person() IS
  'Derives papic_guest_captures.captured_by_person_id from guests.person_id on '
  'every INSERT and on any UPDATE of guest_id or the column itself, so a value a '
  'caller names is always replaced. Also pins guest_id on UPDATE: a capture does '
  'not move between guests — except through papic_move_guest_captures, the one '
  'admin door, which opens setnayan.allow_guest_capture_move at runtime around its '
  'own UPDATE and restores it on every exit (20271376112502).';

-- ── 2 · The one door ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.papic_move_guest_captures(
  p_from_guest_id      uuid,
  p_to_guest_id        uuid,
  p_capture_ids        uuid[],
  p_key_map            jsonb,
  p_reason             text,
  p_actor_user_id      uuid,
  p_allow_other_person boolean DEFAULT false,
  p_apply              boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_from_event   uuid;
  v_to_event     uuid;
  v_same_person  boolean;
  v_ids          uuid[];
  v_points       integer;
  v_seat_used    integer;
  v_pool_used    integer;
  v_refund       integer;
  v_tags         integer;
  v_msgs_own     integer;
  v_msgs_other   integer;
  v_wall         integer;
  v_story        integer;
  v_chapters     integer;
  v_missions     integer;
  v_reviews      integer;
  v_keys         jsonb;
  v_missing      text;
  v_bad          text;
  v_prev         text := coalesce(current_setting('setnayan.allow_guest_capture_move', true), '');
  v_summary      jsonb;
BEGIN
  IF p_from_guest_id IS NULL OR p_to_guest_id IS NULL OR p_from_guest_id = p_to_guest_id THEN
    RAISE EXCEPTION 'MOVE_SEATS: name two different seats' USING ERRCODE = 'check_violation';
  END IF;
  IF char_length(btrim(coalesce(p_reason, ''))) < 10 THEN
    RAISE EXCEPTION 'MOVE_REASON: say why, in at least 10 characters' USING ERRCODE = 'check_violation';
  END IF;

  SELECT event_id INTO v_from_event FROM public.guests WHERE guest_id = p_from_guest_id;
  IF v_from_event IS NULL THEN
    RAISE EXCEPTION 'MOVE_FROM_NOT_FOUND: no seat %', p_from_guest_id USING ERRCODE = 'no_data_found';
  END IF;
  SELECT event_id INTO v_to_event FROM public.guests WHERE guest_id = p_to_guest_id;
  IF v_to_event IS NULL THEN
    RAISE EXCEPTION 'MOVE_TO_NOT_FOUND: no seat %', p_to_guest_id USING ERRCODE = 'no_data_found';
  END IF;
  IF v_from_event = v_to_event THEN
    RAISE EXCEPTION 'MOVE_SAME_EVENT: both seats are at the same event' USING ERRCODE = 'check_violation';
  END IF;

  -- 🧑 The same account holds both seats?
  SELECT EXISTS (
    SELECT 1
      FROM public.event_members a
      JOIN public.event_members b ON b.user_id = a.user_id
     WHERE a.guest_id = p_from_guest_id
       AND b.guest_id = p_to_guest_id
  ) INTO v_same_person;
  IF NOT v_same_person AND NOT coalesce(p_allow_other_person, false) THEN
    RAISE EXCEPTION 'MOVE_NOT_SAME_PERSON: the two seats are not held by the same account'
      USING ERRCODE = 'check_violation';
  END IF;

  -- The same lock the capture RPC takes, on BOTH seats, in a fixed order — no shot lands on either while this runs.
  PERFORM pg_advisory_xact_lock(hashtextextended(least(p_from_guest_id, p_to_guest_id)::text, 0));
  PERFORM pg_advisory_xact_lock(hashtextextended(greatest(p_from_guest_id, p_to_guest_id)::text, 0));

  SELECT coalesce(array_agg(c.capture_id ORDER BY c.captured_at), '{}'::uuid[]),
         coalesce(sum(c.points_cost), 0)::integer
    INTO v_ids, v_points
    FROM public.papic_guest_captures c
   WHERE c.guest_id = p_from_guest_id
     AND (p_capture_ids IS NULL OR c.capture_id = ANY (p_capture_ids));

  IF p_capture_ids IS NOT NULL AND cardinality(v_ids) <> cardinality(ARRAY(SELECT DISTINCT unnest(p_capture_ids))) THEN
    RAISE EXCEPTION 'MOVE_NOT_THIS_SEATS: some of those shots are not this seat''s' USING ERRCODE = 'check_violation';
  END IF;
  IF cardinality(v_ids) = 0 THEN
    RAISE EXCEPTION 'MOVE_NOTHING: this seat has no shots to move' USING ERRCODE = 'no_data_found';
  END IF;

  PERFORM 1 FROM public.papic_guest_captures WHERE capture_id = ANY (v_ids) FOR UPDATE;

  -- Every storage key the move must carry (all ten columns, plus the live wall's own copy; NULLs are not keys).
  SELECT coalesce(jsonb_agg(DISTINCT k), '[]'::jsonb) INTO v_keys
    FROM (
      SELECT k
        FROM public.papic_guest_captures c,
             LATERAL unnest(ARRAY[c.r2_object_key, c.display_r2_key, c.thumb_r2_key, c.poster_r2_key, c.tile_r2_key,
                                  c.wall_safe_r2_key, c.clip_web_r2_key, c.safe_display_r2_key, c.safe_tile_r2_key,
                                  c.safe_thumb_r2_key]) AS k
       WHERE c.capture_id = ANY (v_ids)
      UNION
      SELECT w.wall_safe_r2_key
        FROM public.wall_feed w
       WHERE w.source_table = 'papic_guest_captures' AND w.source_id = ANY (v_ids)
    ) keys(k)
   WHERE k IS NOT NULL;

  SELECT count(*) INTO v_tags FROM public.photo_tags
   WHERE source_table = 'papic_guest_captures' AND source_id = ANY (v_ids);
  SELECT count(*) FILTER (WHERE guest_id = p_from_guest_id), count(*) FILTER (WHERE guest_id <> p_from_guest_id)
    INTO v_msgs_own, v_msgs_other
    FROM public.photo_messages WHERE source_table = 'papic_guest_captures' AND source_id = ANY (v_ids);
  SELECT count(*) INTO v_wall FROM public.wall_feed
   WHERE source_table = 'papic_guest_captures' AND source_id = ANY (v_ids);
  SELECT count(*) INTO v_story FROM public.person_story_items
   WHERE source_table = 'papic_guest_captures' AND source_id = ANY (v_ids);
  SELECT count(*) INTO v_chapters FROM public.papic_chapter_captures WHERE guest_capture_id = ANY (v_ids);
  SELECT count(*) INTO v_missions FROM public.papic_mission_completions WHERE capture_id = ANY (v_ids);
  SELECT count(*) INTO v_reviews FROM public.vendor_guest_reviews WHERE capture_id = ANY (v_ids);

  SELECT coalesce(max(u.points_used), 0) INTO v_seat_used
    FROM public.paparazzi_seats s JOIN public.papic_seat_point_usage u ON u.seat_id = s.seat_id
   WHERE s.guest_id = p_from_guest_id;
  SELECT coalesce(points_used, 0) INTO v_pool_used FROM public.papic_event_pool_usage WHERE event_id = v_from_event;
  v_refund := least(coalesce(v_pool_used, 0), greatest(0, v_points - coalesce(v_seat_used, 0)));

  v_summary := jsonb_build_object(
    'from_event_id', v_from_event, 'to_event_id', v_to_event,
    'from_guest_id', p_from_guest_id, 'to_guest_id', p_to_guest_id,
    'same_person', v_same_person,
    'capture_ids', to_jsonb(v_ids), 'shots', cardinality(v_ids), 'credits', v_points,
    'keys', v_keys,
    'tags_dropped', v_tags, 'kwento_moved', v_msgs_own, 'kwento_dropped', v_msgs_other,
    'wall_moved', v_wall, 'story_items_dropped', v_story, 'chapter_links_dropped', v_chapters,
    'challenge_completions_dropped', v_missions, 'reviews_unlinked', v_reviews,
    'old_pot_given_back', v_refund
  );

  IF NOT coalesce(p_apply, false) THEN
    RETURN v_summary || jsonb_build_object('applied', false);
  END IF;

  -- ── APPLY ──
  -- The key map must name EVERY key, and every new key must sit in the target seat's own folder — the folder every
  -- cleanup and compression sweep derives from `guest_id` (`papicGuestCaptureScope`).
  SELECT string_agg(k, ', ') INTO v_missing
    FROM jsonb_array_elements_text(v_keys) AS k
   WHERE NOT (coalesce(p_key_map, '{}'::jsonb) ? k);
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'MOVE_KEYS_MISSING: no copy named for %', v_missing USING ERRCODE = 'check_violation';
  END IF;
  SELECT string_agg(k, ', ') INTO v_bad
    FROM jsonb_array_elements_text(v_keys) AS k
   WHERE (p_key_map ->> k) IS NULL
      OR left(p_key_map ->> k, char_length('papic/guest/' || p_to_guest_id::text || '/'))
         <> 'papic/guest/' || p_to_guest_id::text || '/';
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'MOVE_KEYS_OUTSIDE: a copy is not in the target seat''s folder (%)', v_bad
      USING ERRCODE = 'check_violation';
  END IF;

  DELETE FROM public.photo_tags WHERE source_table = 'papic_guest_captures' AND source_id = ANY (v_ids);
  DELETE FROM public.person_story_items WHERE source_table = 'papic_guest_captures' AND source_id = ANY (v_ids);
  DELETE FROM public.papic_chapter_captures WHERE guest_capture_id = ANY (v_ids);
  DELETE FROM public.papic_mission_completions WHERE capture_id = ANY (v_ids);
  UPDATE public.vendor_guest_reviews SET capture_id = NULL WHERE capture_id = ANY (v_ids);
  DELETE FROM public.photo_messages
   WHERE source_table = 'papic_guest_captures' AND source_id = ANY (v_ids) AND guest_id <> p_from_guest_id;
  UPDATE public.photo_messages SET event_id = v_to_event, guest_id = p_to_guest_id
   WHERE source_table = 'papic_guest_captures' AND source_id = ANY (v_ids) AND guest_id = p_from_guest_id;
  UPDATE public.wall_feed
     SET event_id = v_to_event,
         wall_safe_r2_key = coalesce(p_key_map ->> wall_safe_r2_key, wall_safe_r2_key)
   WHERE source_table = 'papic_guest_captures' AND source_id = ANY (v_ids);

  BEGIN
    PERFORM set_config('setnayan.allow_guest_capture_move', 'on', true);

    UPDATE public.papic_guest_captures c
       SET event_id                = v_to_event,
           guest_id                = p_to_guest_id,
           client_capture_id       = NULL,
           wall_hidden_by_guest_id = NULL,
           r2_object_key           = coalesce(p_key_map ->> c.r2_object_key, c.r2_object_key),
           display_r2_key          = coalesce(p_key_map ->> c.display_r2_key, c.display_r2_key),
           thumb_r2_key            = coalesce(p_key_map ->> c.thumb_r2_key, c.thumb_r2_key),
           poster_r2_key           = coalesce(p_key_map ->> c.poster_r2_key, c.poster_r2_key),
           tile_r2_key             = coalesce(p_key_map ->> c.tile_r2_key, c.tile_r2_key),
           wall_safe_r2_key        = coalesce(p_key_map ->> c.wall_safe_r2_key, c.wall_safe_r2_key),
           clip_web_r2_key         = coalesce(p_key_map ->> c.clip_web_r2_key, c.clip_web_r2_key),
           safe_display_r2_key     = coalesce(p_key_map ->> c.safe_display_r2_key, c.safe_display_r2_key),
           safe_tile_r2_key        = coalesce(p_key_map ->> c.safe_tile_r2_key, c.safe_tile_r2_key),
           safe_thumb_r2_key       = coalesce(p_key_map ->> c.safe_thumb_r2_key, c.safe_thumb_r2_key)
     WHERE c.capture_id = ANY (v_ids);

    PERFORM set_config('setnayan.allow_guest_capture_move', v_prev, true);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('setnayan.allow_guest_capture_move', v_prev, true);
    RAISE;
  END;

  -- Proof, not hope: every row now names the target seat (the trigger's pin would have silently kept the old one).
  IF EXISTS (SELECT 1 FROM public.papic_guest_captures WHERE capture_id = ANY (v_ids) AND guest_id <> p_to_guest_id) THEN
    RAISE EXCEPTION 'MOVE_PINNED: a shot did not move — nothing was changed' USING ERRCODE = 'internal_error';
  END IF;

  IF v_refund > 0 THEN
    UPDATE public.papic_event_pool_usage
       SET points_used = greatest(0, points_used - v_refund), updated_at = now()
     WHERE event_id = v_from_event;
  END IF;

  INSERT INTO public.admin_audit_log (action, target_table, target_id, before_json, after_json, reason, actor_user_id)
  VALUES (
    'papic_move_guest_captures', 'papic_guest_captures', p_from_guest_id::text,
    jsonb_build_object('event_id', v_from_event, 'guest_id', p_from_guest_id, 'capture_ids', to_jsonb(v_ids)),
    v_summary - 'keys' || jsonb_build_object('key_map', p_key_map, 'allow_other_person', coalesce(p_allow_other_person, false)),
    btrim(p_reason), p_actor_user_id
  );

  RETURN v_summary || jsonb_build_object('applied', true);
END;
$function$;

REVOKE ALL ON FUNCTION public.papic_move_guest_captures(uuid, uuid, uuid[], jsonb, text, uuid, boolean, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.papic_move_guest_captures(uuid, uuid, uuid[], jsonb, text, uuid, boolean, boolean) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.papic_move_guest_captures(uuid, uuid, uuid[], jsonb, text, uuid, boolean, boolean) TO service_role;

COMMENT ON FUNCTION public.papic_move_guest_captures(uuid, uuid, uuid[], jsonb, text, uuid, boolean, boolean) IS
  'The ONE door through the guest_id pin on papic_guest_captures (owner 2026-12-03: shots misfiled to another event by '
  'the active-pass camera bug). Preview by default (p_apply=false, writes nothing). Apply moves the shots, their '
  'Kwento and wall rows, rewrites every storage key to the copies the app made in the target seat''s folder '
  '(all-or-nothing), drops what belonged to the old event (tags, story items, chapter links, challenge completions, '
  'other guests'' Kwento), gives the old pot back its credits conservatively, never charges the target, and writes '
  'one admin_audit_log row. Same account on both seats unless p_allow_other_person. service_role only.';

COMMIT;
