-- A BOOKING FEE THAT WAS REFUNDED WHILE THE BOOKING GOES ON (owner 2 Jan 2027, "Yes to all 10").
--
-- The admin answers while refunding: "Forgive it" or "Bill it again". Kept with who and when; changed until a new bill is paid.
--   · Forgive it      nothing is owed for this booking. A credit that had paid part of the fee waits for the next fee again,
--                     as it does when a fee dispute is won (`booking_fee_charge_keeps_its_carry`).
--   · Bill it again   a new bill for what was given back in cash, due 7 days from now. The credit stays used.
-- Until somebody answers the fee WAITS: nothing is owed, nothing is due, nobody is held. A cancelled booking asks nothing:
-- its refund stays as it was. A part refund never comes here: the fee stays paid, and if that booking ends later the credit
-- is what was kept.
--
-- The columns are for the service role only (the table's column grants name what a shop reads; these are not among them).

ALTER TABLE public.booking_fee_charges
  ADD COLUMN IF NOT EXISTS given_back_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS given_back_choice TEXT,
  ADD COLUMN IF NOT EXISTS given_back_choice_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS given_back_choice_by UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS given_back_credit_centavos BIGINT NOT NULL DEFAULT 0;
ALTER TABLE public.booking_fee_charges DROP CONSTRAINT IF EXISTS booking_fee_charges_given_back_ck;
ALTER TABLE public.booking_fee_charges ADD CONSTRAINT booking_fee_charges_given_back_ck CHECK (
  (given_back_choice IS NULL OR (given_back_choice IN ('forgiven', 'billed_again') AND given_back_at IS NOT NULL AND given_back_choice_at IS NOT NULL))
  AND given_back_credit_centavos >= 0);
COMMENT ON COLUMN public.booking_fee_charges.given_back_at IS 'The whole fee was refunded while the booking went on. With given_back_choice NULL it waits for an admin.';
COMMENT ON COLUMN public.booking_fee_charges.given_back_credit_centavos IS 'What "Forgive it" let go of the credit spent on this fee, so that "Bill it again" afterwards can take it back.';

-- Is the booking of this fee still a booking?
CREATE OR REPLACE FUNCTION public.booking_fee_booking_goes_on(p_charge_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.booking_fee_charges c JOIN public.event_vendors ev ON ev.vendor_id = c.event_vendor_id
     WHERE c.charge_id = p_charge_id AND c.booking_ended_at IS NULL AND c.carried_over_at IS NULL
       AND (c.off_check_answer IS NOT DISTINCT FROM 'not_off'   -- Setnayan said the booking is not off
            OR (ev.archived_at IS NULL AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete'))));
$function$;


-- What was given back of a fee that stays paid (a part refund), so that a credit is never more than was kept.
CREATE OR REPLACE FUNCTION public.booking_fee_part_given_back(p_charge_id uuid)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- Zero, never NULL, for a fee that is not paid yet: a payment of a booking that ended goes from there to "carried over" at once.
  SELECT COALESCE((SELECT LEAST(c.amount_charged_centavos, COALESCE((
           SELECT SUM(r.refund_amount_centavos) FROM public.orders o JOIN public.order_refunds r ON r.order_id = o.order_id
            WHERE o.service_key = 'vendor_booking_fee__' || c.charge_id::text AND o.status = 'refunded'), 0))::bigint
    FROM public.booking_fee_charges c WHERE c.charge_id = p_charge_id AND c.status IN ('paid', 'carried_over')), 0);
$function$;

-- The newest text of each, with what ⟵ GIVEN BACK marks.
CREATE OR REPLACE FUNCTION public.booking_fee_charge_keeps_its_carry()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- The booking row is gone; the charge is kept, and says so.
  IF OLD.event_vendor_id IS NOT NULL AND NEW.event_vendor_id IS NULL AND NEW.booking_ended_at IS NULL THEN
    NEW.booking_ended_at := NOW();
  END IF;

  IF NEW.status = 'carried_over' AND OLD.status <> 'carried_over' THEN
    NEW.booking_ended_at := COALESCE(NEW.booking_ended_at, NOW());
    -- Everything paid on this fee moves on: the cash, and any earlier carry spent on it. Once only.
    IF NEW.carried_over_at IS NULL THEN
      NEW.carry_over_centavos := NEW.carry_over_centavos + NEW.amount_charged_centavos + NEW.carried_in_centavos
                                 - public.booking_fee_part_given_back(NEW.charge_id);   -- ⟵ GIVEN BACK: less a part refund
      NEW.carried_over_at := NOW();
    END IF;
  ELSIF (NEW.status LIKE 'waived\_%' OR NEW.status = 'cancelled_unbilled')
        -- ⟵ GIVEN BACK: while the fee waits for an admin's answer its carry stays on it; the answer moves it, or not.
        AND NOT (NEW.status LIKE 'waived\_%' AND NEW.given_back_at IS NOT NULL AND NEW.given_back_choice IS NULL)
        AND (OLD.status IN ('pending', 'paid')
             OR (OLD.status = 'waived_import' AND OLD.given_back_at IS NOT NULL AND OLD.given_back_choice IS NULL))
        AND OLD.carried_over_at IS NULL
        AND NEW.carried_in_centavos > 0 THEN
    -- The fee is not owed after all, so the carry it had taken waits for the next one again.
    NEW.carry_over_centavos := NEW.carry_over_centavos + NEW.carried_in_centavos;
    NEW.carried_in_centavos := 0;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.booking_fee_reverse_charge(p_charge_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_charge RECORD;
  v_back   BIGINT := 0;
  v_to     TEXT;
  v_waits  BOOLEAN;
BEGIN
  -- Only a PAID charge (or one whose paid money moved on) can be reversed; a second call answers reversed=false.
  SELECT * INTO v_charge FROM public.booking_fee_charges WHERE charge_id = p_charge_id FOR UPDATE;
  IF NOT FOUND OR v_charge.status NOT IN ('paid', 'carried_over') THEN
    RETURN jsonb_build_object('charge_id', p_charge_id,
      'status', COALESCE(v_charge.status, 'unknown'), 'reversed', false);
  END IF;

  -- ⟵ HOLD: a payment that came while the bill waited and was taken back again: the bill waits again.
  v_to := CASE WHEN v_charge.status = 'paid' AND (v_charge.booking_ended_at IS NULL
                    OR (v_charge.off_check_at IS NOT NULL AND v_charge.off_check_answer IS NULL AND v_charge.carried_over_at IS NULL))
               THEN 'pending' ELSE 'cancelled_unbilled' END;
  -- ⟵ GIVEN BACK: the whole fee was refunded and the booking goes on. Nothing is owed until an admin answers.
  -- While "is the booking off?" is open the bill waits for that answer first, as today.
  v_waits := v_to = 'pending' AND public.booking_fee_booking_goes_on(p_charge_id)
             AND (v_charge.off_check_at IS NULL OR v_charge.off_check_answer IS NOT NULL)
             AND EXISTS (SELECT 1 FROM public.orders o
                          WHERE o.service_key = 'vendor_booking_fee__' || p_charge_id::text AND o.status = 'refunded');
  IF v_waits THEN v_to := 'waived_import'; END IF;
  IF v_charge.carried_over_at IS NOT NULL THEN
    v_back := LEAST(v_charge.amount_charged_centavos,
                    v_charge.carry_over_centavos - v_charge.carry_used_centavos);
  END IF;

  UPDATE public.booking_fee_charges
     SET status       = v_to,
         paid_at      = NULL,
         gateway      = NULL,
         payment_ref  = NULL,
         failed_reason = p_reason,
         carry_over_centavos = carry_over_centavos - v_back,
         -- The carry spent on this fee moved on with it, so it is no longer part of this fee.
         carried_in_centavos = CASE WHEN carried_over_at IS NOT NULL THEN 0 ELSE carried_in_centavos END,
         carried_over_at = NULL,
         given_back_at = CASE WHEN v_waits THEN NOW() ELSE given_back_at END,
         given_back_choice    = CASE WHEN v_waits THEN NULL ELSE given_back_choice END,
         given_back_choice_at = CASE WHEN v_waits THEN NULL ELSE given_back_choice_at END,
         given_back_choice_by = CASE WHEN v_waits THEN NULL ELSE given_back_choice_by END,
         given_back_credit_centavos = CASE WHEN v_waits THEN 0 ELSE given_back_credit_centavos END,
         expires_at   = CASE WHEN v_waits THEN NULL ELSE expires_at END,
         updated_at   = NOW()
   WHERE charge_id = p_charge_id;

  -- Take the money back out of the roll-up; floored at zero, and the cap re-derived (see 20271238736716).
  UPDATE public.booking_fee_ledger
     SET fee_paid_total_centavos = GREATEST(fee_paid_total_centavos - v_charge.amount_charged_centavos, 0),
         cap_reached_at = CASE
           WHEN GREATEST(fee_paid_total_centavos - v_charge.amount_charged_centavos, 0) < 400000
             THEN NULL
           ELSE cap_reached_at END,
         updated_at = NOW()
   WHERE ledger_id = v_charge.ledger_id;

  RETURN jsonb_build_object('charge_id', p_charge_id, 'status', v_to, 'reversed', true,
                            'amount_centavos', v_charge.amount_charged_centavos,
                            -- Cash returned that a later fee had already used. Zero unless an admin refunds late.
                            'carry_already_used_centavos',
                            CASE WHEN v_charge.carried_over_at IS NULL THEN 0
                                 ELSE v_charge.amount_charged_centavos - v_back END);
END;
$function$;

CREATE OR REPLACE FUNCTION public.booking_fee_end_booking(p_event_vendor_id uuid, p_close_unpaid boolean, p_return_ticket boolean, p_before_day boolean, p_may_carry boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT * FROM public.booking_fee_charges
     WHERE event_vendor_id = p_event_vendor_id
       AND (status IN ('pending', 'paid')
            OR (status = 'waived_import' AND given_back_at IS NOT NULL AND given_back_choice IS NULL))   -- ⟵ GIVEN BACK
     ORDER BY created_at
       FOR UPDATE
  LOOP
    IF r.status = 'waived_import' THEN
      -- ⟵ GIVEN BACK: refunded and not answered yet. The booking is over, so there is nothing left to ask.
      UPDATE public.booking_fee_charges SET status = 'cancelled_unbilled', booking_ended_at = NOW(), updated_at = NOW()
       WHERE charge_id = r.charge_id;
    ELSIF r.status = 'pending' THEN
      CONTINUE WHEN NOT p_close_unpaid;
      -- The supplier already sent the money and we have not checked it yet. Closing the bill would reject a payment
      -- that really happened, so it stays until it is checked: approved, it carries over; refused, the bill closes.
      IF EXISTS (
        SELECT 1 FROM public.orders o JOIN public.payments p ON p.order_id = o.order_id
         WHERE o.service_key = 'vendor_booking_fee__' || r.charge_id::text
           AND o.status NOT IN ('cancelled', 'refunded')
           AND p.status <> 'rejected'
           AND (btrim(COALESCE(p.reference_number, '')) <> '' OR btrim(COALESCE(p.screenshot_url, '')) <> '')
      ) THEN
        UPDATE public.booking_fee_charges SET booking_ended_at = NOW(), updated_at = NOW()
         WHERE charge_id = r.charge_id;
      ELSE
        UPDATE public.booking_fee_charges
           SET status = 'cancelled_unbilled', expires_at = NOW(), updated_at = NOW()
         WHERE charge_id = r.charge_id;
        PERFORM public.booking_fee_upsert_vendor_order(r.charge_id);
      END IF;
    ELSIF r.badge_reward_id IS NOT NULL THEN
      CONTINUE WHEN NOT p_return_ticket;
      UPDATE public.booking_fee_charges
         SET status = 'cancelled_unbilled', badge_reward_id = NULL, updated_at = NOW()
       WHERE charge_id = r.charge_id;
      UPDATE public.shop_badge_rewards
         SET used_on_charge_id = NULL, used_at = NULL,
             returned_at = NOW(), returned_from_charge_id = r.charge_id
       WHERE reward_id = r.badge_reward_id;
    ELSIF r.amount_charged_centavos + r.carried_in_centavos > 0 THEN
      CONTINUE WHEN NOT p_before_day AND r.carried_over_at IS NULL;
      -- An admin may already have handed it on while the booking still read as booked; then only the status follows.
      UPDATE public.booking_fee_charges
         SET booking_ended_at = NOW(), updated_at = NOW(),
             status = CASE WHEN p_may_carry OR r.carried_over_at IS NOT NULL THEN 'carried_over' ELSE status END
       WHERE charge_id = r.charge_id;
    END IF;
  END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.booking_fee_confirm_booking_off(p_charge_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_charge RECORD;
  r        RECORD;
  v_shop   UUID;
  v_total  BIGINT := 0;
  v_booked BOOLEAN;
  v_from   UUID[] := '{}';
  v_bills  JSONB;
  v_closed BIGINT := 0;   -- ⟵ HOLD
BEGIN
  SELECT vendor_profile_id INTO v_shop FROM public.booking_fee_charges WHERE charge_id = p_charge_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'not_found'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_shop::text, 0));

  SELECT * INTO v_charge FROM public.booking_fee_charges WHERE charge_id = p_charge_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'not_found'); END IF;
  IF v_charge.carried_over_at IS NOT NULL THEN RETURN jsonb_build_object('result', 'already_carried'); END IF;

  -- ⟵ HOLD: the unpaid bills of this booking that wait for this answer. Nothing was paid on them, so they close and are
  -- never "carried over". Money already sent for one is looked at first: approved, it is a paid fee like any other.
  IF EXISTS (SELECT 1 FROM public.booking_fee_waits_for_off(p_charge_id) w WHERE public.booking_fee_money_was_sent(w.charge_id)) THEN
    RETURN jsonb_build_object('result', 'payment_being_checked');
  END IF;
  FOR r IN
    SELECT c.charge_id, c.amount_charged_centavos FROM public.booking_fee_charges c
     WHERE c.charge_id IN (SELECT w.charge_id FROM public.booking_fee_waits_for_off(p_charge_id) w)
     ORDER BY c.created_at
       FOR UPDATE
  LOOP
    UPDATE public.booking_fee_charges
       SET status = 'cancelled_unbilled', expires_at = NOW(), updated_at = NOW(),
           off_check_answer = 'off', off_check_answered_at = NOW()
     WHERE charge_id = r.charge_id;
    PERFORM public.booking_fee_upsert_vendor_order(r.charge_id);
    v_closed := v_closed + r.amount_charged_centavos;
  END LOOP;
  IF v_charge.status IN ('pending', 'cancelled_unbilled') AND v_charge.off_check_answer IS NOT NULL THEN
    RETURN jsonb_build_object('result', 'already_answered');
  END IF;

  IF v_charge.status <> 'paid' AND v_closed = 0 THEN RETURN jsonb_build_object('result', 'not_paid'); END IF;

  v_booked := EXISTS (
    SELECT 1 FROM public.event_vendors ev
     WHERE ev.vendor_id = v_charge.event_vendor_id AND ev.archived_at IS NULL AND ev.event_id IS NOT NULL
       AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete'));

  FOR r IN
    SELECT c.charge_id, c.amount_charged_centavos + c.carried_in_centavos - public.booking_fee_part_given_back(c.charge_id) AS paid   -- ⟵ GIVEN BACK
      FROM public.booking_fee_charges c
     WHERE c.charge_id IN (SELECT x.charge_id FROM public.booking_fee_paid_for_the_booking_of(p_charge_id) x)
       AND c.status = 'paid' AND c.carried_over_at IS NULL
     ORDER BY c.created_at
       FOR UPDATE
  LOOP
    IF v_booked THEN
      UPDATE public.booking_fee_charges
         SET carry_over_centavos = carry_over_centavos + r.paid, carried_over_at = NOW(), updated_at = NOW()
       WHERE charge_id = r.charge_id;
    ELSE
      UPDATE public.booking_fee_charges SET status = 'carried_over', updated_at = NOW()
       WHERE charge_id = r.charge_id;
    END IF;
    v_total := v_total + r.paid;
    v_from := v_from || r.charge_id;
  END LOOP;
  IF v_total = 0 AND v_closed > 0 THEN RETURN jsonb_build_object('result', 'closed', 'closed_centavos', v_closed); END IF;   -- ⟵ HOLD
  IF v_total = 0 THEN RETURN jsonb_build_object('result', 'nothing_paid'); END IF;

  v_bills := public.booking_fee_credit_open_bills(v_shop, v_from);
  -- ⟵ HOLD: says what closed only when something did.
  RETURN CASE WHEN v_closed > 0 THEN jsonb_build_object('closed_centavos', v_closed) ELSE '{}'::jsonb END || jsonb_build_object('result', 'carried', 'carried_centavos', v_total, 'bills', v_bills,
    'waiting_centavos', v_total - COALESCE((SELECT SUM((b->>'taken_off_centavos')::bigint)
                                              FROM jsonb_array_elements(v_bills) b), 0));
END;
$function$;

CREATE OR REPLACE FUNCTION public.booking_fee_confirm_not_off(p_charge_id uuid, p_new_bill boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_shop UUID;
  v_n    INTEGER;
  v_ids  UUID[];
  v_back UUID[];   -- ⟵ GIVEN BACK
  v_r    INTEGER;
  v_due  TIMESTAMPTZ := public.booking_fee_off_check_due();
BEGIN
  SELECT vendor_profile_id INTO v_shop FROM public.booking_fee_charges WHERE charge_id = p_charge_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'not_found'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_shop::text, 0));   -- as "Booking is off": the two answers stand in a row
  SELECT array_agg(w.charge_id) INTO v_ids FROM public.booking_fee_waits_for_off(p_charge_id) w;
  IF v_ids IS NULL THEN RETURN jsonb_build_object('result', 'not_waiting'); END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_ids) x WHERE public.booking_fee_money_was_sent(x)) THEN
    RETURN jsonb_build_object('result', 'payment_being_checked');
  END IF;
  -- ⟵ GIVEN BACK: a fee whose whole payment was refunded is not due by this answer: "Forgive it" or "Bill it again" comes first.
  -- A new bill (`p_new_bill`) is for an order that was cancelled, never for a refunded one.
  SELECT array_agg(x) FILTER (WHERE o.order_id IS NOT NULL), array_agg(x) FILTER (WHERE o.order_id IS NULL) INTO v_back, v_ids
    FROM unnest(v_ids) x LEFT JOIN public.orders o ON o.service_key = 'vendor_booking_fee__' || x::text AND o.status = 'refunded';
  -- Every bill is asked first, so that one that can't be paid leaves all of them as they are.
  IF EXISTS (SELECT 1 FROM public.orders o JOIN unnest(v_ids) x ON o.service_key = 'vendor_booking_fee__' || x::text
              WHERE o.status IN ('refunded', 'cancelled')) AND NOT (p_new_bill AND EXISTS (
       SELECT 1 FROM public.vendor_profiles v WHERE v.vendor_profile_id = v_shop AND v.user_id IS NOT NULL)) THEN
    RETURN jsonb_build_object('result', 'order_closed');
  END IF;
  PERFORM public.booking_fee_bill_can_be_paid(x, p_new_bill) FROM unnest(v_ids) x;
  UPDATE public.booking_fee_charges
     SET off_check_answer = 'not_off', off_check_answered_at = NOW(), booking_ended_at = NULL, expires_at = v_due, updated_at = NOW()
   WHERE charge_id = ANY (v_ids);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  UPDATE public.booking_fee_charges
     SET off_check_answer = 'not_off', off_check_answered_at = NOW(), booking_ended_at = NULL, expires_at = NULL, status = 'waived_import',
         given_back_at = NOW(), given_back_choice = NULL, given_back_choice_at = NULL, given_back_choice_by = NULL,
         given_back_credit_centavos = 0, updated_at = NOW()
   WHERE charge_id = ANY (v_back);
  GET DIAGNOSTICS v_r = ROW_COUNT;
  RETURN jsonb_build_object('result', CASE WHEN v_n > 0 THEN 'due_again' ELSE 'refund_waits' END,
                            'due_at', CASE WHEN v_n > 0 THEN v_due END, 'bills', v_n, 'refunds', v_r);
END;
$function$;

CREATE OR REPLACE FUNCTION public.setnayan_gift_quote_applies(p_event_id uuid, p_vendor_profile_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ev          RECORD;
  v_ledger      RECORD;
  v_charge      RECORD;
  v_attribution TEXT;
  v_ordinal     INTEGER;
BEGIN
  SELECT vendor_id, package_role INTO v_ev
    FROM public.event_vendors
   WHERE event_id = p_event_id
     AND marketplace_vendor_id = p_vendor_profile_id
     AND archived_at IS NULL
     AND package_role IS DISTINCT FROM 'covered'
   ORDER BY created_at
   LIMIT 1;
  IF NOT FOUND THEN RETURN 'no_booking'; END IF;

  SELECT ledger_id, attribution, booking_ordinal, is_free_booking, created_at, source
    INTO v_ledger
    FROM public.booking_fee_ledger
   WHERE vendor_profile_id = p_vendor_profile_id AND event_id = p_event_id;

  v_attribution := COALESCE(v_ledger.attribution,
                            public.booking_fee_attribution_for(p_vendor_profile_id, p_event_id));
  IF v_attribution = 'import' THEN RETURN 'not_sourced'; END IF;

  -- ⟵ NEW: the booking's own live primary charge, when one already exists,
  -- is the answer — it is what the bill (and so the gift) will actually be.
  SELECT status, amount_charged_centavos, badge_reward_id, given_back_at INTO v_charge   -- ⟵ BADGE, GIVEN BACK
    FROM public.booking_fee_charges
   WHERE event_vendor_id = v_ev.vendor_id
     AND kind = 'primary'
     AND status NOT IN ('failed', 'expired', 'cancelled_unbilled')
   ORDER BY created_at DESC
   LIMIT 1;
  IF FOUND THEN
    -- ⟵ BADGE (owner 2026-11-05): a free booking fee paid this one, and the
    -- couple still gets the gift it promised — Setnayan covers it, no bill.
    IF v_charge.badge_reward_id IS NOT NULL THEN
      IF NOT public.setnayan_gift_offered_on(v_ev.vendor_id) THEN RETURN 'badge_reward_card_says_no'; END IF;
      RETURN 'badge_reward';
    END IF;
    IF v_charge.status = 'waived_free5' THEN RETURN 'free_booking'; END IF;
    -- ⟵ GIVEN BACK: a refunded fee is settled, and never reads as a client the shop brought.
    IF v_charge.status = 'waived_import' AND v_charge.given_back_at IS NULL THEN RETURN 'not_sourced'; END IF;
    IF v_charge.status LIKE 'waived\_%' THEN RETURN 'fee_waived'; END IF;
    IF COALESCE(v_charge.amount_charged_centavos, 0) <= 0 THEN RETURN 'fee_waived'; END IF;
    IF NOT public.setnayan_gift_offered_on(v_ev.vendor_id) THEN RETURN 'card_says_no'; END IF;
    RETURN 'applies';
  END IF;

  -- ⟵ NEW: the launch offer sits ABOVE free-5, exactly as the lock RPC takes it.
  -- A booking made now, with no frozen place, would be waived by the offer.
  IF v_ledger.booking_ordinal IS NULL AND public.booking_fee_launch_offer_open() THEN
    RETURN 'fee_waived';
  END IF;

  IF v_ledger.booking_ordinal IS NOT NULL THEN
    IF v_ledger.is_free_booking THEN RETURN 'free_booking'; END IF;
  ELSE
    IF v_ledger.ledger_id IS NOT NULL AND v_ledger.source = 'lock' THEN
      SELECT count(*) INTO v_ordinal
        FROM public.booking_fee_ledger l2
       WHERE l2.vendor_profile_id = p_vendor_profile_id
         AND l2.source = 'lock'
         AND l2.attribution = 'sourced'   -- ⟵ CHANGED (owner #2)
         AND NOT l2.launch_offer           -- ⟵ NEW (#4)
         AND (l2.created_at, l2.ledger_id) <= (v_ledger.created_at, v_ledger.ledger_id);
    ELSE
      SELECT count(*) + 1 INTO v_ordinal
        FROM public.booking_fee_ledger l2
       WHERE l2.vendor_profile_id = p_vendor_profile_id
         AND l2.source = 'lock'
         AND l2.attribution = 'sourced'   -- ⟵ CHANGED (owner #2)
         AND NOT l2.launch_offer;          -- ⟵ NEW (#4)
    END IF;
    -- ⟵ CHANGED (owner 2026-11-06): the same per-BUSINESS test the lock RPC
    -- takes. Not 'available' (used by another shop, or unreadable) → not free.
    IF GREATEST(v_ordinal, 1) <= public.booking_fee_free_booking_limit()
       AND public.booking_fee_business_free_standing(p_vendor_profile_id) = 'available' THEN
      RETURN 'free_booking';
    END IF;
  END IF;

  -- ⟵ NEW (audit C14): the same arm `booking_fee_open_lock_charge` takes,
  -- below free-5 — a booking made now would be waived by the window.
  IF public.booking_fee_free_window_active() THEN RETURN 'fee_waived'; END IF;

  -- ⟵ BADGE: a free booking fee is waiting, so a booking agreed now would be
  -- paid by it (`booking_fee_open_lock_charge` takes it at exactly this rung) —
  -- and still carries the gift, at no bill.
  IF EXISTS (
    SELECT 1 FROM public.shop_badge_rewards r
     WHERE r.vendor_profile_id = p_vendor_profile_id
       AND r.reward_kind = 'fee_waiver'
       AND r.revoked_at IS NULL
       AND r.used_on_charge_id IS NULL
  ) THEN
    IF NOT public.setnayan_gift_offered_on(v_ev.vendor_id) THEN RETURN 'badge_reward_card_says_no'; END IF;
    RETURN 'badge_reward';
  END IF;

  -- ⟵ MOVED: the card is asked only once a fee is actually coming.
  IF NOT public.setnayan_gift_offered_on(v_ev.vendor_id) THEN RETURN 'card_says_no'; END IF;
  RETURN 'applies';
END;
$function$;

CREATE OR REPLACE FUNCTION public.booking_fee_paid_for_the_booking_of(p_charge_id uuid)
 RETURNS TABLE(charge_id uuid, paid_centavos bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT c.charge_id, c.amount_charged_centavos + c.carried_in_centavos - public.booking_fee_part_given_back(c.charge_id)   -- ⟵ GIVEN BACK
    FROM public.booking_fee_charges s
    JOIN public.booking_fee_charges c
      ON c.ledger_id = s.ledger_id
     AND (c.charge_id = s.charge_id OR c.event_vendor_id = s.event_vendor_id
          OR c.parent_charge_id = COALESCE(s.parent_charge_id, s.charge_id)
          OR c.charge_id = s.parent_charge_id)
   WHERE s.charge_id = p_charge_id
     AND c.status = 'paid' AND c.carried_over_at IS NULL AND c.badge_reward_id IS NULL
     AND c.amount_charged_centavos + c.carried_in_centavos > 0;
$function$;

CREATE OR REPLACE FUNCTION public.booking_fee_rederive_lock_fee(p_event_vendor_id uuid, p_schedule_version text DEFAULT booking_fee_schedule_version())
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ev             RECORD;
  v_primary        RECORD;
  v_ledger         RECORD;
  v_new_total      BIGINT;
  v_new_fee        BIGINT;
  v_paid_total     BIGINT;
  v_delta          BIGINT;
  v_overpaid       BIGINT;
  v_existing_delta RECORD;
  v_delta_id       UUID;
  v_stale          RECORD;
BEGIN
  SELECT vendor_id, event_id, marketplace_vendor_id AS vpid, status,
         GREATEST(
           COALESCE(round((
             COALESCE(total_cost_php, 0)
             + COALESCE((SELECT SUM(li.amount_php)
                           FROM public.event_vendor_line_items li
                          WHERE li.vendor_id = p_event_vendor_id
                            AND li.is_change_delta), 0)
           ) * 100)::BIGINT, 0),
           0
         ) AS amount_centavos
    INTO v_ev
    FROM public.event_vendors
    WHERE vendor_id = p_event_vendor_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('action', 'no_booking'); END IF;

  -- ⟵ 30 NOV (owner: "yes waive all fees on test run"): a test run is never billed, so an amendment never tops it up
  -- either. The ONE rule, public.booking_fee_is_test_run. Its primary is the ₱0 waived_import charge (import_noop below
  -- says the same); this arm also covers a booking whose accounts were flagged after its fee was made.
  IF public.booking_fee_is_test_run(v_ev.event_id, v_ev.vpid) THEN
    RETURN jsonb_build_object('action', 'test_run_noop');
  END IF;

  SELECT charge_id, ledger_id, status, amount_charged_centavos, proposal_amount_centavos,
         badge_reward_id, free_by_platform_count, vendor_profile_id,  -- ⟵ 20 NOV
         fee_basis,                                                    -- ⟵ 20 NOV ship review
         carried_in_centavos, carried_over_at                          -- ⟵ CARRY
    INTO v_primary
    FROM public.booking_fee_charges
    WHERE event_vendor_id = p_event_vendor_id AND kind = 'primary'
      AND status IN ('pending', 'paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch')
    ORDER BY created_at
    LIMIT 1
    FOR UPDATE;   -- ⟵ 25 DEC: a credit may be coming off this very bill
  IF NOT FOUND THEN RETURN jsonb_build_object('action', 'no_charge'); END IF;

  SELECT is_free_booking INTO v_ledger
    FROM public.booking_fee_ledger WHERE ledger_id = v_primary.ledger_id;

  IF COALESCE(v_ledger.is_free_booking, false) OR v_primary.status = 'waived_free5' THEN
    RETURN jsonb_build_object('action', 'free_noop');
  END IF;
  IF v_primary.status = 'waived_import' THEN
    RETURN jsonb_build_object('action', 'import_noop');
  END IF;
  IF v_primary.status = 'waived_promo' THEN
    RETURN jsonb_build_object('action', 'promo_noop');
  END IF;
  IF v_primary.status = 'waived_launch' THEN
    RETURN jsonb_build_object('action', 'launch_noop');
  END IF;
  IF v_primary.badge_reward_id IS NOT NULL THEN
    RETURN jsonb_build_object('action', 'badge_noop');
  END IF;
  -- ⟵ 20 NOV: Setnayan's every-Nth booking fee was waived; the promise was "this booking's fee is free", so an
  -- amendment must not bill it (without this arm the ₱0 `paid` primary reads as underpaid by the whole new fee).
  IF v_primary.free_by_platform_count THEN
    RETURN jsonb_build_object('action', 'platform_free_noop');
  END IF;

  -- ⟵ CARRY: an admin confirmed this booking is off and its fee moved on; a price change never bills it again.
  IF v_primary.carried_over_at IS NOT NULL THEN
    RETURN jsonb_build_object('action', 'booking_off_noop');
  END IF;

  v_new_total := v_ev.amount_centavos;
  -- ⟵ 20 NOV ship review: the schedule this booking was LOCKED on (fee_basis, stamped at insert) — never the shop's
  -- verification today or today's rates. A charge with no basis (none should exist after 4b) reads today's.
  v_new_fee   := public.booking_fee_centavos_on_basis(
                   v_new_total,
                   COALESCE(v_primary.fee_basis,
                            public.booking_fee_basis_now(COALESCE(v_ev.vpid, v_primary.vendor_profile_id))));

  UPDATE public.booking_fee_ledger
    SET highest_declared_centavos =
          GREATEST(COALESCE(highest_declared_centavos, 0), v_new_total),
        updated_at = NOW()
    WHERE ledger_id = v_primary.ledger_id;

  IF v_primary.status = 'pending' THEN
    IF v_primary.amount_charged_centavos + v_primary.carried_in_centavos = v_new_fee   -- ⟵ CARRY
       AND v_primary.proposal_amount_centavos = v_new_total THEN
      RETURN jsonb_build_object('action', 'pending_noop');
    END IF;

    -- ⟵ CARRY: the carried-over part already pays all of the new fee; what it no longer needs goes back to waiting.
    IF v_new_fee <= v_primary.carried_in_centavos THEN
      UPDATE public.booking_fee_charges
        SET amount_charged_centavos = 0, computed_fee_centavos = v_new_fee,
            carry_over_centavos = carry_over_centavos + carried_in_centavos - v_new_fee,
            carried_in_centavos = v_new_fee,
            proposal_amount_centavos = v_new_total,
            status = 'paid', paid_at = NOW(), expires_at = NULL, updated_at = NOW()
        WHERE charge_id = v_primary.charge_id;
      PERFORM public.booking_fee_upsert_vendor_order(v_primary.charge_id);
      RETURN jsonb_build_object('action', 'pending_cleared_zero',
        'charge_id', v_primary.charge_id);
    END IF;

    UPDATE public.booking_fee_charges
      SET amount_charged_centavos = v_new_fee - carried_in_centavos, computed_fee_centavos = v_new_fee,   -- ⟵ CARRY
          proposal_amount_centavos = v_new_total, updated_at = NOW()
      WHERE charge_id = v_primary.charge_id;
    PERFORM public.booking_fee_upsert_vendor_order(v_primary.charge_id);
    RETURN jsonb_build_object('action', 'pending_updated',
      'charge_id', v_primary.charge_id,
      'amount_charged_centavos', v_new_fee - v_primary.carried_in_centavos);
  END IF;

  SELECT COALESCE(SUM(amount_charged_centavos + carried_in_centavos + given_back_credit_centavos), 0) INTO v_paid_total   -- ⟵ CARRY, GIVEN BACK
    FROM public.booking_fee_charges
    WHERE event_vendor_id = p_event_vendor_id
      -- ⟵ GIVEN BACK: a top-up that was refunded and is not billed again is over: a new price never bills it once more.
      AND (status = 'paid' OR (kind = 'amendment_delta' AND status = 'waived_import' AND given_back_at IS NOT NULL))
      AND kind IN ('primary', 'amendment_delta');

  v_delta := v_new_fee - v_paid_total;

  IF v_delta > 0 THEN
    SELECT charge_id, amount_charged_centavos INTO v_existing_delta
      FROM public.booking_fee_charges
      WHERE event_vendor_id = p_event_vendor_id AND kind = 'amendment_delta'
        AND status = 'pending'
      LIMIT 1;

    UPDATE public.booking_fee_charges
      SET credit_centavos = 0, updated_at = NOW()
      WHERE event_vendor_id = p_event_vendor_id AND kind = 'amendment_credit'
        AND COALESCE(credit_centavos, 0) <> 0;

    -- Not `IF FOUND AND …` — see 20271013541380: FOUND is reset by the UPDATE above.
    IF v_existing_delta.charge_id IS NOT NULL THEN
      IF v_existing_delta.amount_charged_centavos = v_delta THEN
        RETURN jsonb_build_object('action', 'delta_noop', 'delta_centavos', v_delta);
      END IF;
      UPDATE public.booking_fee_charges
        SET amount_charged_centavos = v_delta, computed_fee_centavos = v_new_fee,
            proposal_amount_centavos = v_new_total,
            expires_at = COALESCE(public.booking_fee_top_up_due_at(v_ev.event_id), expires_at),
            updated_at = NOW()
        WHERE charge_id = v_existing_delta.charge_id;
      PERFORM public.booking_fee_upsert_vendor_order(v_existing_delta.charge_id);
      RETURN jsonb_build_object('action', 'delta_updated',
        'delta_centavos', v_delta, 'charge_id', v_existing_delta.charge_id);
    END IF;

    INSERT INTO public.booking_fee_charges
      (ledger_id, proposal_id, event_vendor_id, source, kind, parent_charge_id,
       vendor_profile_id, event_id, proposal_amount_centavos, computed_fee_centavos,
       amount_charged_centavos, schedule_version, status, expires_at)
    VALUES
      (v_primary.ledger_id, NULL, p_event_vendor_id, 'lock', 'amendment_delta',
       v_primary.charge_id, v_ev.vpid, v_ev.event_id, v_new_total, v_new_fee,
       v_delta, p_schedule_version, 'pending',
       COALESCE(public.booking_fee_top_up_due_at(v_ev.event_id), NOW() + INTERVAL '7 days'))
    RETURNING charge_id INTO v_delta_id;
    PERFORM public.booking_fee_upsert_vendor_order(v_delta_id);
    RETURN jsonb_build_object('action', 'delta_opened',
      'delta_centavos', v_delta, 'charge_id', v_delta_id);

  ELSIF v_delta < 0 THEN
    v_overpaid := -v_delta;
    FOR v_stale IN
      SELECT charge_id FROM public.booking_fee_charges
        WHERE event_vendor_id = p_event_vendor_id AND kind = 'amendment_delta'
          AND status = 'pending'
    LOOP
      UPDATE public.booking_fee_charges
        SET status = 'expired', expires_at = NOW(), updated_at = NOW()
        WHERE charge_id = v_stale.charge_id;
      PERFORM public.booking_fee_upsert_vendor_order(v_stale.charge_id);
    END LOOP;

    UPDATE public.booking_fee_charges
      SET credit_centavos = v_overpaid, computed_fee_centavos = v_new_fee,
          proposal_amount_centavos = v_new_total, updated_at = NOW()
      WHERE event_vendor_id = p_event_vendor_id AND kind = 'amendment_credit';
    IF NOT FOUND THEN
      INSERT INTO public.booking_fee_charges
        (ledger_id, proposal_id, event_vendor_id, source, kind, parent_charge_id,
         vendor_profile_id, event_id, proposal_amount_centavos, computed_fee_centavos,
         amount_charged_centavos, credit_centavos, schedule_version, status, paid_at)
      VALUES
        (v_primary.ledger_id, NULL, p_event_vendor_id, 'lock', 'amendment_credit',
         v_primary.charge_id, v_ev.vpid, v_ev.event_id, v_new_total, v_new_fee,
         0, v_overpaid, p_schedule_version, 'paid', NOW());
    END IF;
    RETURN jsonb_build_object('action', 'credit_recorded', 'credit_centavos', v_overpaid);

  ELSE
    FOR v_stale IN
      SELECT charge_id FROM public.booking_fee_charges
        WHERE event_vendor_id = p_event_vendor_id AND kind = 'amendment_delta'
          AND status = 'pending'
    LOOP
      UPDATE public.booking_fee_charges
        SET status = 'expired', expires_at = NOW(), updated_at = NOW()
        WHERE charge_id = v_stale.charge_id;
      PERFORM public.booking_fee_upsert_vendor_order(v_stale.charge_id);
    END LOOP;
    UPDATE public.booking_fee_charges
      SET credit_centavos = 0, updated_at = NOW()
      WHERE event_vendor_id = p_event_vendor_id AND kind = 'amendment_credit'
        AND COALESCE(credit_centavos, 0) <> 0;
    RETURN jsonb_build_object('action', 'reconciled_exact');
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.booking_fee_restamp_due(p_event_vendor_id uuid, p_days_left integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_due   TIMESTAMPTZ;
  v_today DATE := (NOW() AT TIME ZONE 'Asia/Manila')::date;
  v_least TIMESTAMPTZ := ((v_today + LEAST(7, GREATEST(2, COALESCE(p_days_left, 2)))) + TIME '12:00') AT TIME ZONE 'Asia/Manila';
BEGIN
  IF p_event_vendor_id IS NULL THEN
    RETURN;
  END IF;
  PERFORM 1 FROM public.booking_fee_charges
    WHERE event_vendor_id = p_event_vendor_id AND kind = 'primary' AND status = 'pending'
    ORDER BY charge_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  v_due := public.booking_fee_due_at(p_event_vendor_id);
  UPDATE public.booking_fee_charges c
     SET expires_at = CASE WHEN v_due IS NULL THEN NULL ELSE GREATEST(v_due, c.expires_at, CASE WHEN c.expires_at IS NULL THEN v_least END) END,
         updated_at = NOW()
   WHERE c.event_vendor_id = p_event_vendor_id
     AND c.kind = 'primary'
     AND c.status = 'pending'
     AND CASE
           WHEN c.expires_at IS NULL THEN v_due IS NOT NULL
           -- Setnayan said that this booking is not off and gave the bill its date (20271417500482): it never loses that date.
           WHEN v_due IS NULL THEN c.off_check_answer IS DISTINCT FROM 'not_off'
             AND c.given_back_choice IS DISTINCT FROM 'billed_again'   -- ⟵ GIVEN BACK: a date Setnayan gave
             AND NOT public.booking_fee_money_was_sent(c.charge_id)
           WHEN v_due > c.expires_at AND (v_due AT TIME ZONE 'Asia/Manila')::date >= v_today
             THEN NOT public.booking_fee_money_was_sent(c.charge_id)
           ELSE FALSE
         END;
END;
$function$;

-- What a refund of this order would be. `asks`: 'no_question' (not a booking fee, or the booking is off) · 'part' (less than the
-- cash that was paid, earlier refunds counted) · 'choose'. `whole_centavos`: from where it is all of it. The box and the
-- press ask this same one.
CREATE OR REPLACE FUNCTION public.booking_fee_refund_asks(p_order_id uuid, p_refund_centavos bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_charge UUID;
  v_cash   BIGINT;
  v_back   BIGINT;
BEGIN
  SELECT c.charge_id INTO v_charge
    FROM public.orders o JOIN public.booking_fee_charges c ON o.service_key = 'vendor_booking_fee__' || c.charge_id::text
   WHERE o.order_id = p_order_id AND c.status = 'paid' AND (c.off_check_at IS NULL OR c.off_check_answer IS NOT NULL);
  IF v_charge IS NULL OR NOT public.booking_fee_booking_goes_on(v_charge) THEN RETURN jsonb_build_object('asks', 'no_question'); END IF;
  SELECT COALESCE(round(SUM(p.amount_php) * 100)::bigint, 0) INTO v_cash FROM public.payments p WHERE p.order_id = p_order_id AND p.status = 'matched';
  SELECT COALESCE(SUM(r.refund_amount_centavos), 0) INTO v_back FROM public.order_refunds r WHERE r.order_id = p_order_id;
  v_cash := GREATEST(v_cash - v_back, 0);
  RETURN jsonb_build_object('asks', CASE WHEN COALESCE(p_refund_centavos, 0) < v_cash THEN 'part' ELSE 'choose' END, 'whole_centavos', v_cash);
END;
$function$;

-- The admin's answer, and the only writer of it.
CREATE OR REPLACE FUNCTION public.booking_fee_answer_given_back(p_charge_id uuid, p_choice text, p_by uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  c       public.booking_fee_charges%ROWTYPE;
  v_waits BOOLEAN;
  v_take  BIGINT := 0;
  v_due   TIMESTAMPTZ := public.booking_fee_off_check_due();
  v_base  NUMERIC;
BEGIN
  IF p_choice IS NULL OR p_choice NOT IN ('forgiven', 'billed_again') OR p_by IS NULL THEN
    RETURN jsonb_build_object('result', 'not_an_answer');
  END IF;
  SELECT * INTO c FROM public.booking_fee_charges WHERE charge_id = p_charge_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'not_found'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(c.vendor_profile_id::text, 0));   -- two answers stand in a row
  SELECT * INTO c FROM public.booking_fee_charges WHERE charge_id = p_charge_id FOR UPDATE;
  IF c.off_check_at IS NOT NULL AND c.off_check_answer IS NULL THEN RETURN jsonb_build_object('result', 'off_check_open'); END IF;
  IF c.given_back_at IS NULL THEN RETURN jsonb_build_object('result', 'not_given_back'); END IF;
  v_waits := c.status = 'waived_import' AND c.given_back_choice IS NULL;
  IF NOT public.booking_fee_booking_goes_on(p_charge_id) THEN
    -- Cancelled in the meantime: no question and no bill, as for every refund of a cancelled booking.
    IF v_waits THEN
      UPDATE public.booking_fee_charges SET status = 'cancelled_unbilled', booking_ended_at = COALESCE(booking_ended_at, NOW()), updated_at = NOW()
       WHERE charge_id = p_charge_id;
    END IF;
    RETURN jsonb_build_object('result', 'booking_off');
  END IF;
  IF c.given_back_choice = p_choice THEN
    RETURN jsonb_build_object('result', 'already', 'choice', p_choice, 'due_at', c.expires_at, 'amount_centavos', c.amount_charged_centavos);
  END IF;
  IF c.given_back_choice = 'billed_again' THEN
    IF c.status <> 'pending' THEN RETURN jsonb_build_object('result', 'already_paid'); END IF;
    IF public.booking_fee_money_was_sent(p_charge_id) THEN RETURN jsonb_build_object('result', 'payment_being_checked'); END IF;
  END IF;

  IF p_choice = 'forgiven' THEN
    UPDATE public.booking_fee_charges
       SET status = 'waived_import', expires_at = NULL, given_back_credit_centavos = carried_in_centavos,
           given_back_choice = p_choice, given_back_choice_at = NOW(), given_back_choice_by = p_by, updated_at = NOW()
     WHERE charge_id = p_charge_id;
    PERFORM public.booking_fee_upsert_vendor_order(p_charge_id);   -- a new bill that was open closes
    PERFORM public.vendor_hold_date_on_fee_settled(p_charge_id);
  ELSE
    -- Billing more than was given back is never an answer.
    IF EXISTS (
      SELECT 1 FROM public.orders o
        JOIN LATERAL (SELECT SUM(r.refund_amount_centavos) AS back FROM public.order_refunds r WHERE r.order_id = o.order_id) r ON TRUE
        JOIN LATERAL (SELECT round(SUM(p.amount_php) * 100)::bigint AS cash FROM public.payments p WHERE p.order_id = o.order_id AND p.status = 'matched') m ON TRUE
       WHERE o.service_key = 'vendor_booking_fee__' || p_charge_id::text AND o.status = 'refunded' AND r.back < m.cash) THEN
      RETURN jsonb_build_object('result', 'part_refund');
    END IF;
    -- Without somebody to send the bill to there is no new bill: nothing moves.
    IF NOT EXISTS (SELECT 1 FROM public.vendor_profiles v WHERE v.vendor_profile_id = c.vendor_profile_id AND v.user_id IS NOT NULL) THEN
      RETURN jsonb_build_object('result', 'nobody_to_bill');
    END IF;
    -- Forgiven before: the credit it let go comes back on this fee as far as it still waits. What another fee used since is asked here.
    v_take := LEAST(c.given_back_credit_centavos, GREATEST(c.carry_over_centavos - c.carry_used_centavos, 0));
    UPDATE public.booking_fee_charges
       SET status = 'pending', expires_at = v_due,
           carry_over_centavos = carry_over_centavos - v_take,
           carried_in_centavos = carried_in_centavos + v_take,
           amount_charged_centavos = amount_charged_centavos + c.given_back_credit_centavos - v_take,
           given_back_credit_centavos = 0,
           given_back_choice = p_choice, given_back_choice_at = NOW(), given_back_choice_by = p_by, updated_at = NOW()
     WHERE charge_id = p_charge_id;
    -- What the old bill really asked (after a code, or an amount set by hand), plus the credit that another fee used since.
    SELECT COALESCE(o.confirmed_total_php, o.requested_total_php - COALESCE(o.voucher_discount_centavos, 0) / 100.0)
           + (c.given_back_credit_centavos - v_take) / 100.0 INTO v_base
      FROM public.orders o WHERE o.service_key = 'vendor_booking_fee__' || p_charge_id::text;
    PERFORM public.booking_fee_bill_can_be_paid(p_charge_id, TRUE);   -- the old bill and its refund stay on record
    PERFORM public.booking_fee_upsert_vendor_order(p_charge_id);
    UPDATE public.orders SET confirmed_total_php = v_base, updated_at = NOW()
     WHERE service_key = 'vendor_booking_fee__' || p_charge_id::text AND status = 'submitted' AND v_base > 0 AND v_base < requested_total_php;
    IF FOUND THEN
      UPDATE public.payments p SET amount_php = v_base FROM public.orders o
       WHERE o.service_key = 'vendor_booking_fee__' || p_charge_id::text AND p.order_id = o.order_id AND p.status = 'pending';
    END IF;
    PERFORM public.vendor_release_date_on_fee_reversed(p_charge_id);   -- as for every fee that is not paid yet
  END IF;

  INSERT INTO public.admin_audit_log (action, target_table, target_id, before_json, after_json, actor_user_id)
  VALUES ('booking_fee_given_back_answer', 'booking_fee_charges', p_charge_id::text,
          jsonb_build_object('choice', c.given_back_choice), jsonb_build_object('choice', p_choice), p_by);
  SELECT * INTO c FROM public.booking_fee_charges WHERE charge_id = p_charge_id;
  RETURN jsonb_build_object('result', p_choice, 'due_at', c.expires_at, 'amount_centavos', c.amount_charged_centavos,
                            'credit_back_centavos', CASE WHEN p_choice = 'forgiven' THEN c.given_back_credit_centavos ELSE 0 END);
END;
$function$;

REVOKE ALL ON FUNCTION public.booking_fee_booking_goes_on(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_booking_goes_on(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.booking_fee_part_given_back(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_part_given_back(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.booking_fee_refund_asks(uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_refund_asks(uuid, bigint) TO service_role;
REVOKE ALL ON FUNCTION public.booking_fee_answer_given_back(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_answer_given_back(uuid, text, uuid) TO service_role;

-- The fees refunded before this: they wait for the same answer. No amount and no answer is written here.
UPDATE public.booking_fee_charges c
   SET status = 'waived_import', expires_at = NULL, updated_at = NOW(),
       given_back_at = COALESCE((SELECT MAX(r.refunded_at) FROM public.order_refunds r WHERE r.order_id = o.order_id), o.updated_at, NOW())
  FROM public.orders o
 WHERE o.service_key = 'vendor_booking_fee__' || c.charge_id::text AND o.status = 'refunded'
   AND c.status = 'pending' AND c.given_back_at IS NULL AND c.off_check_at IS NULL
   AND public.booking_fee_booking_goes_on(c.charge_id);
