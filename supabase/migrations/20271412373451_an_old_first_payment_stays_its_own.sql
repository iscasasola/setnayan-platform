-- An old first payment stays its own.
--
-- A supplier can be booked, not receive the first payment ("Not received"), be let go, and be booked again later. The old
-- payment then stays in the list of payments as any other payment that was not received, with its reason and any ruling
-- on it, and the new booking has a first payment and an answer of its own.
--
--   1. `set_aside_first_payment_not_received`: the one step. It touches a first payment only when the supplier answered
--      "Not received" and never confirmed it. One that waits for its answer, or that was confirmed, stays as it is.
--   2. One trigger runs it, on three changes of a supplier's row and no other write: a booking goes back to the
--      shortlist; the supplier is asked; the supplier is booked without having been asked. The last two are for a row let
--      go before this. If the step fails, the change that called it fails too.
--   3. `book_package` and `release_package` had this step written out in them. It is taken out of both: the rows they
--      change meet 2. Nothing else in them moved.
--
-- The history of refusals gets a word of its own for it, `set_aside`: the one ending that also ends the booking's round.
-- Within one booking nothing changes: "Not received", then "Record payment" again, is `resend_vendor_deposit` as before.
-- Nothing is said in the chat: which payment is the first one is bookkeeping (`tg_vendor_payments_chat_record`).
-- No row is rewritten here.

ALTER TABLE public.event_vendor_deposit_refusals DROP CONSTRAINT IF EXISTS event_vendor_deposit_refusals_closed_by_check;
ALTER TABLE public.event_vendor_deposit_refusals ADD CONSTRAINT event_vendor_deposit_refusals_closed_by_check
  CHECK (closed_by IN ('couple_resent', 'supplier_confirmed', 'setnayan_ruled_it_stands',
                       'booking_deleted', 'cleared_by_service', 'later_payment_counts', 'set_aside'));

