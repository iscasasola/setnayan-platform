-- A released package lets its supplier go.
--
-- After a release the couple can ask the same supplier again. That is a booking on its own: the supplier's yes books that
-- supplier and nothing else, at a total the supplier gives for it.
--
--   1. `release_package`: the package's main line goes on as a supplier on their own. It has no package and no agreed
--      total. The released booking keeps its record (total, copy of the package, main line).
--      A first payment that was "Not received" stays in the list of payments, and the next booking starts without its marks.
--   2. `vendor_agree_to_lock`: the other lines follow a yes only while the package is booked or being asked for.
--
--   3. Once: the main line of a package that was let go before this is set the same way, and only while nothing stands on
--      it: still considered, not asked, no payment marked or logged. What it said is kept first in
--      `package_main_lines_let_go`, which only the server reads, so the rows and their count can be read there afterwards.
--
-- Each function is the one that runs today with the change named above; nothing else in them moved. The app that runs
-- today reads both the same way: it takes the released booking's supplier from the booking.

CREATE OR REPLACE FUNCTION public.release_package(p_actor UUID, p_event_id UUID, p_booking_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_rows   UUID[];
  v_shop   UUID;
  v_status TEXT;
  v_is_shop   BOOLEAN;
  v_settled   BOOLEAN;
  v_marked    BOOLEAN;
  v_confirmed BOOLEAN;
  v_logged    BOOLEAN;
BEGIN
  IF p_actor IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.event_members m
        WHERE m.event_id = p_event_id AND m.user_id = p_actor AND m.member_type = 'couple') THEN
    RAISE EXCEPTION 'release_package: NOT_THE_COUPLE' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(held.vendor_id), (array_agg(held.marketplace_vendor_id) FILTER (WHERE held.marketplace_vendor_id IS NOT NULL))[1]
    INTO v_rows, v_shop
    FROM (SELECT ev.vendor_id, ev.marketplace_vendor_id
            FROM public.event_vendors ev
           WHERE ev.event_id = p_event_id AND ev.event_vendor_package_id = p_booking_id
           ORDER BY (ev.package_role IS DISTINCT FROM 'anchor'), ev.vendor_id
             FOR UPDATE) held;
  SELECT status INTO v_status FROM public.event_vendor_packages
   WHERE booking_id = p_booking_id AND event_id = p_event_id
     FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'not_found');
  ELSIF v_status = 'released' THEN
    RETURN jsonb_build_object('status', 'already');
  ELSIF v_status <> 'locked' THEN
    RETURN jsonb_build_object('status', 'not_booked');
  END IF;

  -- The rule of lib/booking-cancel-refusal.ts. A payment the supplier confirmed, or a booking that is finished: the way
  -- on is a report. A first payment the host marked: the supplier answers it first. A payment "Not received" holds
  -- nothing. A supplier with no shop here can neither answer nor be reported to, so only a logged payment counts there.
  SELECT bool_or(ev.marketplace_vendor_id IS NOT NULL),
         bool_or(ev.deposit_acknowledged_at IS NOT NULL OR ev.status IN ('delivered', 'complete')),
         bool_or((ev.deposit_declined_at IS NULL OR ev.deposit_acknowledged_at IS NOT NULL)
                 AND (ev.status = 'deposit_paid' OR COALESCE(ev.deposit_paid_php, 0) > 0 OR ev.deposit_recorded_at IS NOT NULL))
    INTO v_is_shop, v_settled, v_marked
    FROM public.event_vendors ev
   WHERE ev.vendor_id = ANY (v_rows);
  SELECT COALESCE(bool_or(p.vendor_confirmed_at IS NOT NULL), FALSE), count(*) > 0
    INTO v_confirmed, v_logged
    FROM public.event_vendor_payments p
    JOIN public.event_vendors ev ON ev.vendor_id = p.vendor_id
   WHERE p.vendor_id = ANY (v_rows)
     AND p.payment_refused_at IS NULL
     AND NOT (p.is_deposit_record AND ev.deposit_declined_at IS NOT NULL AND ev.deposit_acknowledged_at IS NULL);
  IF v_confirmed OR (v_is_shop AND v_settled) THEN
    RETURN jsonb_build_object('status', 'money_moved');
  ELSIF v_is_shop AND v_marked THEN
    RETURN jsonb_build_object('status', 'waits_for_answer');
  ELSIF v_logged THEN
    RETURN jsonb_build_object('status', 'payment_logged');
  END IF;

  -- The supplier's yes is taken back with the booking, as a single supplier's Undo does. Its accepted quote is retired by
  -- the app right after: a quote that stands a moment longer than its booking books nothing, the other way round would
  -- leave a booking without its price.
  UPDATE public.event_vendors
     SET status = 'considering',
         lock_request_state = CASE WHEN lock_request_state = 'agreed' THEN 'cancelled' ELSE lock_request_state END,
         lock_request_cancelled_at = CASE WHEN lock_request_state = 'agreed' THEN now() ELSE lock_request_cancelled_at END,
         updated_at = now()
   WHERE vendor_id = ANY (v_rows);
  -- A first payment that was "Not received" stays in the list, as any other payment that was not received, with its reason
  -- and any ruling on it. The next booking of this supplier has a first payment, an answer and a gift of its own: the same
  -- step as in `book_package`.
  UPDATE public.event_vendor_payments p
     SET is_deposit_record = FALSE, payment_refused_at = ev.deposit_declined_at,
         payment_refusal_reason = left(ev.deposit_decline_reason, 240), payment_refused_by_user_id = ev.deposit_declined_by_user_id,
         payment_dispute_settled_at = ev.deposit_dispute_settled_at, payment_dispute_outcome = ev.deposit_dispute_outcome,
         payment_dispute_note = left(ev.deposit_dispute_note, 500), payment_dispute_settled_by_user_id = ev.deposit_dispute_settled_by_user_id,
         proof_r2_key = COALESCE(p.proof_r2_key, ev.deposit_proof_url)
    FROM public.event_vendors ev
   WHERE ev.vendor_id = p.vendor_id AND p.vendor_id = ANY (v_rows) AND p.is_deposit_record
     AND ev.deposit_declined_at IS NOT NULL AND ev.deposit_acknowledged_at IS NULL;
  UPDATE public.event_vendors
     SET deposit_recorded_at = NULL, deposit_paid_php = NULL, deposit_proof_url = NULL, deposit_method_id = NULL, deposit_method_label = NULL,
         deposit_declined_at = NULL, deposit_decline_reason = NULL, deposit_declined_by_user_id = NULL,
         deposit_dispute_settled_at = NULL, deposit_dispute_outcome = NULL, deposit_dispute_note = NULL, deposit_dispute_settled_by_user_id = NULL
   WHERE vendor_id = ANY (v_rows) AND deposit_declined_at IS NOT NULL AND deposit_acknowledged_at IS NULL;
  UPDATE public.event_vendors
     SET setnayan_gift_locked_at = NULL, setnayan_gift_offered_at_lock = NULL, setnayan_gift_credits_at_lock = NULL,
         setnayan_gift_centavos_at_lock = NULL, setnayan_gift_fee_basis_centavos = NULL
   WHERE vendor_id = ANY (v_rows) AND setnayan_gift_confirmed_at IS NULL AND setnayan_gift_locked_at IS NOT NULL;
  -- The main line goes on as a supplier on their own: no package, and no agreed total until the supplier gives one. The
  -- booking keeps its own total, its own copy of the package and which line was its main one.
  -- A change agreed for this booking is already in that total, and is no part of a next one.
  UPDATE public.event_vendor_packages
     SET main_line_before = COALESCE(main_line_before, '{}'::jsonb) || jsonb_build_object('changes_of_this_booking', c.lines)
    FROM (SELECT jsonb_agg(to_jsonb(li) ORDER BY li.created_at) AS lines
            FROM public.event_vendor_line_items li JOIN public.event_vendors ev ON ev.vendor_id = li.vendor_id
           WHERE li.vendor_id = ANY (v_rows) AND ev.package_role = 'anchor' AND li.is_change_delta) c
   WHERE booking_id = p_booking_id AND c.lines IS NOT NULL;
  DELETE FROM public.event_vendor_line_items li USING public.event_vendors ev
   WHERE ev.vendor_id = li.vendor_id AND li.vendor_id = ANY (v_rows) AND ev.package_role = 'anchor' AND li.is_change_delta;
  PERFORM set_config('setnayan.package_credit_rpc', 'on', true);
  UPDATE public.event_vendors
     SET package_role = NULL, event_vendor_package_id = NULL, package_item_id = NULL, total_cost_php = NULL
   WHERE vendor_id = ANY (v_rows) AND package_role = 'anchor';
  PERFORM set_config('setnayan.package_credit_rpc', 'off', true);
  UPDATE public.event_vendor_packages
     SET status = 'released', released_at = now()
   WHERE booking_id = p_booking_id;
  -- Only the places this booking held.
  UPDATE public.vendor_schedule_pool_bookings
     SET released_at = now(), release_reason = 'host_cancelled'
   WHERE event_vendor_id = ANY (v_rows) AND released_at IS NULL;

  RETURN jsonb_build_object('status', 'released', 'vendor_profile_id', v_shop);
