-- THE SERVER MAY HOLD A DAY. When a payment is confirmed, the app's server holds the booking's day in the shop's calendar with
-- its own key. `acquire_schedule_pools` knew three people (the couple, the shop, an admin), and the server is none of them, so
-- it answered `not_authorized` and nothing was held. The server is the fourth, by its role; `release_schedule_pools` the same,
-- so that what it holds it can give back. Nothing else in either function changes, and nobody signed in may do more.
-- Idempotent. No table, column, row, grant or policy changes.

CREATE OR REPLACE FUNCTION public.acquire_schedule_pools(p_event_id uuid, p_event_vendor_id uuid, p_pool_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_date      DATE;
  v_precision TEXT;
  v_pool      RECORD;
  v_used      INT;
  v_closed    BOOLEAN;
  v_locked    BOOLEAN;
  v_whitelist BOOLEAN;
  v_qty       INT;
  v_style     TEXT;
  v_service   UUID;
  v_have      INT;
BEGIN
  -- ── Authorization (WIDENED 2026-08-04 · PR-I) ──────────────────────────
  -- Three principals, each proving ownership of a DIFFERENT side of the same
  -- booking. A caller who is none of them is still refused, exactly as before.
  IF p_event_id NOT IN (SELECT public.current_couple_event_ids())
     AND p_event_vendor_id NOT IN (SELECT public.current_vendor_event_vendor_ids())
     AND NOT public.is_admin()
     -- The app's own server: it asks after its own check of who is acting (a confirmed payment).
     AND COALESCE(auth.role(), '') <> 'service_role' THEN
    RETURN jsonb_build_object('status', 'not_authorized');
  END IF;

  IF p_pool_ids IS NULL OR array_length(p_pool_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('status', 'no_pools');
  END IF;

  SELECT event_date, event_date_precision
    INTO v_date, v_precision
    FROM public.events
   WHERE event_id = p_event_id;

  -- Eventual-consistency doctrine: no day-precise date → degrade OPEN
  -- (the atomic gate engages the moment the couple locks a real day).
  IF v_date IS NULL OR v_precision IS DISTINCT FROM 'day' THEN
    RETURN jsonb_build_object('status', 'no_date');
  END IF;

  -- 🗓 STEP 4 (2026-11-19): this booking's size. A by-the-piece booking takes its booked_quantity (the supplier's
  -- yes, set_booked_quantity); every other booking takes 1, exactly as before. An Always available card is never
  -- counted (owner ruling 4): it takes no seat and is never on the calendar.
  SELECT COALESCE(ev.booked_quantity, 1), vs.availability_style, ev.service_id
    INTO v_qty, v_style, v_service
    FROM public.event_vendors ev
    LEFT JOIN public.vendor_services vs ON vs.vendor_service_id = ev.service_id
   WHERE ev.vendor_id = p_event_vendor_id;
  IF v_style = 'none' THEN
    RETURN jsonb_build_object('status', 'ok', 'pool_ids', '[]'::jsonb, 'booked_date', v_date, 'counted', false);
  END IF;
  v_qty := COALESCE(v_qty, 1);

  -- 🔢 Pieces are counted against the CARD's own number only (header 3) — under the shop's one lock, the same count
  -- and the same number the yes reads (service_card_bookings_on · service_card_daily_limit).
  IF v_style = 'piece' THEN
    PERFORM public.lock_shop_day_counts(v_service);
    v_have := public.service_card_daily_limit(v_service);
    IF v_have IS NOT NULL
       AND public.service_card_bookings_on(v_service, v_date, p_event_vendor_id) + v_qty > v_have THEN
      RETURN jsonb_build_object('status', 'full', 'pool_id', NULL, 'pool_label', NULL);
    END IF;
  END IF;

  -- Lock every pool row, DETERMINISTIC ORDER (pool_id) so two concurrent
  -- bundles spanning overlapping pool sets can never deadlock.
  FOR v_pool IN
    SELECT pool_id, pool_label, daily_booking_capacity, vendor_profile_id
      FROM public.vendor_schedule_pools
     WHERE pool_id = ANY (p_pool_ids)
       AND is_active
     ORDER BY pool_id
       FOR UPDATE
  LOOP
    -- (a) Closure blocks: a manual/synced block covering the date — a one-off
    --     range or a REPEAT (2026-10-14) — either scoped to this pool or
    --     org-wide (pool_id IS NULL), closes the date outright regardless of
    --     capacity. Only an ALL-DAY block closes a date: a morning/afternoon/
    --     evening block refuses only the times it meets (the slot gate).
    SELECT EXISTS (
      SELECT 1 FROM public.vendor_calendar_blocks b
       WHERE b.vendor_profile_id = v_pool.vendor_profile_id
         AND b.block_source IN ('manual', 'synced_calendar')
         AND (b.pool_id = v_pool.pool_id OR b.pool_id IS NULL)
         AND b.day_part = 'all_day'
         AND public.calendar_block_on_day(b.blocked_at, b.blocked_until, b.repeat_rule, b.repeat_until, v_date)
    ) INTO v_closed;
    IF v_closed THEN
      RETURN jsonb_build_object('status', 'blocked', 'pool_id', v_pool.pool_id);
    END IF;

    -- (a2) An explicit vendor-set day state (pool-scoped or org-wide).
    --      locked  → hard hold, cannot book (like a closure).
    --      whitelist → approve-first, the acquire is HELD for vendor review.
    SELECT
      bool_or(ds.day_state = 'locked'),
      bool_or(ds.day_state = 'whitelist')
      INTO v_locked, v_whitelist
      FROM public.vendor_calendar_day_states ds
     WHERE ds.vendor_profile_id = v_pool.vendor_profile_id
       AND ds.state_date = v_date
       AND (ds.pool_id = v_pool.pool_id OR ds.pool_id IS NULL);
    IF COALESCE(v_locked, FALSE) THEN
      RETURN jsonb_build_object('status', 'locked', 'pool_id', v_pool.pool_id);
    END IF;
    IF COALESCE(v_whitelist, FALSE) THEN
      RETURN jsonb_build_object('status', 'whitelist', 'pool_id', v_pool.pool_id);
    END IF;

    -- (b) Occupancy = live app reservations (other booking rows) +
    --     external-client jobs on this pool overlapping the date (one-off and
    --     all-day by CHECK, asked through the same rule).
    v_used := public.schedule_pool_taken_on(v_pool.pool_id, v_date, p_event_vendor_id);

    -- All or nothing: every booking that takes 1 is refused exactly as before (used + 1 > cap ⇔ used >= cap). A piece
    -- booking was checked against its card above — the schedule's number does not hold pieces.
    IF v_style IS DISTINCT FROM 'piece' AND v_used + 1 > v_pool.daily_booking_capacity THEN
      RETURN jsonb_build_object(
        'status', 'full',
        'pool_id', v_pool.pool_id,
        'pool_label', v_pool.pool_label);
    END IF;
  END LOOP;

  -- All pools clear under held locks → consume every one. Idempotent on
  -- re-acquire via the live-uniqueness partial index.
  --
  -- ⚠ THE `AND sp.is_active` BELOW IS THE FIX (2026-08-01). Without it this
  -- INSERT quantified over a WIDER set than the validation loop above, so an
  -- inactive pool skipped every gate and still got a row. The two halves must
  -- always name the same set; if a future change adds a predicate to the loop,
  -- it belongs here too.
  INSERT INTO public.vendor_schedule_pool_bookings
    (pool_id, vendor_profile_id, event_vendor_id, event_id, booked_date)
  SELECT sp.pool_id, sp.vendor_profile_id, p_event_vendor_id, p_event_id, v_date
    FROM public.vendor_schedule_pools sp
   WHERE sp.pool_id = ANY (p_pool_ids)
     AND sp.is_active
  ON CONFLICT (pool_id, event_vendor_id) WHERE released_at IS NULL
  DO NOTHING;

  RETURN jsonb_build_object(
    'status', 'ok',
    'pool_ids', to_jsonb(p_pool_ids),
    'booked_date', v_date);
END;
$function$
;

CREATE OR REPLACE FUNCTION public.release_schedule_pools(p_event_vendor_id uuid, p_reason text DEFAULT 'host_cancelled'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event_id UUID;
  v_allowed  BOOLEAN;
  v_count    INT;
BEGIN
  SELECT event_id INTO v_event_id
    FROM public.event_vendors
   WHERE vendor_id = p_event_vendor_id;
  IF v_event_id IS NULL THEN
    RETURN jsonb_build_object('status', 'not_found');
  END IF;

  SELECT (
    v_event_id IN (SELECT public.current_couple_event_ids())
    -- The app's own server, after its own check of who is acting.
    OR COALESCE(auth.role(), '') = 'service_role'
    OR EXISTS (
      SELECT 1
        FROM public.vendor_schedule_pool_bookings pb
        JOIN public.vendor_profiles vp USING (vendor_profile_id)
       WHERE pb.event_vendor_id = p_event_vendor_id
         AND vp.user_id = auth.uid())
  ) INTO v_allowed;
  IF NOT v_allowed THEN
    RETURN jsonb_build_object('status', 'not_authorized');
  END IF;

  UPDATE public.vendor_schedule_pool_bookings
     SET released_at = NOW(),
         release_reason = CASE
           WHEN p_reason IN ('host_cancelled','vendor_cancelled',
                             'force_majeure','status_downgrade','admin')
           THEN p_reason ELSE 'host_cancelled' END
   WHERE event_vendor_id = p_event_vendor_id
     AND released_at IS NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  RETURN jsonb_build_object('status', 'ok', 'released', v_count);
END;
$function$
;
