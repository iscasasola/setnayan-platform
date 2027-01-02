-- "Done — start the next part": a part planned for a day BEFORE the event (a rehearsal) that nobody started is not next
-- any more once the event's own first day has come. Before that day it runs as it did. The screens name "next" by the
-- same rule (`dayWentPast`, lib/run-of-show.ts).
--
-- `advance_schedule_block` is the text of 20271417500477; only that one condition is new. A part that runs is not
-- touched, and pressing one part by name still starts that part. Who may press it is as it was. Its grants stand
-- (CREATE OR REPLACE).
CREATE OR REPLACE FUNCTION public.advance_schedule_block(p_block_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event_id   UUID;
  v_run_state  public.schedule_run_state;
  v_sort_order INT;
  v_start_at   TIMESTAMPTZ;
  v_is_moment  BOOLEAN;
  v_rows       INTEGER;
  v_live_count INTEGER;
  v_next_id    UUID;
  v_first_day  DATE;
BEGIN
  -- FOR UPDATE serializes concurrent advancers (double-tap / two devices): the
  -- second waits, re-reads the now-changed row, and is caught by the idempotent
  -- branches below.
  SELECT event_id, run_state, sort_order, start_at, parent_block_id IS NOT NULL
    INTO v_event_id, v_run_state, v_sort_order, v_start_at, v_is_moment
    FROM public.event_schedule_blocks
   WHERE block_id = p_block_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'block_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Ownership — host/couple (event membership) ∪ delegate coordinator with
  -- schedule:edit (event_moderators, widened 20270917100000) ∪ the booked
  -- COORDINATOR ∪ admin.
  --
  -- ⛔ THE THIRD ARM IS `my_coordinated_day_event_ids` (the booked coordinator's people who work this day), NOT
  -- `current_vendor_booked_event_ids`. Widening it back admits every supplier
  -- contracted on the wedding — caterer, florist, photographer — to the control
  -- that runs somebody's ceremony. That was the live authorisation gap this
  -- migration closes; see the header.
  IF v_event_id NOT IN (SELECT public.current_couple_event_ids())
     AND (COALESCE(public.moderator_area_level(v_event_id, 'schedule'), '') <> 'edit' OR public.is_helper_seat(v_event_id))
     AND v_event_id NOT IN (SELECT public.my_coordinated_day_event_ids())
     AND NOT public.is_admin() THEN
    -- EXPLICIT and thrown before any row is touched: a refusal must never be
    -- mistakable for the idempotent no-ops below.
    RAISE EXCEPTION 'not_on_this_event' USING ERRCODE = '42501';
  END IF;

  -- IDEMPOTENCY: an already-done block is a benign no-op (single-winner already
  -- won) — return gracefully so a retry/double-tap still shows "done".
  IF v_run_state = 'done' THEN
    RETURN jsonb_build_object('status', 'already', 'block_id', p_block_id);
  END IF;

  -- ── START branch ─────────────────────────────────────────────────────────
  -- Target is 'upcoming'. Only START it (don't mark done) when NOTHING on the
  -- event is currently live — otherwise an 'upcoming' target is a no-op (the
  -- caller should advance the live block first). run_state='upcoming' in the
  -- WHERE is the single-winner gate.
  IF v_run_state = 'upcoming' THEN
    SELECT count(*) INTO v_live_count
      FROM public.event_schedule_blocks
     WHERE event_id = v_event_id AND run_state = 'live';
    IF v_live_count > 0 THEN
      RETURN jsonb_build_object('status', 'noop_live_in_progress', 'block_id', p_block_id);
    END IF;
    UPDATE public.event_schedule_blocks
       SET run_state       = 'live',
           actual_start_at = COALESCE(actual_start_at, NOW()),
           updated_at      = NOW()
     WHERE block_id = p_block_id
       AND run_state = 'upcoming';
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      RETURN jsonb_build_object('status', 'already', 'block_id', p_block_id);
    END IF;
    RETURN jsonb_build_object('status', 'started', 'block_id', p_block_id);
  END IF;

  -- ── ADVANCE branch (target is 'live') ────────────────────────────────────
  -- Mark this block done. run_state='live' in the WHERE is the single-winner
  -- gate (defense in depth alongside FOR UPDATE) — atomic even if the lock is
  -- ever removed.
  UPDATE public.event_schedule_blocks
     SET run_state     = 'done',
         actual_end_at = NOW(),
         updated_at    = NOW()
   WHERE block_id = p_block_id
     AND run_state = 'live';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    -- Lost the race between the FOR UPDATE read and the UPDATE (only possible if
    -- the lock is removed) — report already-done.
    RETURN jsonb_build_object('status', 'already', 'block_id', p_block_id);
  END IF;

  -- The event's own first day, once it has come. Before it, or with only a month chosen: NULL, and nothing is left out.
  SELECT public.known_event_day(e.event_date, e.event_date_precision) INTO v_first_day
    FROM public.events e WHERE e.event_id = v_event_id;
  IF v_first_day > (now() AT TIME ZONE 'Asia/Manila')::date THEN
    v_first_day := NULL;
  END IF;

  -- Light the NEXT block live (by time, a chapter before its moments, then sort_order). Only an
  -- 'upcoming' block strictly after this one is promoted, so re-advancing
  -- earlier in the list never resurrects a finished block.
  SELECT block_id
    INTO v_next_id
    FROM public.event_schedule_blocks
   WHERE event_id = v_event_id
     AND run_state = 'upcoming'
     -- A chapter with no time yet, and the moments in it, wait for a time: they are never lit by "next".
     AND time_tba IS NOT TRUE
     AND NOT EXISTS (SELECT 1 FROM public.event_schedule_blocks parent
                      WHERE parent.block_id = event_schedule_blocks.parent_block_id
                        AND parent.time_tba IS TRUE)
     -- A part planned before the event's first day (a rehearsal nobody started) is not next once that day has come.
     -- `start_at` holds the venue's wall clock in UTC, so its UTC date is its planned day. After midnight nothing changes:
     -- last night's parts were planned for the event's own day.
     AND (v_first_day IS NULL OR (start_at AT TIME ZONE 'UTC')::date >= v_first_day)
     AND (start_at, parent_block_id IS NOT NULL, sort_order, block_id) > (v_start_at, v_is_moment, v_sort_order, p_block_id)
   ORDER BY start_at ASC, (parent_block_id IS NOT NULL) ASC, sort_order ASC, block_id ASC
   LIMIT 1
   FOR UPDATE;

  IF v_next_id IS NOT NULL THEN
    UPDATE public.event_schedule_blocks
       SET run_state       = 'live',
           actual_start_at = COALESCE(actual_start_at, NOW()),
           updated_at      = NOW()
     WHERE block_id = v_next_id
       AND run_state = 'upcoming';
  END IF;

  RETURN jsonb_build_object(
    'status',   'ok',
    'block_id', p_block_id,
    'next_id',  v_next_id);
END;
$function$;