END;
$function$;

CREATE OR REPLACE FUNCTION public.vendor_agree_to_lock(p_event_vendor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_state       TEXT;
  v_expires_at  TIMESTAMPTZ;
  v_agreed_at   TIMESTAMPTZ;
  v_event_id    UUID;
  v_group       TEXT;
  v_status      TEXT;
  v_mvid        UUID;
  v_slot        UUID;
  v_rows        INTEGER;
  v_msg         TEXT;
  v_date        DATE;
  v_prec        TEXT;
  v_event_ids   UUID[];
  v_capacity    INT;
  v_used        INT;
  v_competing   INT;
  v_pkg_id      UUID;
  v_covered     INT;
  v_service     UUID;
  v_daily_cap   INT;
  v_own_qty     INT;
  v_own_style   TEXT;
BEGIN
  -- ── OWNERSHIP ──────────────────────────────────────────────────────────────
  -- NARROWED from the shipped gate, deliberately. current_vendor_event_vendor_ids()
  -- has a second arm matching on event_vendors.service_id via
  -- agent_assigned_service_ids() — and service_id is a column the COUPLE can
  -- write (authenticated holds UPDATE on it; no constraint ties it to
  -- marketplace_vendor_id). That was harmless while this RPC wrote an inert
  -- marker nobody read. It is NOT harmless now that this RPC is the only thing
  -- that creates a booking.
  -- 🔑 RULE: when an RPC becomes the sole authority for a booking, its ownership
  -- predicate may not key on a column the counterparty controls.
  -- The agent arm is kept — staff seats legitimately answer for their org — but
  -- re-anchored so the service must belong to the org that was actually ASKED.
  IF NOT EXISTS (
    SELECT 1
      FROM public.event_vendors ev
     WHERE ev.vendor_id = p_event_vendor_id
       AND (
         ev.marketplace_vendor_id IN (SELECT public.current_vendor_profile_ids())
         OR EXISTS (
           SELECT 1
             FROM public.vendor_services vs
            WHERE vs.vendor_service_id = ev.service_id
              AND vs.vendor_profile_id = ev.marketplace_vendor_id
              AND vs.vendor_service_id IN (SELECT public.agent_assigned_service_ids())
         )
       )
  ) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;

  SELECT lock_request_state, lock_request_expires_at, lock_agreed_at,
         event_id, hard_single_group, status::TEXT, marketplace_vendor_id,
         service_time_slot_id, event_vendor_package_id
    INTO v_state, v_expires_at, v_agreed_at,
         v_event_id, v_group, v_status, v_mvid, v_slot, v_pkg_id
    FROM public.event_vendors
   WHERE vendor_id = p_event_vendor_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_state IS NULL THEN
    RETURN jsonb_build_object('status', 'not_requested', 'event_id', v_event_id);
  END IF;

  IF v_state = 'agreed' THEN
    RETURN jsonb_build_object(
      'status', 'already', 'agreed_at', v_agreed_at, 'event_id', v_event_id);
  END IF;

  IF v_state IN ('declined', 'cancelled', 'expired') THEN
    RETURN jsonb_build_object(
      'status', 'not_pending', 'current', v_state, 'event_id', v_event_id);
  END IF;

  -- LAZY EXPIRY. Kept even though a sweep now exists: the sweep fires on request
  -- traffic, so a vendor can still open a lapsed request between two passes.
  -- Flipping (rather than merely refusing) releases both pending indexes so the
  -- couple can ask again.
  IF v_expires_at IS NOT NULL AND v_expires_at <= NOW() THEN
    UPDATE public.event_vendors
       SET lock_request_state = 'expired',
           updated_at         = NOW()
     WHERE vendor_id = p_event_vendor_id
       AND lock_request_state = 'pending';
    RETURN jsonb_build_object(
      'status', 'expired', 'expired_at', v_expires_at, 'event_id', v_event_id);
  END IF;

  -- ── A CONFIRMED RIVAL IN THE COUPLE'S OWN CATEGORY ─────────────────────────
  -- The couple booked someone else for this hard-single category while the ask
  -- was outstanding. Close the request rather than leaving it to rot in the
  -- pending index. 'cancelled' is the honest value — every path that can confirm
  -- a hard-single sibling is couple-initiated, so the couple did withdraw it, by
  -- booking elsewhere — but the ACTOR IS STAMPED so the record does not lose the
  -- fact that the vendor was here and answered.
  IF v_group IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.event_vendors ev
     WHERE ev.event_id = v_event_id
       AND ev.hard_single_group = v_group
       AND ev.vendor_id <> p_event_vendor_id
       AND ev.archived_at IS NULL
       AND ev.package_role IS DISTINCT FROM 'covered'
       AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
  ) THEN
    UPDATE public.event_vendors
       SET lock_request_state        = 'cancelled',
           lock_request_cancelled_at = NOW(),
           lock_answered_by_user_id  = auth.uid(),
           updated_at                = NOW()
     WHERE vendor_id = p_event_vendor_id
       AND lock_request_state = 'pending';
    RETURN jsonb_build_object(
      'status', 'group_taken', 'event_id', v_event_id);
  END IF;

  -- ── OWNER DECISION 3 · DECLINE THE OTHERS FIRST ───────────────────────────
  -- Service_Schedule_and_Quotation_Flow_2026-06-02.md §T1.4. A vendor may not
  -- take one couple while other couples are still waiting on them for the same
  -- date: they must answer the others first, so nobody loses silently.
  -- Capacity is the owner's documented default of 1 (daily_booking_capacity was
  -- never built — see the header). A vendor with no date on the event has no
  -- date to compete on, so the rule does not apply.
  SELECT e.event_date, e.event_date_precision
    INTO v_date, v_prec
    FROM public.events e
   WHERE e.event_id = v_event_id;

  IF v_mvid IS NOT NULL AND v_date IS NOT NULL AND v_prec = 'day' THEN
    SELECT count(*) INTO v_competing
      FROM public.event_vendors ev
      JOIN public.events e2 ON e2.event_id = ev.event_id
     WHERE ev.marketplace_vendor_id = v_mvid
       AND ev.lock_request_state = 'pending'
       AND ev.archived_at IS NULL
       AND ev.vendor_id <> p_event_vendor_id
       AND e2.event_date = v_date
       AND e2.event_date_precision = 'day';

    IF COALESCE(v_competing, 0) > 0 THEN
      RETURN jsonb_build_object(
        'status', 'resolve_others_first',
        'competing', v_competing,
        'event_date', v_date,
        'event_id', v_event_id);
    END IF;
  END IF;

  -- ── TIME-SLOT CAPACITY ────────────────────────────────────────────────────
  -- Capacity is consumed HERE, not at the couple's ask, because the ask no
  -- longer books anything. The predicate mirrors acquire_service_time_slot's
  -- occupancy count (read from the live function, not retyped from memory).
  IF v_slot IS NOT NULL AND v_date IS NOT NULL AND v_prec = 'day' THEN
    SELECT slot_capacity INTO v_capacity
      FROM public.vendor_service_time_slots
     WHERE slot_id = v_slot
       AND is_active
     FOR UPDATE;

    IF v_capacity IS NOT NULL THEN
      SELECT array_agg(event_id) INTO v_event_ids
        FROM public.events
       WHERE event_date = v_date
         AND event_date_precision = 'day';

      SELECT count(*) INTO v_used
        FROM public.event_vendors
       WHERE service_time_slot_id = v_slot
         AND status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
         AND archived_at IS NULL
         AND event_id = ANY (v_event_ids)
         AND vendor_id <> p_event_vendor_id;

      IF v_used >= v_capacity THEN
        RETURN jsonb_build_object(
          'status', 'slot_full', 'event_id', v_event_id);
      END IF;
    END IF;
  END IF;

  -- ── PER-CARD DAILY LIMIT (LOCK-PATH 2 · 20271223386305) ────────────────────
  -- The couple's ASK is checked against the card's "Bookings per day"
  -- (vendors/actions.ts #2), but it is THIS yes that books — and it did not
  -- check the limit at all. Whatever grew the count between the ask and the
  -- yes (a Locked-QR claim, a booking made while the handshake was off, a limit
  -- the supplier lowered) let the yes go past it.
  -- Same rule as the ask and the bench search, and the SAME count — never a
  -- second one: a card with NO active time slot (a slotted card is judged by
  -- its slot, above), a daily_capacity above zero, a day-precise date, and
  -- service_card_bookings_on (booked statuses, not archived, day-precise
  -- events). A row that is already booked is not a new booking, so its yes is
  -- never refused here. The card row is locked first, so two yeses on one card
  -- cannot both read the last free place (NO KEY: bookings that merely
  -- reference the card are not blocked).
  IF v_date IS NOT NULL AND v_prec = 'day'
     AND v_status NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete') THEN
    SELECT ev.service_id INTO v_service
      FROM public.event_vendors ev
     WHERE ev.vendor_id = p_event_vendor_id;

    SELECT vs.availability_style INTO v_own_style FROM public.vendor_services vs WHERE vs.vendor_service_id = v_service;

    -- 🪑 A by-the-piece card is judged by its pieces WHETHER OR NOT it has time slots (review 2026-11-20): a slot
    -- counts bookings in the window, never pieces, so a slotted piece card checked only by its slot let a yes take
    -- more pieces than the card has. A card that is not by the piece and HAS an active slot is judged by the slot
    -- alone (above), exactly as before.
    IF v_service IS NOT NULL AND (v_own_style = 'piece' OR NOT EXISTS (
      SELECT 1 FROM public.vendor_service_time_slots t
       WHERE t.vendor_service_id = v_service
         AND t.is_active
    )) THEN
      PERFORM 1
        FROM public.vendor_services vs
       WHERE vs.vendor_service_id = v_service
       FOR NO KEY UPDATE;
      -- 🔒 STEP 4: the count spans every card that shares this one's stock (same shop, service, branch — or its halls),
      -- so locking this card's row alone let two yeses on two sharing cards both read the last free place. One lock
      -- per SHOP serializes every yes of the shop (and set_booked_quantity takes the same one, in the same order:
      -- booking row → card row → shop).
      PERFORM public.lock_shop_day_counts(v_service);
      -- 🪑 A by-the-piece card counts the booking's OWN pieces too: out + mine > have refuses. Every other card: mine = 1,
      -- so `out + 1 > cap` is exactly the old `out >= cap`. A piece booking with no number is refused — never "one".
      SELECT ev.booked_quantity INTO v_own_qty FROM public.event_vendors ev WHERE ev.vendor_id = p_event_vendor_id;
      IF v_own_style = 'piece' AND v_own_qty IS NULL THEN
        RETURN jsonb_build_object('status', 'pieces_needed', 'event_id', v_event_id);
      END IF;
      v_own_qty := CASE WHEN v_own_style = 'piece' THEN v_own_qty ELSE 1 END;
      -- 2026-11-06: the card's own number INSIDE its plan's bookings per date per card (Solo 1 · Pro 3 · Ultra 5 +
      -- bought). The only changed line of this function — `service_card_daily_limit` (§5 above).
      v_daily_cap := public.service_card_daily_limit(v_service);

      IF v_daily_cap IS NOT NULL AND v_daily_cap > 0
         AND public.service_card_bookings_on(v_service, v_date, p_event_vendor_id) + v_own_qty > v_daily_cap THEN
        RETURN jsonb_build_object(
          'status', 'daily_limit_reached', 'daily_limit', v_daily_cap, 'event_id', v_event_id);
      END IF;
    END IF;
  END IF;

  -- ── THE FLIP ──────────────────────────────────────────────────────────────
  -- One statement. state='agreed' AND status='contracted' land together or not
  -- at all. The status half is MONOTONE (see the header): a row that is already
  -- further up the ladder keeps its status, so agreeing can never demote a paid
  -- booking or release the vendor's held date.
  BEGIN
    UPDATE public.event_vendors
       SET lock_request_state       = 'agreed',
           lock_agreed_at           = NOW(),
           lock_answered_by_user_id = auth.uid(),
           lock_declined_at         = NULL,
           lock_decline_reason      = NULL,
           -- ── THE STAMPS THIS FUNCTION HAS ALWAYS BEEN SAID TO WRITE ────────
           -- Added 2026-08-17. `vendors/actions.ts` has asserted since slice A
           -- that "the agree RPC stamps both alongside 'contracted', exactly as
           -- acquire_service_time_slot already does". Half of that was true:
           -- acquire_service_time_slot DOES stamp both (read out of prod, not
           -- retyped); this function stamped NEITHER.
           --
           -- 🔑 A SENTENCE IS NOT A MECHANISM. The comment was written on the
           -- couple's side, describing what a different object would do, and
           -- nothing ever checked. Read the function body, not the prose about
           -- it.
           --
           -- WHY IT MATTERS THE INSTANT THE FLAG GOES ON: this becomes the main
           -- booking path, and ~10 features key off linked_vendor_profile_id —
           -- the supplier doorway on /{slug}, editorial first-pick credit, Real
           -- Stories credit, Papic attribution, stage-note recipients, showcase
           -- credits, the verified median, fraud detection, the plausibility
           -- scanner, venue-room-size. Every handshake booking would have been
           -- a 'contracted' row with a NULL link, i.e. invisible to all of them.
           --
           -- SHAPE COPIED FROM acquire_service_time_slot, which is the only
           -- other RPC that books: rank 1, link taken from the row's OWN
           -- marketplace_vendor_id.
           --
           -- COALESCE is DEFENCE IN DEPTH, NOT A LIVE SAFEGUARD — and I only know
           -- that because writing the test disproved my own reasoning. I added it
           -- believing the `OR is_admin()` arm of the ownership gate could reach a
           -- row whose marketplace_vendor_id is NULL, where a bare assignment
           -- would blank an existing link. It cannot:
           --   event_vendors_lock_request_marketplace_chk
           --     CHECK (lock_request_state IS DISTINCT FROM 'pending'
           --            OR marketplace_vendor_id IS NOT NULL)
           -- and this UPDATE only ever matches lock_request_state='pending'. So
           -- the row it guards against cannot exist today. Kept because it costs
           -- nothing and the constraint is one migration away from being relaxed;
           -- the constraint itself is now pinned by a test, so whoever relaxes it
           -- is told.
           -- 🔑 VERIFY YOUR OWN CONCLUSIONS TOO. This comment was going to assert
           -- a live hazard that the schema already forbids.
           selection_match_rank     = 1,
           linked_vendor_profile_id =
             COALESCE(marketplace_vendor_id, linked_vendor_profile_id),
           status = CASE
                      WHEN status IN ('contracted', 'deposit_paid',
                                      'delivered', 'complete')
                        THEN status
                      ELSE 'contracted'::public.vendor_status
                    END,
           updated_at               = NOW()
     WHERE vendor_id = p_event_vendor_id
       AND lock_request_state = 'pending';
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION
    -- ⚠ THE VERIFIED-SHOP TRIGGER RAISES check_violation ON THIS TABLE AND THE
    -- FLIP MAKES IT NEWLY REACHABLE — it used to fire on the couple's write,
    -- where finalizeVendor handled it. (A second one, the free-tier booking cap,
    -- was dropped 2026-10-28 — owner: "Remove the limit." — and its
    -- "fully booked" answer went with it.) The shipped RPC had NO exception block at
    -- all, so a vendor pressing Agree would have met a raw Postgres string.
    -- Discriminate on the message; a blanket handler would tell a fully verified
    -- vendor to finish their verification, which is how a real defect gets
    -- triaged as a user error and never investigated.
    WHEN check_violation THEN
      GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
      IF v_msg LIKE 'vendor_not_verified%' THEN
        RETURN jsonb_build_object('status', 'not_verified', 'event_id', v_event_id);
      END IF;
      RAISE;  -- anything else is a real defect and must fail loudly.
    WHEN unique_violation THEN
      -- Raced a rival into the confirmed hard-single index between the
      -- pre-check above and this statement. Defence in depth, not the design.
      RETURN jsonb_build_object('status', 'group_taken', 'event_id', v_event_id);
  END;

  IF v_rows = 0 THEN
    SELECT lock_request_state, lock_agreed_at INTO v_state, v_agreed_at
      FROM public.event_vendors WHERE vendor_id = p_event_vendor_id;
    RETURN jsonb_build_object(
      'status', 'already', 'current', v_state,
      'agreed_at', v_agreed_at, 'event_id', v_event_id);
  END IF;

  -- ── A PACKAGE IS ONE ANSWER, N ROWS (PR-H slice B) ──────────────────────
  -- The package lock path cascades one ANCHOR row plus a COVERED row per kept
  -- line, all pointing at one event_vendor_packages booking. Only the anchor
  -- carries the request — the pending index's own predicate says so
  -- (package_role IS DISTINCT FROM 'covered'), and a covered line is not a
  -- separate question anybody could answer.
  --
  -- 🔑 SO AGREEING TO THE ANCHOR MUST BOOK THE WHOLE PACKAGE. Without this the
  -- supplier's yes would confirm ONE line and leave every other line of the
  -- package they just agreed to sitting at 'considering' — a half-booked
  -- package, which is not a state the product has copy for, a price for, or a
  -- way out of.
  --
  -- Same MONOTONE shape as the anchor's own flip: a covered row already further
  -- up the ladder keeps its status, so this can never demote a paid line. The
  -- booking row moves 'considering' → 'locked' and takes its locked_at receipt
  -- at the moment the receipt becomes true, not seven days earlier.
  --
  -- Only while the package itself is booked or being asked for: a row of a released package is answered for by itself.
  IF v_pkg_id IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.event_vendor_packages b
        WHERE b.booking_id = v_pkg_id AND b.status IN ('considering', 'locked')) THEN
    UPDATE public.event_vendors
       SET status = CASE
                      WHEN status IN ('contracted', 'deposit_paid',
                                      'delivered', 'complete')
                        THEN status
                      ELSE 'contracted'::public.vendor_status
                    END,
           updated_at = NOW()
     WHERE event_vendor_package_id = v_pkg_id
       AND package_role = 'covered'
       AND archived_at IS NULL;
    GET DIAGNOSTICS v_covered = ROW_COUNT;

    UPDATE public.event_vendor_packages
       SET status    = 'locked',
           locked_at = COALESCE(locked_at, NOW())
     WHERE booking_id = v_pkg_id
       AND status = 'considering';
  END IF;

  RETURN jsonb_build_object(
    'status', 'ok', 'agreed_at', NOW(), 'event_id', v_event_id,
    'package_lines_booked', COALESCE(v_covered, 0));
