-- A LATE-CONFIRMED CREDIT COMES OFF THE BILL THE SHOP ALREADY HAS OPEN
--
-- Owner 25 Dec 2026, "Yes to all three", to: "Late fee credit: if you approve a shop's credit late, take it off the
-- bill they already have open." Amends builder's call 4 of the 24 Dec 2026 row "A PAID BOOKING FEE CARRIES OVER WHEN
-- ITS BOOKING IS CANCELLED" (20271393921031) for one case only: an admin confirms a booking is off.
--
--   · The oldest due bill first, then the next one; what is left waits for the next new fee, as before.
--   · A bill whose payment was already sent is never touched, nor a paid one. The bill is locked first, then looked at.
--   · A bill that reaches zero closes in the shape a new fee takes when a credit pays all of it: `paid`, no cash.
--   · What a credit leaves can be under the minimum fee. That is what a new fee already does: the minimum prices the
--     fee, not the part left to pay.
--
-- Unchanged: rates, minimum, maximum; a credit that carries by itself still waits for the next new fee; a refund still
-- takes back only what was not used. No new table and no new column. Idempotent.

-- ── 1 · Which open bills a credit may come off, oldest due first ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_bills_a_credit_may_pay(p_vendor_profile_id UUID)
RETURNS TABLE (charge_id UUID, order_id UUID, event_id UUID, owed_centavos BIGINT, due_at TIMESTAMPTZ, opened_at TIMESTAMPTZ)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT c.charge_id, o.order_id, c.event_id, c.amount_charged_centavos, c.expires_at, c.created_at
    FROM public.booking_fee_charges c
    JOIN public.orders o ON o.service_key = 'vendor_booking_fee__' || c.charge_id::text
   WHERE c.vendor_profile_id = p_vendor_profile_id
     AND c.kind = 'primary'                     -- a top-up is settled with its own event, as before
     AND c.status = 'pending'
     AND c.amount_charged_centavos > 0
     AND c.event_vendor_id IS NOT NULL
     AND c.booking_ended_at IS NULL
     AND o.status NOT IN ('paid', 'fulfilled', 'refunded', 'cancelled')
     -- The bill asks for the fee and nothing else. One with a code, a gift for the couple, or an amount an admin set by
     -- hand is left as it is: taking the fee off it would change something the shop chose.
     AND o.confirmed_total_php IS NULL
     AND COALESCE(o.voucher_discount_centavos, 0) = 0
     AND COALESCE(c.gift_credits, 0) = 0 AND COALESCE(c.gift_centavos, 0) = 0
     AND o.requested_total_php = c.amount_charged_centavos::numeric / 100.0
     -- Nothing was sent for it: only the bill's own empty row, or a payment we refused.
     AND NOT EXISTS (
       SELECT 1 FROM public.payments p
        WHERE p.order_id = o.order_id
          AND p.status <> 'rejected'
          AND (p.status <> 'pending'
               OR btrim(COALESCE(p.reference_number, '')) <> '' OR btrim(COALESCE(p.screenshot_url, '')) <> ''))
     -- Nor is the shop paying it on Maya's page now, or waiting for us to look at what Maya took.
     AND NOT EXISTS (
       SELECT 1 FROM public.maya_checkouts m WHERE m.order_id = o.order_id AND m.status IN ('created', 'queued'))
     -- A bill the shop has disputed may turn out not to be owed at all.
     AND NOT EXISTS (
       SELECT 1 FROM public.booking_fee_disputes d WHERE d.charge_id = c.charge_id AND d.status = 'under_review')
   ORDER BY c.expires_at NULLS LAST, c.created_at, c.charge_id;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_bills_a_credit_may_pay(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_bills_a_credit_may_pay(UUID) TO service_role;

-- ── 2 · What a confirmation hands on: the fee and every paid top-up of the same booking ─────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_paid_for_the_booking_of(p_charge_id UUID)
RETURNS TABLE (charge_id UUID, paid_centavos BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT c.charge_id, c.amount_charged_centavos + c.carried_in_centavos
    FROM public.booking_fee_charges s
    JOIN public.booking_fee_charges c
      ON c.ledger_id = s.ledger_id
     AND (c.charge_id = s.charge_id OR c.event_vendor_id = s.event_vendor_id
          OR c.parent_charge_id = COALESCE(s.parent_charge_id, s.charge_id)
          OR c.charge_id = s.parent_charge_id)
   WHERE s.charge_id = p_charge_id
     AND c.status = 'paid' AND c.carried_over_at IS NULL AND c.badge_reward_id IS NULL
     AND c.amount_charged_centavos + c.carried_in_centavos > 0;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_paid_for_the_booking_of(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_paid_for_the_booking_of(UUID) TO service_role;

-- ── 3 · What confirming would do, for the admin to read first. Changes nothing. ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_booking_off_preview(p_charge_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_charge RECORD;
  r        RECORD;
  v_total  BIGINT;
  v_left   BIGINT;
  v_use    BIGINT;
  v_bills  JSONB := '[]'::jsonb;
BEGIN
  SELECT * INTO v_charge FROM public.booking_fee_charges WHERE charge_id = p_charge_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'not_found'); END IF;
  IF v_charge.carried_over_at IS NOT NULL THEN RETURN jsonb_build_object('result', 'already_carried'); END IF;
  IF v_charge.status <> 'paid' THEN RETURN jsonb_build_object('result', 'not_paid'); END IF;
  SELECT COALESCE(SUM(x.paid_centavos), 0) INTO v_total FROM public.booking_fee_paid_for_the_booking_of(p_charge_id) x;
  IF v_total = 0 THEN RETURN jsonb_build_object('result', 'nothing_paid'); END IF;

  v_left := v_total;
  FOR r IN SELECT * FROM public.booking_fee_bills_a_credit_may_pay(v_charge.vendor_profile_id) LOOP
    EXIT WHEN v_left <= 0;
    v_use := LEAST(v_left, r.owed_centavos);
    v_left := v_left - v_use;
    v_bills := v_bills || jsonb_build_object(
      'charge_id', r.charge_id, 'taken_off_centavos', v_use, 'left_to_pay_centavos', r.owed_centavos - v_use,
      'event_name', (SELECT e.display_name FROM public.events e WHERE e.event_id = r.event_id));
  END LOOP;
  RETURN jsonb_build_object('result', 'ready', 'carried_centavos', v_total, 'bills', v_bills,
                            'waiting_centavos', v_left);
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_booking_off_preview(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_booking_off_preview(UUID) TO service_role;

-- ── 4 · The credit comes off the open bills ─────────────────────────────────────────────────────────────────────────
-- p_from: the charges whose money was just handed on. Only that money is spent here, so each peso taken off a bill is
-- recorded on the fee it came from (`carry_used_centavos`), which is what a later refund reads.
CREATE OR REPLACE FUNCTION public.booking_fee_credit_open_bills(p_vendor_profile_id UUID, p_from UUID[])
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  b       RECORD;
  s       RECORD;
  v_owed  BIGINT;
  v_left  BIGINT;
  v_use   BIGINT;
  v_part  BIGINT;
  v_need  BIGINT;
  v_bills JSONB := '[]'::jsonb;
BEGIN
  FOR b IN SELECT * FROM public.booking_fee_bills_a_credit_may_pay(p_vendor_profile_id) LOOP
    SELECT COALESCE(SUM(c.carry_over_centavos - c.carry_used_centavos), 0) INTO v_left
      FROM public.booking_fee_charges c WHERE c.charge_id = ANY (p_from);
    EXIT WHEN v_left <= 0;

    -- Lock first, look second. The order's lock also holds back a payment being sent for it this moment (a payment row
    -- points at its order); one that landed just before is seen by the second look, and the bill is left alone.
    PERFORM 1 FROM public.booking_fee_charges c WHERE c.charge_id = b.charge_id FOR UPDATE;
    PERFORM 1 FROM public.orders o WHERE o.order_id = b.order_id FOR UPDATE;
    PERFORM 1 FROM public.payments p WHERE p.order_id = b.order_id FOR UPDATE;
    SELECT x.owed_centavos INTO v_owed
      FROM public.booking_fee_bills_a_credit_may_pay(p_vendor_profile_id) x WHERE x.charge_id = b.charge_id;
    CONTINUE WHEN NOT FOUND;

    v_use := LEAST(v_left, v_owed);
    v_need := v_use;
    FOR s IN
      SELECT c.charge_id, c.carry_over_centavos - c.carry_used_centavos AS waiting
        FROM public.booking_fee_charges c
       WHERE c.charge_id = ANY (p_from) AND c.carry_over_centavos > c.carry_used_centavos
       ORDER BY c.created_at, c.charge_id
         FOR UPDATE
    LOOP
      EXIT WHEN v_need <= 0;
      v_part := LEAST(s.waiting, v_need);
      UPDATE public.booking_fee_charges
         SET carry_used_centavos = carry_used_centavos + v_part, updated_at = NOW()
       WHERE charge_id = s.charge_id;
      v_need := v_need - v_part;
    END LOOP;

    UPDATE public.booking_fee_charges
       SET amount_charged_centavos = v_owed - v_use,
           carried_in_centavos = carried_in_centavos + v_use,
           -- Nothing left to pay: the same end a new fee has when a credit pays all of it.
           status     = CASE WHEN v_use = v_owed THEN 'paid' ELSE status END,
           paid_at    = CASE WHEN v_use = v_owed THEN NOW() ELSE paid_at END,
           expires_at = CASE WHEN v_use = v_owed THEN NULL ELSE expires_at END,
           updated_at = NOW()
     WHERE charge_id = b.charge_id;
    PERFORM public.booking_fee_upsert_vendor_order(b.charge_id);   -- the bill asks for what is left, or closes
    IF v_use = v_owed THEN
      PERFORM public.vendor_hold_date_on_fee_settled(b.charge_id);
    END IF;
    v_bills := v_bills || jsonb_build_object(
      'charge_id', b.charge_id, 'taken_off_centavos', v_use, 'left_to_pay_centavos', v_owed - v_use);
  END LOOP;
  RETURN v_bills;
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_credit_open_bills(UUID, UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_credit_open_bills(UUID, UUID[]) TO service_role;

-- ── 5 · An admin confirms the booking is off ────────────────────────────────────────────────────────────────────────
-- From 20271393921031. New: the shop's own lock is taken first (the one a new fee takes, so the two cannot spend the
-- same money), and the credit then comes off the open bills.
CREATE OR REPLACE FUNCTION public.booking_fee_confirm_booking_off(p_charge_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_charge RECORD;
  r        RECORD;
  v_shop   UUID;
  v_total  BIGINT := 0;
  v_booked BOOLEAN;
  v_from   UUID[] := '{}';
  v_bills  JSONB;
BEGIN
  SELECT vendor_profile_id INTO v_shop FROM public.booking_fee_charges WHERE charge_id = p_charge_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'not_found'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_shop::text, 0));

  SELECT * INTO v_charge FROM public.booking_fee_charges WHERE charge_id = p_charge_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'not_found'); END IF;
  IF v_charge.carried_over_at IS NOT NULL THEN RETURN jsonb_build_object('result', 'already_carried'); END IF;
  IF v_charge.status <> 'paid' THEN RETURN jsonb_build_object('result', 'not_paid'); END IF;

  v_booked := EXISTS (
    SELECT 1 FROM public.event_vendors ev
     WHERE ev.vendor_id = v_charge.event_vendor_id AND ev.archived_at IS NULL AND ev.event_id IS NOT NULL
       AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete'));

  FOR r IN
    SELECT c.charge_id, c.amount_charged_centavos + c.carried_in_centavos AS paid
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
  IF v_total = 0 THEN RETURN jsonb_build_object('result', 'nothing_paid'); END IF;

  v_bills := public.booking_fee_credit_open_bills(v_shop, v_from);
  RETURN jsonb_build_object('result', 'carried', 'carried_centavos', v_total, 'bills', v_bills,
    'waiting_centavos', v_total - COALESCE((SELECT SUM((b->>'taken_off_centavos')::bigint)
                                              FROM jsonb_array_elements(v_bills) b), 0));
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_confirm_booking_off(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_confirm_booking_off(UUID) TO service_role;

-- ── 6 · A price change waits for a credit on the same bill ──────────────────────────────────────────────────────────
-- From 20271393921031. Every line is that migration's except the one marked ⟵ 25 DEC: until now nothing changed an open
-- bill's credit after it was made, so the bill was read without locking it.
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

  SELECT COALESCE(SUM(amount_charged_centavos + carried_in_centavos), 0) INTO v_paid_total   -- ⟵ CARRY
    FROM public.booking_fee_charges
    WHERE event_vendor_id = p_event_vendor_id AND status = 'paid'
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
REVOKE ALL ON FUNCTION public.booking_fee_rederive_lock_fee(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_rederive_lock_fee(UUID, TEXT) TO service_role;
