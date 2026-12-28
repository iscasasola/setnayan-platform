-- 📅 A booking for "July 2027" blocks no day: the day is not chosen, and the shop still sells it to others. The booking
-- stays in the shop's lists and in the calendar's own line for it. The day is blocked by itself when the hosts pick it.
-- Needs public.known_event_day (the migration before this one). A seat on a schedule was already taken for a chosen day
-- only (acquire_schedule_pools).

-- 1 · the settled fee
CREATE OR REPLACE FUNCTION public.vendor_hold_date_on_fee_settled(p_charge_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v RECORD;
BEGIN
  SELECT c.status                AS charge_status,
         ev.marketplace_vendor_id AS vpid,
         ev.status                AS booking_status,
         ev.archived_at           AS archived_at,
         public.known_event_day(e.event_date, e.event_date_precision) AS event_date -- ⟵ CHANGED
    INTO v
    FROM public.booking_fee_charges c
    JOIN public.event_vendors ev ON ev.vendor_id = c.event_vendor_id
    JOIN public.events e         ON e.event_id   = ev.event_id
   WHERE c.charge_id = p_charge_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('held', false, 'skipped', 'no_booking');
  END IF;
  IF v.vpid IS NULL THEN
    RETURN jsonb_build_object('held', false, 'skipped', 'not_marketplace');
  END IF;
  IF v.event_date IS NULL THEN
    RETURN jsonb_build_object('held', false, 'skipped', 'no_date');
  END IF;
  -- ⟵ CHANGED: a cancelled booking holds nothing, whatever its fee says.
  IF v.archived_at IS NOT NULL
     OR v.booking_status NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete') THEN
    RETURN jsonb_build_object('held', false, 'skipped', 'not_booked');
  END IF;
  -- ⟵ CHANGED: `waived_promo` is settled.
  IF v.charge_status NOT IN ('paid', 'waived_free5', 'waived_import', 'waived_promo', 'waived_launch') THEN
    RETURN jsonb_build_object('held', false, 'skipped', 'fee_unsettled',
                              'status', v.charge_status);
  END IF;

  PERFORM public.vendor_block_booked_date(v.vpid, v.event_date, 'Booked');
  RETURN jsonb_build_object('held', true, 'date', v.event_date);
END;
$function$;

-- 2 · the recorded deposit
CREATE OR REPLACE FUNCTION public.event_vendor_autoblock_on_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_date DATE;
BEGIN
  -- Only marketplace vendors (manual vendors have no profile / calendar).
  IF NEW.marketplace_vendor_id IS NULL THEN
    RETURN NEW;
  END IF;
  -- Only when the booking actually reaches deposit_paid.
  IF NEW.status <> 'deposit_paid'::public.vendor_status THEN
    RETURN NEW;
  END IF;
  -- On UPDATE, only fire on the considering/... -> deposit_paid transition.
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'deposit_paid'::public.vendor_status THEN
      RETURN NEW;
    END IF;
  END IF;

  SELECT public.known_event_day(e.event_date, e.event_date_precision) INTO v_date -- ⟵ CHANGED
    FROM public.events e WHERE e.event_id = NEW.event_id;
  IF v_date IS NULL THEN
    RETURN NEW;
  END IF;

  -- Exception-safe: a failed auto-block must never roll back the booking.
  BEGIN
    PERFORM public.vendor_block_booked_date(NEW.marketplace_vendor_id, v_date, 'Booked');
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'event_vendor_autoblock_on_booking: block failed for vendor % date %: %',
      NEW.marketplace_vendor_id, v_date, SQLERRM;
  END;

  RETURN NEW;
END;
$function$;

-- 3 · another booking holds a day only by a chosen day
CREATE OR REPLACE FUNCTION public.vendor_unblock_booked_date(p_vendor_profile_id uuid, p_date date, p_except_event_vendor_id uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_deleted int := 0;
BEGIN
  IF p_vendor_profile_id IS NULL OR p_date IS NULL THEN
    RETURN FALSE;
  END IF;

  -- (1) UNCHANGED — another live booking still holds this day by STATUS.
  IF EXISTS (
    SELECT 1
      FROM public.event_vendors ev
      JOIN public.events e ON e.event_id = ev.event_id
     WHERE ev.marketplace_vendor_id = p_vendor_profile_id
       AND ev.status IN (
             'deposit_paid'::public.vendor_status,
             'delivered'::public.vendor_status,
             'complete'::public.vendor_status
           )
       AND public.known_event_day(e.event_date, e.event_date_precision) = p_date -- ⟵ CHANGED
       AND (p_except_event_vendor_id IS NULL
            OR ev.vendor_id <> p_except_event_vendor_id)
  ) THEN
    RETURN FALSE;
  END IF;

  -- (2) another booking holds this day by a SETTLED FEE.
  IF EXISTS (
    SELECT 1
      FROM public.booking_fee_charges c
      JOIN public.event_vendors ev ON ev.vendor_id = c.event_vendor_id
      JOIN public.events e         ON e.event_id   = ev.event_id
     WHERE ev.marketplace_vendor_id = p_vendor_profile_id
       -- ⟵ CHANGED: `waived_promo` is settled.
       AND c.status IN ('paid', 'waived_free5', 'waived_import', 'waived_promo', 'waived_launch')
       -- ⟵ CHANGED: only while that booking is still booked — a paid fee
       -- outlives a cancellation (owner #9) and must not hold a day forever.
       AND ev.archived_at IS NULL
       AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
       AND public.known_event_day(e.event_date, e.event_date_precision) = p_date -- ⟵ CHANGED
       AND (p_except_event_vendor_id IS NULL
            OR ev.vendor_id <> p_except_event_vendor_id)
  ) THEN
    RETURN FALSE;
  END IF;

  DELETE FROM public.vendor_calendar_blocks
   WHERE vendor_profile_id = p_vendor_profile_id
     AND pool_id IS NULL
     AND block_source = 'setnayan_booking'
     AND (blocked_at AT TIME ZONE 'Asia/Manila')::date = p_date;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted > 0;
END;
$function$;

-- 4 · a cancelled booking gives back a chosen day
CREATE OR REPLACE FUNCTION public.event_vendor_reopen_on_release()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_date      DATE;
  v_row       public.event_vendors%ROWTYPE;
  v_was       BOOLEAN;
  v_is_now    BOOLEAN;
  v_fee_held  BOOLEAN;
BEGIN
  v_row := OLD;

  IF v_row.marketplace_vendor_id IS NULL THEN
    RETURN NULL;
  END IF;

  -- ⟵ NEW: does this booking's own fee hold its day?
  v_fee_held := EXISTS (
    SELECT 1 FROM public.booking_fee_charges c
     WHERE c.event_vendor_id = v_row.vendor_id
       AND c.status IN ('paid', 'waived_free5', 'waived_import', 'waived_promo', 'waived_launch',
                        'carried_over')   -- ⟵ CARRY: the carry runs first, and that fee held this day until now
  );

  v_was := OLD.status IN (
    'deposit_paid'::public.vendor_status,
    'delivered'::public.vendor_status,
    'complete'::public.vendor_status
  ) OR (v_fee_held AND OLD.status = 'contracted'::public.vendor_status);
  IF NOT v_was THEN
    RETURN NULL;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    v_is_now := NEW.status IN (
      'deposit_paid'::public.vendor_status,
      'delivered'::public.vendor_status,
      'complete'::public.vendor_status
    ) OR (v_fee_held AND NEW.status = 'contracted'::public.vendor_status);
    IF v_is_now THEN
      RETURN NULL;  -- contracted → deposit_paid → delivered is not a release.
    END IF;
  END IF;

  SELECT public.known_event_day(e.event_date, e.event_date_precision) INTO v_date -- ⟵ CHANGED
    FROM public.events e WHERE e.event_id = v_row.event_id;
  IF v_date IS NULL THEN
    RETURN NULL;
  END IF;

  BEGIN
    PERFORM public.vendor_unblock_booked_date(
      v_row.marketplace_vendor_id, v_date, v_row.vendor_id
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'event_vendor_reopen_on_release: reopen failed for vendor % date %: %',
      v_row.marketplace_vendor_id, v_date, SQLERRM;
  END;

  RETURN NULL;
END;
$function$;

-- 5 · the same, on a date change
CREATE OR REPLACE FUNCTION public.date_change_release_booking(p_request_id uuid, p_event_vendor_id uuid, p_dropped boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ev       public.event_vendors%ROWTYPE;
  v_req      public.event_date_change_requests%ROWTYPE;
  v_date     DATE;
  v_money    BOOLEAN;
  v_terms    JSONB;
  v_terms_tx TEXT := '';
  v_flag     UUID;
BEGIN
  SELECT * INTO v_ev FROM public.event_vendors WHERE vendor_id = p_event_vendor_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  SELECT * INTO v_req FROM public.event_date_change_requests WHERE request_id = p_request_id;
  SELECT public.known_event_day(e.event_date, e.event_date_precision) INTO v_date -- ⟵ CHANGED
    FROM public.events e WHERE e.event_id = v_ev.event_id;

  -- Money logged against this booking, by any of the signals the couple's own
  -- cancel reads (`bookingMoneyMoved` + the payment log) or a settled fee.
  v_money :=
    v_ev.status IN ('deposit_paid', 'delivered', 'complete')
    OR coalesce(v_ev.deposit_paid_php, 0) > 0
    OR v_ev.deposit_recorded_at IS NOT NULL
    OR EXISTS (SELECT 1 FROM public.event_vendor_payments p WHERE p.vendor_id = v_ev.vendor_id);

  -- The release — the couple's Undo, done for them (never a DELETE: the row
  -- keeps its payment log, and the admin case below points at it).
  UPDATE public.event_vendors
     SET status                    = 'considering',
         selection_match_rank      = NULL,
         linked_vendor_profile_id  = NULL,
         lock_request_state        = CASE WHEN lock_request_state IS NULL THEN NULL ELSE 'cancelled' END,
         lock_request_cancelled_at = CASE WHEN lock_request_state IS NULL THEN lock_request_cancelled_at ELSE now() END,
         updated_at                = now()
   WHERE vendor_id = p_event_vendor_id;

  -- Pool reservations: released, never deleted (owner lock 2026-06-12).
  UPDATE public.vendor_schedule_pool_bookings
     SET released_at = now(),
         release_reason = CASE WHEN p_dropped THEN 'host_cancelled' ELSE 'vendor_cancelled' END
   WHERE event_vendor_id = p_event_vendor_id
     AND released_at IS NULL;

  -- A FEE-held day (20271239789106) is not seen by the status trigger; give it
  -- back too. The function itself refuses when another booking still holds it.
  IF v_ev.marketplace_vendor_id IS NOT NULL AND v_date IS NOT NULL THEN
    BEGIN
      PERFORM public.vendor_unblock_booked_date(v_ev.marketplace_vendor_id, v_date, v_ev.vendor_id);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'date_change_release_booking: reopen failed for % on %: %',
        v_ev.marketplace_vendor_id, v_date, SQLERRM;
    END;
  END IF;

  IF NOT v_money THEN
    RETURN NULL;
  END IF;

  -- 💸 THE MONEY GOES TO THE MANUAL PATH, WITH THE BOOKING'S OWN TERMS ON IT.
  SELECT policy_snapshot_json INTO v_terms
    FROM public.event_vendor_policy_acknowledgements
   WHERE event_id = v_ev.event_id AND event_vendor_id = v_ev.vendor_id
   LIMIT 1;
  IF v_terms IS NOT NULL THEN
    IF coalesce((v_terms ->> 'downpayment_non_refundable')::boolean, false) THEN
      v_terms_tx := v_terms_tx || ' Downpayment marked non-refundable.';
    END IF;
    IF (v_terms ->> 'refund_window_days') IS NOT NULL THEN
      v_terms_tx := v_terms_tx || ' Refundable within ' || (v_terms ->> 'refund_window_days') || ' days of booking.';
    END IF;
    IF nullif(btrim(coalesce(v_terms ->> 'cancellation_terms', '')), '') IS NOT NULL THEN
      v_terms_tx := v_terms_tx || ' Their terms: "' || left(btrim(v_terms ->> 'cancellation_terms'), 2000) || '"';
    END IF;
  END IF;
  IF v_terms_tx = '' THEN
    v_terms_tx := ' No cancellation terms were acknowledged on this booking.';
  END IF;

  INSERT INTO public.force_majeure_flags (event_id, event_vendor_id, couple_user_id, flag_type, description)
  VALUES (
    v_ev.event_id,
    v_ev.vendor_id,
    v_req.asked_by_user_id,
    'other',
    left(
      'Date change: ' || coalesce(nullif(btrim(v_ev.vendor_name), ''), 'A booked supplier') ||
      CASE WHEN p_dropped
        THEN ' was released by the couple after 3 days without an answer'
        ELSE ' unlocked their service' END ||
      ' when the couple asked to move from ' || coalesce(v_req.from_date::text, 'no date') ||
      ' to ' || v_req.proposed_date::text ||
      '. Money is logged against this booking, so the deposit is settled by the cancellation terms on the booking —' ||
      ' Setnayan does not decide a refund.' || v_terms_tx,
      4000
    )
  )
  RETURNING flag_id INTO v_flag;

  RETURN v_flag;
END $function$;

-- 6 · the same, on a reversed fee
CREATE OR REPLACE FUNCTION public.vendor_release_date_on_fee_reversed(p_charge_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v RECORD;
  v_reopened BOOLEAN;
BEGIN
  SELECT ev.vendor_id              AS event_vendor_id,
         ev.marketplace_vendor_id  AS vpid,
         public.known_event_day(e.event_date, e.event_date_precision) AS event_date -- ⟵ CHANGED
    INTO v
    FROM public.booking_fee_charges c
    JOIN public.event_vendors ev ON ev.vendor_id = c.event_vendor_id
    JOIN public.events e         ON e.event_id   = ev.event_id
   WHERE c.charge_id = p_charge_id;

  IF NOT FOUND OR v.vpid IS NULL OR v.event_date IS NULL THEN
    RETURN jsonb_build_object('reopened', false, 'skipped', 'no_booking');
  END IF;

  -- Exclude THIS booking, or its own (now-reversed) charge would still be found
  -- by check (2) above and keep the date shut against itself.
  v_reopened := public.vendor_unblock_booked_date(v.vpid, v.event_date, v.event_vendor_id);
  RETURN jsonb_build_object('reopened', v_reopened, 'date', v.event_date);
END;
$function$;

-- 7 · the block follows the event: also when the hosts turn "July 2027" into 1 July 2027 (the date stays, the
--     precision changes), so the trigger listens to both columns.
CREATE OR REPLACE FUNCTION public.events_booked_dates_follow_the_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r RECORD;
  -- ⟵ CHANGED: the chosen day, before and after. NULL on one side = a month there.
  v_old DATE := public.known_event_day(OLD.event_date, OLD.event_date_precision);
  v_new DATE := public.known_event_day(NEW.event_date, NEW.event_date_precision);
BEGIN
  IF OLD.event_date IS NULL OR NEW.event_date IS NULL OR v_old IS NOT DISTINCT FROM v_new THEN
    RETURN NULL;
  END IF;

  FOR r IN
    SELECT ev.vendor_id, ev.marketplace_vendor_id
      FROM public.event_vendors ev
     WHERE ev.event_id = NEW.event_id
       AND ev.marketplace_vendor_id IS NOT NULL
       AND (
         ev.status IN ('deposit_paid', 'delivered', 'complete')
         OR (
           -- ⟵ CHANGED: a fee-held day belongs to a booking still booked.
           ev.archived_at IS NULL
           AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
           AND EXISTS (
             SELECT 1 FROM public.booking_fee_charges c
              WHERE c.event_vendor_id = ev.vendor_id
                -- ⟵ CHANGED: `waived_promo` is settled.
                AND c.status IN ('paid', 'waived_free5', 'waived_import', 'waived_promo', 'waived_launch')
           )
         )
       )
  LOOP
    BEGIN
      PERFORM public.vendor_unblock_booked_date(r.marketplace_vendor_id, v_old, r.vendor_id); -- ⟵ CHANGED: does nothing without a day
      PERFORM public.vendor_block_booked_date(r.marketplace_vendor_id, v_new, 'Booked');    -- ⟵ CHANGED: does nothing without a day
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'events_booked_dates_follow_the_event: % from % to %: %',
        r.marketplace_vendor_id, OLD.event_date, NEW.event_date, SQLERRM;
    END;
  END LOOP;

  -- ⟵ CHANGED: a seat moves to a chosen day only; until then it stays where it was.
  BEGIN
    UPDATE public.vendor_schedule_pool_bookings
       SET booked_date = COALESCE(v_new, booked_date)
     WHERE event_id = NEW.event_id
       AND released_at IS NULL;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'events_booked_dates_follow_the_event: pools for %: %', NEW.event_id, SQLERRM;
  END;

  RETURN NULL;
END $function$;

DROP TRIGGER IF EXISTS events_booked_dates_follow_the_event ON public.events;
CREATE TRIGGER events_booked_dates_follow_the_event
  AFTER UPDATE OF event_date, event_date_precision ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.events_booked_dates_follow_the_event();

-- 8 · The blocks already made on a stand-in day. Only for a live booking whose own event says a month, only that
--     shop, only that day, only the block a booking made ("setnayan_booking"). vendor_unblock_booked_date (3) keeps the
--     day when another booking has chosen it. A block the shop made itself is another source and is not touched.
DO $$
DECLARE
  r RECORD;
  v_freed INT := 0;
BEGIN
  FOR r IN
    SELECT DISTINCT ev.marketplace_vendor_id AS shop, e.event_date AS day
      FROM public.event_vendors ev
      JOIN public.events e ON e.event_id = ev.event_id
     WHERE ev.marketplace_vendor_id IS NOT NULL
       AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
       AND e.event_date IS NOT NULL
       AND public.known_event_day(e.event_date, e.event_date_precision) IS NULL
  LOOP
    IF public.vendor_unblock_booked_date(r.shop, r.day) THEN
      v_freed := v_freed + 1;
    END IF;
  END LOOP;
  RAISE NOTICE 'days freed that nobody chose: %', v_freed;
END $$;