END;
$function$;

-- ── once: packages that were let go before this ─────────────────────────────

CREATE TABLE IF NOT EXISTS public.package_main_lines_let_go (
  booking_id      UUID PRIMARY KEY REFERENCES public.event_vendor_packages(booking_id) ON DELETE CASCADE,
  event_vendor_id UUID NOT NULL,
  package_item_id UUID,
  total_cost_php  NUMERIC,
  agreed_changes  JSONB NOT NULL DEFAULT '[]'::jsonb,
  kept_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.package_main_lines_let_go ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.package_main_lines_let_go FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.package_main_lines_let_go TO service_role;
COMMENT ON TABLE public.package_main_lines_let_go IS
  'What the main line of a package that was let go said before it became a supplier on their own. Written once, by the migration that made it. Server only.';

DO $once$
DECLARE
  v_rows UUID[];
BEGIN
  SELECT array_agg(held.vendor_id) INTO v_rows
    FROM (SELECT ev.vendor_id
            FROM public.event_vendors ev
            JOIN public.event_vendor_packages b ON b.booking_id = ev.event_vendor_package_id AND b.event_id = ev.event_id
           WHERE b.status = 'released' AND ev.package_role = 'anchor' AND ev.status = 'considering'
             AND COALESCE(ev.lock_request_state, 'none') NOT IN ('pending', 'agreed')
             AND ev.deposit_recorded_at IS NULL AND ev.deposit_acknowledged_at IS NULL AND COALESCE(ev.deposit_paid_php, 0) = 0
             AND NOT EXISTS (SELECT 1 FROM public.event_vendor_payments p WHERE p.vendor_id = ev.vendor_id)
             FOR UPDATE OF ev, b) held;

  INSERT INTO public.package_main_lines_let_go (booking_id, event_vendor_id, package_item_id, total_cost_php, agreed_changes)
  SELECT ev.event_vendor_package_id, ev.vendor_id, ev.package_item_id, ev.total_cost_php,
         (SELECT COALESCE(jsonb_agg(to_jsonb(li)), '[]'::jsonb) FROM public.event_vendor_line_items li
           WHERE li.vendor_id = ev.vendor_id AND li.is_change_delta)
    FROM public.event_vendors ev
   WHERE ev.vendor_id = ANY (v_rows)
  ON CONFLICT (booking_id) DO NOTHING;
  DELETE FROM public.event_vendor_line_items WHERE vendor_id = ANY (v_rows) AND is_change_delta;
  PERFORM set_config('setnayan.package_credit_rpc', 'on', true);
  UPDATE public.event_vendors
     SET package_role = NULL, event_vendor_package_id = NULL, package_item_id = NULL, total_cost_php = NULL
   WHERE vendor_id = ANY (v_rows);
  PERFORM set_config('setnayan.package_credit_rpc', 'off', true);
  RAISE NOTICE 'main lines of packages let go before: %', COALESCE(cardinality(v_rows), 0);
END $once$;
