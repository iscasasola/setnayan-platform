-- a_booking_a_verified_shop_brings_is_free
-- Created via `pnpm migration:new`. Idempotent: CREATE OR REPLACE FUNCTION · DROP FUNCTION IF EXISTS · COMMENT.
--
-- ── THE RULING (specs DECISION_LOG) ─────────────────────────────────────────────────────────────────────────────────
--   9 Dec 2026, "BOOKING FEE — ALL NINE RECOMMENDATIONS APPROVED" (7): "A booking a verified shop brings is always free,
--   every time. Unverified shops still pay. The rate does not change, only who is free."
--   24 Dec 2026, the owner's "Build both" to two choices put in plain words: an event made for someone else is free too
--   when a verified shop brings it. Tickets, promotions, the launch offer and the every-Nth fee stay "For you" only.
--
-- ── WHAT CHANGES ────────────────────────────────────────────────────────────────────────────────────────────────────
--   1 · booking_fee_shop_brought_the_account(shop, event) — the shipped arm (1) as its own function, without the
--       12-month window (16 Nov). A client the verified shop brought onto Setnayan books that shop free, with no end.
--   2 · booking_fee_attribution_for — that arm, and the import arm no longer asks for the event's ONE free slot
--       (16 Nov): every verified shop that brings the couple is an import. Everything else is 20271356623783 verbatim.
--   3 · booking_fee_import_is_free(shop, event) — whether an 'import' waives the fee: a For-you event (23 Nov), or a
--       verified shop brought the client. The couple's own invite that CREATED a shop is an 'import' nobody's shop
--       brought, so it keeps needing a For-you event.
--   4 · booking_fee_open_lock_charge — the import arm asks (3). Everything else is 20271370485360 verbatim (⟵ 24 DEC).
--
-- ── WHAT DOES NOT ───────────────────────────────────────────────────────────────────────────────────────────────────
--   An unverified shop pays, and an import made BEFORE the shop was verified pays (20 Nov). A couple who found the shop
--   on Setnayan first pays, on that event and on every repeat (HOLE 3). A booking nobody brought pays. No rate, minimum
--   or top moves. No ledger row or charge is rewritten: a booking already made keeps the answer it was frozen with.
--   `platform_settings.booking_fee_new_client_free_months` and the slot table stay as history; the fee stops asking them.
--   The two functions that held the limits (`booking_fee_is_first_import`, `booking_fee_new_client_window_covers`) have
--   no caller left and are dropped (step 5).

BEGIN;

SET LOCAL lock_timeout = '5s';