CREATE OR REPLACE FUNCTION public.set_aside_first_payment_not_received(p_event_vendor_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  -- How this refusal ended, in a word of its own; `archive_deposit_refusal` then finds it written.
  INSERT INTO public.event_vendor_deposit_refusals
    (event_vendor_id, event_id, vendor_name, refused_at, reason, refused_by_user_id,
     dispute_settled_at, dispute_outcome, dispute_note, dispute_settled_by_user_id, closed_by, closed_by_user_id)
  SELECT ev.vendor_id, ev.event_id, ev.vendor_name, ev.deposit_declined_at, ev.deposit_decline_reason, ev.deposit_declined_by_user_id,
         ev.deposit_dispute_settled_at, ev.deposit_dispute_outcome, ev.deposit_dispute_note, ev.deposit_dispute_settled_by_user_id,
         'set_aside', auth.uid()
    FROM public.event_vendors ev
   WHERE ev.vendor_id = p_event_vendor_id AND ev.deposit_declined_at IS NOT NULL AND ev.deposit_acknowledged_at IS NULL
  ON CONFLICT (event_vendor_id, refused_at) DO NOTHING;
  UPDATE public.event_vendor_payments p
     SET is_deposit_record = FALSE, payment_refused_at = ev.deposit_declined_at,
         payment_refusal_reason = left(ev.deposit_decline_reason, 240), payment_refused_by_user_id = ev.deposit_declined_by_user_id,
         payment_dispute_settled_at = ev.deposit_dispute_settled_at, payment_dispute_outcome = ev.deposit_dispute_outcome,
         payment_dispute_note = left(ev.deposit_dispute_note, 500), payment_dispute_settled_by_user_id = ev.deposit_dispute_settled_by_user_id,
         proof_r2_key = COALESCE(p.proof_r2_key, ev.deposit_proof_url)
    FROM public.event_vendors ev
   WHERE ev.vendor_id = p_event_vendor_id AND p.vendor_id = ev.vendor_id
     AND p.is_deposit_record AND p.vendor_confirmed_at IS NULL
     AND ev.deposit_declined_at IS NOT NULL AND ev.deposit_acknowledged_at IS NULL;
  UPDATE public.event_vendors
     SET deposit_recorded_at = NULL, deposit_paid_php = NULL, deposit_proof_url = NULL, deposit_method_id = NULL, deposit_method_label = NULL,
         deposit_declined_at = NULL, deposit_decline_reason = NULL, deposit_declined_by_user_id = NULL,
         deposit_dispute_settled_at = NULL, deposit_dispute_outcome = NULL, deposit_dispute_note = NULL, deposit_dispute_settled_by_user_id = NULL
   WHERE vendor_id = p_event_vendor_id AND deposit_declined_at IS NOT NULL AND deposit_acknowledged_at IS NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.set_aside_first_payment_not_received(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.tg_an_old_first_payment_stays_its_own()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  PERFORM public.set_aside_first_payment_not_received(NEW.vendor_id);
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.tg_an_old_first_payment_stays_its_own() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS event_vendors_an_old_first_payment_stays_its_own ON public.event_vendors;
CREATE TRIGGER event_vendors_an_old_first_payment_stays_its_own
  AFTER UPDATE OF status, lock_request_state ON public.event_vendors
  FOR EACH ROW
  WHEN (
    -- let go: booked before, on the shortlist now
    (OLD.status IN ('contracted', 'deposit_paid', 'delivered', 'complete') AND NEW.status IN ('considering', 'shortlisted'))
    -- asked
    OR (NEW.lock_request_state = 'pending' AND OLD.lock_request_state IS DISTINCT FROM 'pending')
    -- booked without an ask that was waiting
    OR (OLD.status NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete')
        AND NEW.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
        AND OLD.lock_request_state IS DISTINCT FROM 'pending')
  )
  EXECUTE FUNCTION public.tg_an_old_first_payment_stays_its_own();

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
  -- The rows meet the trigger above. A gift that was offered for this booking and never confirmed goes with it.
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

CREATE OR REPLACE FUNCTION public.book_package(
  p_actor    UUID,
  p_event_id UUID,
  p_package_id UUID,
  p_booking  JSONB,   -- customizations_json, remaining_consumable_centavos, total_locked_centavos
  p_supplier JSONB,   -- vendor_name, contact_email, contact_phone
  p_lines    JSONB,   -- [{ role: 'anchor' | 'covered', category, item_id, notes }], one anchor
  p_ask      BOOLEAN  -- TRUE: the supplier is asked. FALSE: booked outright.
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_booked CONSTANT public.vendor_status[] := ARRAY['contracted', 'deposit_paid', 'delivered', 'complete']::public.vendor_status[];
  v_shop    UUID;
  v_booking UUID;
  v_main    UUID;
  v_row     public.event_vendors%ROWTYPE;
  v_with    public.event_vendor_packages%ROWTYPE;   -- the package the standing row is in, if any
  v_before  JSONB;
  v_retired INTEGER;
  v_settled BOOLEAN;   -- a payment the supplier confirmed, or a finished booking
  v_logged  BOOLEAN;
  v_total   NUMERIC := NULLIF((p_booking ->> 'total_locked_centavos')::BIGINT, 0) / 100.0;
  v_status  public.vendor_status := CASE WHEN p_ask THEN 'considering' ELSE 'contracted' END;
  v_line    JSONB;
  v_rule    TEXT;
BEGIN
  IF p_actor IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.event_members m
        WHERE m.event_id = p_event_id AND m.user_id = p_actor AND m.member_type = 'couple') THEN
    RAISE EXCEPTION 'book_package: NOT_THE_COUPLE' USING ERRCODE = '42501';
  END IF;
  IF p_ask IS NULL OR jsonb_typeof(p_booking) IS DISTINCT FROM 'object' OR jsonb_typeof(p_lines) IS DISTINCT FROM 'array'
     OR (SELECT count(*) FROM jsonb_array_elements(p_lines) l WHERE l ->> 'role' = 'anchor') <> 1 THEN
    RAISE EXCEPTION 'book_package: BAD_INPUT' USING ERRCODE = '22023';
  END IF;
  SELECT vendor_profile_id INTO v_shop FROM public.vendor_packages WHERE package_id = p_package_id AND is_active;
  IF v_shop IS NULL THEN
    RETURN jsonb_build_object('status', 'package_inactive');
  END IF;

  -- Two presses at once: the second one waits here, and then finds what the first one did.
  PERFORM pg_advisory_xact_lock(hashtextextended('book_package:' || p_event_id || ':' || v_shop, 0));

  -- An ask whose time is over is closed first, as everywhere else an ask is answered.
  UPDATE public.event_vendors
     SET lock_request_state = 'expired', updated_at = now()
   WHERE event_id = p_event_id AND marketplace_vendor_id = v_shop AND archived_at IS NULL
     AND lock_request_state = 'pending' AND lock_request_expires_at <= now();

  -- THE SUPPLIER AS THEY STAND ON THE LIST: at most one row, by the unique index.
  SELECT * INTO v_row FROM public.event_vendors
   WHERE event_id = p_event_id AND marketplace_vendor_id = v_shop
     AND archived_at IS NULL AND package_role IS DISTINCT FROM 'covered'
     FOR UPDATE;
  IF v_row.event_vendor_package_id IS NOT NULL THEN
    SELECT * INTO v_with FROM public.event_vendor_packages WHERE booking_id = v_row.event_vendor_package_id;
  END IF;

  -- What holds it: the rule of `release_package`, over the supplier's row or every row of the package it is in. A payment
  -- that was "Not received" holds nothing.
  SELECT COALESCE(bool_or(ev.deposit_acknowledged_at IS NOT NULL OR ev.status IN ('delivered', 'complete')
                          OR EXISTS (SELECT 1 FROM public.event_vendor_payments p
                                      WHERE p.vendor_id = ev.vendor_id AND p.vendor_confirmed_at IS NOT NULL AND p.payment_refused_at IS NULL)), FALSE)
    INTO v_settled
    FROM public.event_vendors ev
   WHERE ev.vendor_id = v_row.vendor_id OR ev.event_vendor_package_id = v_with.booking_id;
  v_logged := EXISTS (SELECT 1 FROM public.event_vendor_payments p
                       WHERE p.vendor_id = v_row.vendor_id AND p.payment_refused_at IS NULL
                         AND NOT (p.is_deposit_record AND v_row.deposit_declined_at IS NOT NULL));

  SELECT b.booking_id INTO v_booking FROM public.event_vendor_packages b
   WHERE b.event_id = p_event_id AND b.package_id = p_package_id AND b.status = 'locked' LIMIT 1;
  IF v_booking IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'already_locked', 'booking_id', v_booking);
  ELSIF v_row.lock_request_state = 'pending' THEN
    IF v_with.booking_id IS NULL OR v_with.status <> 'considering' THEN
      RETURN jsonb_build_object('status', 'supplier_asked');
    END IF;
    RETURN jsonb_build_object('status', CASE WHEN v_with.package_id = p_package_id THEN 'already_asked' ELSE 'other_package_asked' END, 'booking_id', v_with.booking_id);
  ELSIF v_with.status = 'locked' THEN
    RETURN jsonb_build_object('status', CASE WHEN v_settled THEN 'other_package_settled' ELSE 'other_package_booked' END, 'booking_id', v_with.booking_id);
  ELSIF v_row.status = ANY (v_booked) THEN
    RETURN jsonb_build_object('status', CASE WHEN v_settled THEN 'supplier_settled' ELSE 'supplier_booked' END);
  ELSIF v_settled THEN
    RETURN jsonb_build_object('status', 'payment_confirmed');
  ELSIF v_row.deposit_declined_at IS NULL AND (COALESCE(v_row.deposit_paid_php, 0) > 0 OR v_row.deposit_recorded_at IS NOT NULL) THEN
    RETURN jsonb_build_object('status', 'payment_waits');
  ELSIF v_logged THEN
    RETURN jsonb_build_object('status', 'payment_logged');
  END IF;

  -- From here on everything is written, or nothing.
  -- The package's total is the agreed one. A quote of this shop is no longer there to accept or to book from.
  UPDATE public.vendor_proposals
     SET status = 'superseded', updated_at = now()
   WHERE event_id = p_event_id AND vendor_profile_id = v_shop AND status = 'accepted';
  GET DIAGNOSTICS v_retired = ROW_COUNT;
  UPDATE public.vendor_proposals
     SET status = 'superseded', updated_at = now()
   WHERE event_id = p_event_id AND vendor_profile_id = v_shop AND status IN ('sent', 'viewed');

  IF v_row.vendor_id IS NOT NULL THEN
    v_before := jsonb_build_object(
      'category', v_row.category, 'category_key', v_row.category_key,
      'service_id', v_row.service_id, 'service_time_slot_id', v_row.service_time_slot_id,
      -- The answer of an earlier round, kept for the record only.
      'earlier_answer', jsonb_strip_nulls(jsonb_build_object('state', v_row.lock_request_state, 'agreed_at', v_row.lock_agreed_at,
        'declined_at', v_row.lock_declined_at, 'decline_reason', v_row.lock_decline_reason, 'cancelled_at', v_row.lock_request_cancelled_at)),
      -- Changes agreed for an earlier booking of this supplier. They belong to that booking, not to the package's total.
      'agreed_changes', (SELECT COALESCE(jsonb_agg(to_jsonb(li) ORDER BY li.created_at), '[]'::jsonb)
                           FROM public.event_vendor_line_items li WHERE li.vendor_id = v_row.vendor_id AND li.is_change_delta));
    -- Its own price, unless that price came from a quote that is over, or from a package.
    IF v_retired = 0 AND v_row.package_role IS NULL THEN
      v_before := v_before || jsonb_build_object(
        'status', v_row.status, 'total_cost_php', v_row.total_cost_php, 'pricing_basis', v_row.pricing_basis, 'agreed_hours', v_row.agreed_hours,
        'pax_quote_base', v_row.pax_quote_base, 'pax_surcharge_php', v_row.pax_surcharge_php, 'cost_basis_pax', v_row.cost_basis_pax);
    END IF;
  END IF;

  INSERT INTO public.event_vendor_packages
    (event_id, package_id, status, customizations_json, remaining_consumable_centavos, total_locked_centavos, locked_at, main_line_before)
  VALUES
    (p_event_id, p_package_id, CASE WHEN p_ask THEN 'considering' ELSE 'locked' END, COALESCE(p_booking -> 'customizations_json', '{}'::jsonb),
     COALESCE((p_booking ->> 'remaining_consumable_centavos')::BIGINT, 0), COALESCE((p_booking ->> 'total_locked_centavos')::BIGINT, 0),
     CASE WHEN p_ask THEN NULL ELSE now() END, v_before)
  RETURNING booking_id INTO v_booking;

  SELECT l INTO v_line FROM jsonb_array_elements(p_lines) l WHERE l ->> 'role' = 'anchor';
  IF v_row.vendor_id IS NULL THEN
    INSERT INTO public.event_vendors
      (event_id, vendor_name, contact_email, contact_phone, category, status, marketplace_vendor_id, event_vendor_package_id, package_role,
       package_item_id, total_cost_php, notes, lock_request_state, lock_requested_at, lock_requested_by_user_id)
    VALUES
      (p_event_id, p_supplier ->> 'vendor_name', p_supplier ->> 'contact_email', p_supplier ->> 'contact_phone',
       (v_line ->> 'category')::public.vendor_category, v_status, v_shop, v_booking, 'anchor',
       (v_line ->> 'item_id')::UUID, v_total, v_line ->> 'notes',
       CASE WHEN p_ask THEN 'pending' END, CASE WHEN p_ask THEN now() END, CASE WHEN p_ask THEN p_actor END)
    RETURNING vendor_id INTO v_main;
  ELSE
    v_main := v_row.vendor_id;
    DELETE FROM public.event_vendor_line_items WHERE vendor_id = v_main AND is_change_delta;
    -- A change or a payment that was asked for in an earlier round is not asked of this package.
    UPDATE public.vendor_change_orders SET status = 'withdrawn', updated_at = now() WHERE event_vendor_id = v_main AND status = 'proposed';
    UPDATE public.vendor_payment_asks SET status = 'withdrawn', withdrawn_at = now(), updated_at = now() WHERE event_vendor_id = v_main AND status = 'open';
    PERFORM set_config('setnayan.package_credit_rpc', 'on', true);
    UPDATE public.event_vendors
       SET event_vendor_package_id = v_booking, package_role = 'anchor', package_item_id = (v_line ->> 'item_id')::UUID,
           total_cost_php = v_total, status = v_status,
           category = (v_line ->> 'category')::public.vendor_category,
           category_key = CASE WHEN category = (v_line ->> 'category')::public.vendor_category THEN category_key END,
           -- The package is asked for, not one card at one time, and its total follows no head count of an older quote.
           service_id = NULL, service_time_slot_id = NULL,
           pricing_basis = NULL, agreed_hours = NULL, pax_quote_base = NULL, pax_surcharge_php = NULL, cost_basis_pax = NULL,
           contact_email = COALESCE(contact_email, p_supplier ->> 'contact_email'),
           contact_phone = COALESCE(contact_phone, p_supplier ->> 'contact_phone'),
           notes = COALESCE(notes, v_line ->> 'notes'),
           -- The answers of an earlier round, and a gift that was offered and never confirmed. Its first payment is set aside
           -- by the trigger above.
           lock_agreed_at = NULL, lock_declined_at = NULL, lock_decline_reason = NULL, lock_answered_by_user_id = NULL, lock_request_cancelled_at = NULL,
           setnayan_gift_locked_at = CASE WHEN setnayan_gift_confirmed_at IS NOT NULL THEN setnayan_gift_locked_at END,
           setnayan_gift_offered_at_lock = CASE WHEN setnayan_gift_confirmed_at IS NOT NULL THEN setnayan_gift_offered_at_lock END,
           setnayan_gift_credits_at_lock = CASE WHEN setnayan_gift_confirmed_at IS NOT NULL THEN setnayan_gift_credits_at_lock END,
           setnayan_gift_centavos_at_lock = CASE WHEN setnayan_gift_confirmed_at IS NOT NULL THEN setnayan_gift_centavos_at_lock END,
           setnayan_gift_fee_basis_centavos = CASE WHEN setnayan_gift_confirmed_at IS NOT NULL THEN setnayan_gift_fee_basis_centavos END,
           lock_request_state = CASE WHEN p_ask THEN 'pending' END,
           lock_requested_at = CASE WHEN p_ask THEN now() END,
           lock_requested_by_user_id = CASE WHEN p_ask THEN p_actor END,
           updated_at = now()
     WHERE vendor_id = v_main;
    PERFORM set_config('setnayan.package_credit_rpc', 'off', true);
  END IF;

  -- The other lines. One left over from an earlier round of this package is used again, so none stands there twice.
  FOR v_line IN SELECT l FROM jsonb_array_elements(p_lines) l WHERE l ->> 'role' = 'covered' LOOP
    UPDATE public.event_vendors ev
       SET event_vendor_package_id = v_booking, status = v_status, archived_at = NULL, archived_by_lock_of = NULL, updated_at = now()
     WHERE ev.vendor_id = (
       SELECT old.vendor_id FROM public.event_vendors old
         JOIN public.event_vendor_packages b ON b.booking_id = old.event_vendor_package_id AND b.status <> 'locked'
        WHERE old.event_id = p_event_id AND old.marketplace_vendor_id = v_shop AND old.package_role = 'covered'
          AND old.package_item_id = (v_line ->> 'item_id')::UUID AND old.status = 'considering' AND old.event_vendor_package_id <> v_booking
          AND NOT EXISTS (SELECT 1 FROM public.event_vendor_payments p WHERE p.vendor_id = old.vendor_id)
        ORDER BY old.created_at DESC LIMIT 1);
    IF NOT FOUND THEN
      INSERT INTO public.event_vendors
        (event_id, vendor_name, contact_email, contact_phone, category, status, marketplace_vendor_id, event_vendor_package_id, package_role, package_item_id, notes)
      VALUES
        (p_event_id, p_supplier ->> 'vendor_name', p_supplier ->> 'contact_email', p_supplier ->> 'contact_phone',
         (v_line ->> 'category')::public.vendor_category, v_status, v_shop, v_booking, 'covered', (v_line ->> 'item_id')::UUID, v_line ->> 'notes');
    END IF;
  END LOOP;

  UPDATE public.event_vendor_packages SET primary_event_vendor_id = v_main WHERE booking_id = v_booking;
  RETURN jsonb_build_object('status', CASE WHEN p_ask THEN 'asked' ELSE 'booked' END, 'booking_id', v_booking, 'main_line', v_main);
EXCEPTION
  WHEN unique_violation THEN   -- everything above is taken back
    GET STACKED DIAGNOSTICS v_rule = CONSTRAINT_NAME;
    IF v_rule IN ('event_vendors_hard_single_lock_uniq', 'event_vendors_one_pending_lock_request_per_group_uniq') THEN
      RETURN jsonb_build_object('status', 'category_taken');
    END IF;
    RAISE;
END;
$function$;