-- ── 1 · The client this verified shop brought onto Setnayan ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_shop_brought_the_account(
  p_vendor_profile_id UUID,
  p_event_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH vs AS (
    SELECT public.booking_fee_shop_verified_since(p_vendor_profile_id) AS since
  ),
  couple_events AS (
    SELECT DISTINCT mo.event_id
      FROM public.event_members me
      JOIN public.event_members mo
        ON mo.user_id = me.user_id
       AND mo.member_type = 'couple'
     WHERE me.event_id = p_event_id
       AND me.member_type = 'couple'
  )
  SELECT EXISTS (
    SELECT 1
      FROM couple_events ce
     WHERE public.booking_fee_import_created_account(p_vendor_profile_id, ce.event_id)
       AND public.booking_fee_import_at(p_vendor_profile_id, ce.event_id) >= (SELECT since FROM vs)
       AND public.booking_fee_attribution_for_event(p_vendor_profile_id, ce.event_id) = 'import'
  );
$$;
COMMENT ON FUNCTION public.booking_fee_shop_brought_the_account(UUID, UUID) IS
  'True when this shop, already verified, brought this event''s couple onto Setnayan (any of their events). They book '
  'this shop free with no end date. Owner 9 Dec 2026 #7. False for an unverified shop.';
REVOKE ALL ON FUNCTION public.booking_fee_shop_brought_the_account(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_shop_brought_the_account(UUID, UUID) TO service_role;

-- ── 2 · Who brought the client ──────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_attribution_for(
  p_vendor_profile_id UUID,
  p_event_id UUID
)
RETURNS TEXT
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH vs AS (
    SELECT public.booking_fee_shop_verified_since(p_vendor_profile_id) AS since
  )
  SELECT CASE
    -- No booking with this shop on the event (no marketplace row, no linked row, no record matched to it) and no chat
    -- started from a Setnayan surface:
    -- there is nothing to bill, so nothing is attributed — answer 3 charges bookings, not the absence of one.
    WHEN NOT EXISTS (
      SELECT 1
        FROM public.event_vendors ev
        LEFT JOIN public.event_manual_vendors emv ON emv.manual_vendor_id = ev.manual_vendor_id
       WHERE ev.event_id = p_event_id
         AND (ev.marketplace_vendor_id = p_vendor_profile_id
              OR ev.linked_vendor_profile_id = p_vendor_profile_id
              OR emv.leak_match_vendor_profile_id = p_vendor_profile_id)
    ) AND NOT EXISTS (
      SELECT 1 FROM public.chat_threads t
       WHERE t.event_id = p_event_id AND t.vendor_profile_id = p_vendor_profile_id
         AND public.booking_fee_is_sourced_surface(t.inquiry_source)
    ) THEN 'import'
    -- 1abf35b (2), FIRST: the couple's own Find invite that CREATED the shop books free. Such a shop is unverified by
    -- construction, so this must run before the unverified gate below (the later, more specific ruling).
    WHEN public.booking_fee_couple_invite_shop(p_vendor_profile_id, p_event_id) = 'new' THEN 'import'
    -- (0) 99b6ab50: every booking an unverified shop gets pays the flat 5% fee.
    WHEN (SELECT since FROM vs) IS NULL THEN 'sourced'
    -- (1) The shop, already verified, brought this client onto Setnayan: free with this shop on every event of that
    --     client, with no end date (⟵ 24 DEC: the 12-month window is gone).
    WHEN public.booking_fee_shop_brought_the_account(p_vendor_profile_id, p_event_id) THEN 'import'
    -- (4) A Setnayan fact on this event.
    WHEN public.booking_fee_attribution_for_event(p_vendor_profile_id, p_event_id) = 'sourced' THEN 'sourced'
    -- HOLE 3 (LOCKED §3, every repeat of a SOURCED CLIENT): the same couple, found for this shop BY SETNAYAN on an
    -- event first touched no later. Read from that event's Setnayan facts only (booking_fee_attribution_for_event),
    -- never its frozen ledger stamp: since these rulings a 'sourced' stamp also means "an unverified shop" (99b6ab50) or
    -- "nothing imported" (answer 3) — a booking that paid, not a client Setnayan found — and carrying it would bill the
    -- couple's next event even where the shop is that event's free first import (Opus money review, 2026-11-18).
    WHEN EXISTS (
      SELECT 1
        FROM public.event_members me
        JOIN public.event_members mo
          ON mo.user_id = me.user_id
         AND mo.member_type = 'couple'
         AND mo.event_id <> p_event_id
       WHERE me.event_id = p_event_id
         AND me.member_type = 'couple'
         AND public.booking_fee_first_contact_at(p_vendor_profile_id, mo.event_id)
               <= COALESCE(public.booking_fee_first_contact_at(p_vendor_profile_id, p_event_id), 'infinity'::timestamptz)
         AND public.booking_fee_attribution_for_event(p_vendor_profile_id, mo.event_id) = 'sourced'
    ) THEN 'sourced'
    -- 1abf35b (2): the couple's own Find invite claimed by a shop that already existed pays the normal fee.
    WHEN public.booking_fee_couple_invite_shop(p_vendor_profile_id, p_event_id) = 'existing' THEN 'sourced'
    -- (2)/(3) The supplier brought this booking, after it was verified: free, every time (⟵ 24 DEC: the event's one free
    -- import slot no longer decides — every verified shop that brings the couple books them free).
    WHEN public.booking_fee_import_at(p_vendor_profile_id, p_event_id) IS NOT NULL THEN
      CASE WHEN public.booking_fee_import_at(p_vendor_profile_id, p_event_id) >= (SELECT since FROM vs)
           THEN 'import' ELSE 'sourced' END
    -- Owner 2026-11-16 (answer 3, closes the coordinator loophole on this door too): a booking with nothing imported is
    -- not free just because Setnayan recorded no fact — a couple typing in a verified shop a coordinator named pays.
    ELSE 'sourced'
  END;
$$;

COMMENT ON FUNCTION public.booking_fee_attribution_for(UUID, UUID) IS
  'sourced | import for a (vendor, event). IMPORT: the couple''s own Find invite created the shop; a verified shop '
  'brought the client onto Setnayan (booking_fee_shop_brought_the_account, no end date); a verified shop brought this '
  'booking, after it was verified (owner 9 Dec 2026 #7, "always free, every time"). Everything else is sourced: an '
  'unverified shop, a Setnayan fact first, the same couple found by Setnayan earlier (HOLE 3), an existing shop claiming '
  'the couple''s invite, and a booking nobody brought. Whether an import waives the fee: booking_fee_import_is_free. '
  'Bookings already made keep the attribution frozen in booking_fee_ledger.';
REVOKE ALL ON FUNCTION public.booking_fee_attribution_for(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_attribution_for(UUID, UUID) TO service_role;

-- ── 3 · Whether an import is free ───────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_import_is_free(
  p_vendor_profile_id UUID,
  p_event_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT public.booking_fee_event_is_for_you(p_event_id)
      OR COALESCE(public.booking_fee_import_at(p_vendor_profile_id, p_event_id)
                    >= public.booking_fee_shop_verified_since(p_vendor_profile_id), FALSE)
      OR public.booking_fee_shop_brought_the_account(p_vendor_profile_id, p_event_id);
$$;
COMMENT ON FUNCTION public.booking_fee_import_is_free(UUID, UUID) IS
  'For a booking whose attribution is ''import'': is its fee waived? Yes on a For-you event, and yes on ANY event when a '
  'verified shop brought the client (owner 9 Dec 2026 #7 + 24 Dec). Read by booking_fee_open_lock_charge and by '
  'lib/booking-fee-disclosure.server.ts, so the words and the bill ask one function.';
REVOKE ALL ON FUNCTION public.booking_fee_import_is_free(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_import_is_free(UUID, UUID) TO service_role;

-- ── 4 · The charge ──────────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_open_lock_charge(p_event_vendor_id uuid, p_schedule_version text DEFAULT '2026-07-25-taper5-1-over-100k'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ev          RECORD;
  v_ledger      RECORD;
  v_existing    RECORD;
  v_ordinal     INTEGER;
  v_is_free     BOOLEAN;
  v_fee         BIGINT;
  v_charge_amount BIGINT;
  v_status      TEXT;
  v_attribution TEXT;
  v_charge_id   UUID;
  v_launch_no   INTEGER;
  v_credits     INTEGER;
  v_badge       UUID;
  v_gift_on     BOOLEAN;
  v_stamp       RECORD;
  v_gift_credits INTEGER;
  v_gift_grant  UUID;
  v_business    TEXT;
  v_withheld    TEXT;
  v_lock_id     UUID;
  v_platform_no BIGINT;   -- ⟵ 20 NOV: this booking's place among Setnayan's fee bookings
  v_platform_free BOOLEAN := FALSE;  -- ⟵ 20 NOV: the every-Nth waiver
  v_for_you     BOOLEAN := FALSE;  -- ⟵ 23 NOV: the event is "For you" — the only kind a free path may waive
  v_import_free BOOLEAN := FALSE;  -- ⟵ 24 DEC: this import is free (brought by a verified shop, or a For-you event)
  v_test_run    BOOLEAN := FALSE;  -- ⟵ 30 NOV: every couple and the shop's owner are test accounts — no fee at all
BEGIN
  SELECT ev.marketplace_vendor_id AS vpid,
         ev.event_id,
         ev.status,
         ev.package_role,
         GREATEST(
           COALESCE(round((
             COALESCE(ev.total_cost_php, 0)
             + COALESCE((SELECT SUM(li.amount_php)
                           FROM public.event_vendor_line_items li
                          WHERE li.vendor_id = ev.vendor_id
                            AND li.is_change_delta), 0)
           ) * 100)::BIGINT, 0),
           0
         ) AS amount_centavos
    INTO v_ev
    FROM public.event_vendors ev
    WHERE ev.vendor_id = p_event_vendor_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('skipped', 'not_found');
  END IF;

  IF v_ev.package_role = 'covered' THEN
    RETURN jsonb_build_object('skipped', 'covered_row_no_fee');
  END IF;

  IF v_ev.vpid IS NULL THEN
    RETURN jsonb_build_object('skipped', 'not_verified_vendor');
  END IF;
  IF v_ev.status NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete') THEN
    RETURN jsonb_build_object('skipped', 'not_contracted');
  END IF;

  v_attribution := public.booking_fee_attribution_for(v_ev.vpid, v_ev.event_id);
  -- ⟵ 23 NOV (owner, DECISION_LOG "Free booking fee only on 'For you' events, locked once a supplier joins"): every
  -- free path below — the import, the launch offer, a free-fee window, the every-Nth booking fee, a free booking fee
  -- ticket — waives a fee ONLY when the account that made the event is its celebrant. Anything else (someone else, a
  -- business, a memorial, or an event that never recorded the answer) pays. A waiver already granted is never taken
  -- back: the reuse checks return a live waived charge, and a ledger place frozen free or in the launch offer keeps it.
  -- The attribution itself stays honest ('import' is still 'import'): other readers (proof, reviews) ask it who
  -- brought the client, not whether the fee is waived.
  -- ⟵ 24 DEC (owner 9 Dec #7 "always free, every time"; 24 Dec "Build both"): the IMPORT path no longer needs a For-you
  -- event when the verified shop brought the client. Every other free path still does.
  v_for_you := public.booking_fee_event_is_for_you(v_ev.event_id);
  v_import_free := public.booking_fee_import_is_free(v_ev.vpid, v_ev.event_id);
  -- ⟵ 30 NOV (owner: "yes waive all fees on test run"): the ONE rule, public.booking_fee_is_test_run.
  v_test_run := public.booking_fee_is_test_run(v_ev.event_id, v_ev.vpid);

  BEGIN
    FOR v_lock_id IN
      SELECT s.id FROM (
        SELECT v_ev.vpid AS id
        UNION
        SELECT m.other_vendor_profile_id FROM public.booking_fee_business_matches(ARRAY[v_ev.vpid]) m
      ) s
      ORDER BY s.id
    LOOP
      PERFORM pg_advisory_xact_lock(hashtextextended(v_lock_id::text, 0));
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(v_ev.vpid::text, 0));
  END;

  INSERT INTO public.booking_fee_ledger
    (vendor_profile_id, event_id, source, attribution, attribution_frozen_at,
     highest_declared_centavos)
  VALUES
    (v_ev.vpid, v_ev.event_id, 'lock', v_attribution, NOW(), v_ev.amount_centavos)
  ON CONFLICT (vendor_profile_id, event_id) DO UPDATE
    SET highest_declared_centavos =
          GREATEST(COALESCE(public.booking_fee_ledger.highest_declared_centavos, 0),
                   EXCLUDED.highest_declared_centavos),
        source = 'lock',
        updated_at = NOW()
  RETURNING * INTO v_ledger;

  -- ⟵ 30 NOV · A TEST RUN CARRIES NO FEE. Every couple on the event and the shop's owner are test accounts
  -- (users.is_test_account OR users.is_internal). It gets the ₱0 waived_import charge, settled the instant it is made,
  -- so the booking is fully booked on both sides at once. It sits above every other arm: a test run takes no launch
  -- place, no free-five place, no place in Setnayan's count and no ticket. A live charge already made is reused as it is.
  IF v_test_run THEN
    SELECT charge_id, status, amount_charged_centavos, computed_fee_centavos INTO v_existing
      FROM public.booking_fee_charges
      WHERE event_vendor_id = p_event_vendor_id
        AND status IN ('pending', 'paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch')
      LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'charge_id', v_existing.charge_id, 'status', v_existing.status,
        'amount_charged_centavos', v_existing.amount_charged_centavos,
        'computed_fee_centavos', v_existing.computed_fee_centavos,
        'is_free', v_existing.status <> 'pending', 'attribution', v_ledger.attribution,
        'for_you', v_for_you, 'test_run', TRUE, 'reused', TRUE);
    END IF;

    INSERT INTO public.booking_fee_charges
      (ledger_id, proposal_id, event_vendor_id, source, vendor_profile_id, event_id,
       proposal_amount_centavos, computed_fee_centavos, amount_charged_centavos,
       schedule_version, status)
    VALUES
      (v_ledger.ledger_id, NULL, p_event_vendor_id, 'lock', v_ev.vpid, v_ev.event_id,
       v_ev.amount_centavos, 0, 0, p_schedule_version, 'waived_import')
    RETURNING charge_id INTO v_charge_id;

    RETURN jsonb_build_object(
      'charge_id', v_charge_id, 'status', 'waived_import',
      'amount_charged_centavos', 0, 'computed_fee_centavos', 0,
      'is_free', TRUE, 'attribution', v_ledger.attribution, 'for_you', v_for_you,
      'test_run', TRUE, 'reused', FALSE);
  END IF;

  IF v_ledger.attribution = 'import' AND v_import_free THEN   -- ⟵ 24 DEC: whoever the event is for
    SELECT charge_id, status INTO v_existing
      FROM public.booking_fee_charges
      WHERE event_vendor_id = p_event_vendor_id
        AND status IN ('pending', 'paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch')
      LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'charge_id', v_existing.charge_id, 'status', v_existing.status,
        'amount_charged_centavos', 0, 'computed_fee_centavos', 0,
        'is_free', TRUE, 'attribution', 'import', 'for_you', v_for_you, 'reused', TRUE);
    END IF;

    INSERT INTO public.booking_fee_charges
      (ledger_id, proposal_id, event_vendor_id, source, vendor_profile_id, event_id,
       proposal_amount_centavos, computed_fee_centavos, amount_charged_centavos,
       schedule_version, status)
    VALUES
      (v_ledger.ledger_id, NULL, p_event_vendor_id, 'lock', v_ev.vpid, v_ev.event_id,
       v_ev.amount_centavos, 0, 0, p_schedule_version, 'waived_import')
    RETURNING charge_id INTO v_charge_id;

    RETURN jsonb_build_object(
      'charge_id', v_charge_id, 'status', 'waived_import',
      'amount_charged_centavos', 0, 'computed_fee_centavos', 0,
      'is_free', TRUE, 'attribution', 'import', 'for_you', v_for_you, 'reused', FALSE);
  END IF;

  -- THE LAUNCH OFFER (unchanged): the first N sourced bookings on the platform carry no fee.
  IF v_ledger.booking_ordinal IS NULL THEN
    SELECT charge_id, status, amount_charged_centavos, computed_fee_centavos
      INTO v_existing
      FROM public.booking_fee_charges
      WHERE event_vendor_id = p_event_vendor_id
        AND status IN ('pending', 'paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch')
      LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'charge_id', v_existing.charge_id, 'status', v_existing.status,
        'amount_charged_centavos', v_existing.amount_charged_centavos,
        'computed_fee_centavos', v_existing.computed_fee_centavos,
        'booking_ordinal', NULL, 'is_free', v_existing.status <> 'pending',
        'launch_offer_number', v_ledger.launch_offer_number,
        'attribution', v_ledger.attribution, 'for_you', v_for_you, 'reused', true);
    END IF;

    IF v_ledger.launch_offer THEN
      v_launch_no := v_ledger.launch_offer_number;      -- a launch place already held is never taken back
    ELSIF v_for_you THEN                                -- ⟵ 23 NOV: a new launch place only for a For-you event
      v_launch_no := public.booking_fee_launch_offer_take(v_ledger.ledger_id);
    ELSE
      v_launch_no := NULL;
    END IF;

    IF v_launch_no IS NOT NULL THEN
      v_fee := public.booking_fee_centavos_for(v_ev.amount_centavos, v_ev.vpid);   -- ⟵ 20 NOV: this shop's schedule
      INSERT INTO public.booking_fee_charges
        (ledger_id, proposal_id, event_vendor_id, source, vendor_profile_id, event_id,
         proposal_amount_centavos, computed_fee_centavos, amount_charged_centavos,
         schedule_version, status)
      VALUES
        (v_ledger.ledger_id, NULL, p_event_vendor_id, 'lock', v_ev.vpid, v_ev.event_id,
         v_ev.amount_centavos, v_fee, 0, p_schedule_version, 'waived_launch')
      RETURNING charge_id INTO v_charge_id;

      SELECT s.launch_offer_papic_credits INTO v_credits
        FROM public.platform_settings s WHERE s.id = 1;
      IF COALESCE(v_credits, 0) > 0 AND v_ev.event_id IS NOT NULL THEN
        INSERT INTO public.vendor_papic_portfolio_credit_grants
          (vendor_profile_id, event_id, credits, source, booking_fee_charge_id, note)
        VALUES
          (v_ev.vpid, v_ev.event_id, v_credits, 'launch_offer', v_charge_id,
           'Launch offer — booking ' || v_launch_no)
        ON CONFLICT (booking_fee_charge_id, source) WHERE booking_fee_charge_id IS NOT NULL
        DO NOTHING;
      END IF;

      RETURN jsonb_build_object(
        'charge_id', v_charge_id, 'status', 'waived_launch',
        'amount_charged_centavos', 0, 'computed_fee_centavos', v_fee,
        'booking_ordinal', NULL, 'is_free', TRUE,
        'launch_offer_number', v_launch_no, 'papic_credits', COALESCE(v_credits, 0),
        'attribution', v_ledger.attribution, 'for_you', v_for_you, 'reused', false);
    END IF;
  END IF;

  IF v_ledger.booking_ordinal IS NULL THEN
    SELECT count(*) INTO v_ordinal
      FROM public.booking_fee_ledger l2
      WHERE l2.vendor_profile_id = v_ev.vpid
        AND l2.source = 'lock'
        AND l2.attribution = 'sourced'
        AND NOT l2.launch_offer
        AND (l2.created_at, l2.ledger_id) <= (v_ledger.created_at, v_ledger.ledger_id);
    v_ordinal := GREATEST(v_ordinal, 1);
    -- ⟵ 20 NOV: the limit is now 0, so no booking that takes its place now is free. The arm stays so the one home of
    -- the number keeps deciding it.
    v_is_free := v_for_you AND v_ordinal <= public.booking_fee_free_booking_limit();   -- ⟵ 23 NOV
    IF v_is_free THEN
      v_business := public.booking_fee_business_free_standing(v_ev.vpid);
      IF v_business IS DISTINCT FROM 'available' THEN
        v_is_free := FALSE;
        v_withheld := CASE WHEN v_business = 'used_by_business'
                           THEN 'business_already_used'
                           ELSE 'business_check_unreadable' END;
      END IF;
    END IF;
    UPDATE public.booking_fee_ledger
      SET booking_ordinal = v_ordinal, is_free_booking = v_is_free,
          free_booking_withheld_reason = v_withheld,
          updated_at = NOW()
      WHERE ledger_id = v_ledger.ledger_id;
  ELSE
    -- A waiver already granted stays granted (frozen, never re-derived).
    v_ordinal := v_ledger.booking_ordinal;
    v_is_free := v_ledger.is_free_booking;
    v_withheld := v_ledger.free_booking_withheld_reason;
  END IF;

  SELECT charge_id, status, amount_charged_centavos, computed_fee_centavos,
         platform_fee_number, free_by_platform_count            -- ⟵ 20 NOV
    INTO v_existing
    FROM public.booking_fee_charges
    WHERE event_vendor_id = p_event_vendor_id
      AND status IN ('pending', 'paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch')
    LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'charge_id', v_existing.charge_id, 'status', v_existing.status,
      'amount_charged_centavos', v_existing.amount_charged_centavos,
      'computed_fee_centavos', v_existing.computed_fee_centavos,
      'booking_ordinal', v_ordinal, 'is_free', v_is_free,
      'free_withheld', v_withheld,
      'platform_fee_number', v_existing.platform_fee_number,          -- ⟵ 20 NOV
      'free_by_platform_count', v_existing.free_by_platform_count,    -- ⟵ 20 NOV
      'attribution', v_ledger.attribution, 'for_you', v_for_you, 'reused', true);
  END IF;

  v_fee := public.booking_fee_centavos_for(v_ev.amount_centavos, v_ev.vpid);   -- ⟵ 20 NOV: taper or flat, locked

  IF v_is_free THEN
    v_status := 'waived_free5';
    v_charge_amount := 0;
  ELSIF v_fee <= 0 THEN
    v_status := 'paid';
    v_charge_amount := 0;
  ELSIF v_for_you AND public.booking_fee_free_window_active() THEN   -- ⟵ 23 NOV
    v_status := 'waived_promo';
    v_charge_amount := 0;
  ELSE
    -- ⟵ 20 NOV · THE BOOKING CARRIES A FEE: it takes its place among every fee booking on Setnayan. Every Nth is free
    -- (owner: "every 100,000th booking fee", "All of Setnayan"). It sits ABOVE the badge ticket on purpose: a booking
    -- Setnayan waives has no fee for a ticket to pay, so the shop keeps its ticket for the next one.
    v_platform_no := public.booking_fee_take_platform_number();
    -- ⟵ 23 NOV: a booking on an event made for someone else still takes its place in Setnayan's count (it carries a
    -- fee), but the Nth number never waives it.
    v_platform_free := v_for_you AND public.booking_fee_platform_number_is_free(v_platform_no);
    IF v_platform_free THEN
      v_status := 'paid';
      v_charge_amount := 0;
    ELSE
      -- The free booking fee ticket (badge reward), auto-claimed: the shop's OLDEST unused one pays this fee. No
      -- choice, no redeem — owner 2026-11-20 "auto claimed on your next event booking" (unchanged code).
      -- ⟵ 23 NOV: only on a For-you event. Otherwise the shop keeps its ticket for a booking it may pay.
      IF v_for_you THEN
        SELECT r.reward_id INTO v_badge
          FROM public.shop_badge_rewards r
         WHERE r.vendor_profile_id = v_ev.vpid
           AND r.reward_kind = 'fee_waiver'
           AND r.revoked_at IS NULL
           AND r.used_on_charge_id IS NULL
         ORDER BY r.granted_at, r.reward_id
         LIMIT 1
         FOR UPDATE;
      END IF;
      IF v_badge IS NOT NULL THEN
        v_status := 'paid';
        v_charge_amount := 0;
      ELSE
        v_status := 'pending';
        v_charge_amount := v_fee;
      END IF;
    END IF;
  END IF;

  INSERT INTO public.booking_fee_charges
    (ledger_id, proposal_id, event_vendor_id, source, vendor_profile_id, event_id,
     proposal_amount_centavos, computed_fee_centavos, amount_charged_centavos,
     schedule_version, status, paid_at, expires_at, badge_reward_id,
     platform_fee_number, free_by_platform_count)                       -- ⟵ 20 NOV
  VALUES
    (v_ledger.ledger_id, NULL, p_event_vendor_id, 'lock', v_ev.vpid, v_ev.event_id,
     v_ev.amount_centavos, v_fee, v_charge_amount, p_schedule_version, v_status,
     CASE WHEN v_status = 'paid' THEN NOW() ELSE NULL END,
     CASE WHEN v_status = 'pending' THEN NOW() + INTERVAL '7 days' ELSE NULL END,
     v_badge,
     v_platform_no, v_platform_free)                                    -- ⟵ 20 NOV
  RETURNING charge_id INTO v_charge_id;

  IF v_badge IS NOT NULL THEN
    UPDATE public.shop_badge_rewards
       SET used_on_charge_id = v_charge_id, used_at = NOW(),
           returned_at = NULL, returned_from_charge_id = NULL
     WHERE reward_id = v_badge;

    SELECT c.setnayan_gift_offered INTO v_gift_on
      FROM public.booking_fee_charges c WHERE c.charge_id = v_charge_id;
    IF COALESCE(v_gift_on, FALSE) AND v_ev.event_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
           FROM public.shop_badge_rewards r2
           JOIN public.papic_event_point_grants g2 ON g2.grant_id = r2.setnayan_gift_grant_id
          WHERE r2.vendor_profile_id = v_ev.vpid
            AND g2.event_id = v_ev.event_id
       ) THEN
      SELECT ev.setnayan_gift_locked_at, ev.setnayan_gift_credits_at_lock
        INTO v_stamp
        FROM public.event_vendors ev
       WHERE ev.vendor_id = p_event_vendor_id;
      IF v_stamp.setnayan_gift_locked_at IS NOT NULL
         AND COALESCE(v_stamp.setnayan_gift_credits_at_lock, 0) > 0 THEN
        v_gift_credits := v_stamp.setnayan_gift_credits_at_lock;
      ELSE
        SELECT g.credits INTO v_gift_credits
          FROM public.setnayan_gift_for_fee(v_fee, v_ev.vpid) g;
      END IF;
      IF COALESCE(v_gift_credits, 0) > 0 THEN
        INSERT INTO public.papic_event_point_grants (event_id, points, source, note)
        VALUES (v_ev.event_id, v_gift_credits, 'comp',
                'Setnayan gift · ' || v_gift_credits
                  || ' photos · your supplier''s free booking fee (badge reward)')
        RETURNING grant_id INTO v_gift_grant;
        UPDATE public.shop_badge_rewards
           SET setnayan_gift_credits = v_gift_credits, setnayan_gift_grant_id = v_gift_grant
         WHERE reward_id = v_badge;
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'charge_id', v_charge_id, 'status', v_status,
    'amount_charged_centavos', v_charge_amount, 'computed_fee_centavos', v_fee,
    'booking_ordinal', v_ordinal, 'is_free', v_is_free,
    'badge_reward_id', v_badge,
    'free_withheld', v_withheld,
    'platform_fee_number', v_platform_no,          -- ⟵ 20 NOV
    'free_by_platform_count', v_platform_free,     -- ⟵ 20 NOV
    'attribution', v_ledger.attribution, 'for_you', v_for_you, 'reused', false);
END;
$function$;

REVOKE ALL ON FUNCTION public.booking_fee_open_lock_charge(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_open_lock_charge(UUID, TEXT) TO service_role;

-- ── 5 · The two retired limits ──────────────────────────────────────────────────────────────────────────────────────
DROP FUNCTION IF EXISTS public.booking_fee_is_first_import(UUID, UUID);
DROP FUNCTION IF EXISTS public.booking_fee_new_client_window_covers(TIMESTAMPTZ, TIMESTAMPTZ);

COMMENT ON COLUMN public.platform_settings.booking_fee_new_client_free_months IS
  'RETIRED 24 Dec 2026 (owner 9 Dec #7): a client a verified shop brings books that shop free with no end date, so no '
  'fee rule reads this number any more. Kept for the history of charges made before.';

COMMIT;
