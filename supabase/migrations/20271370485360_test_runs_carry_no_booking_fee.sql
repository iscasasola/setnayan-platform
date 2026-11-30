-- test_runs_carry_no_booking_fee
-- Created via `pnpm migration:new`. Idempotent: ADD COLUMN IF NOT EXISTS · CREATE OR REPLACE FUNCTION · the flag is set
-- only where it is still false · the backfill touches only charges still 'pending'.
--
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- A TEST RUN CARRIES NO BOOKING FEE (owner 30 Nov 2026, verbatim: "yes waive all fees on test run"; controller ruling
-- the same day: option A, a separate admin-only flag, never the email domain).
--
-- Every end-to-end test between the owner's test accounts used to bill the test shop a booking fee. Until it was paid
-- the couple saw the supplier as "not finished confirming" and could not record payments. Test fees have had to be
-- deleted by one-off migrations twice (20271348457307, 20271349476485).
--
-- ── FIND IT FIRST (RULE 0) ─────────────────────────────────────────────────────────────────────────────────────────
--   exists  · users.is_internal. But on prod ONLY the owner's own account is internal; testnayan1–5 are all FALSE, on
--             purpose: is_internal opens every SKU gate, and those five exist to test the paywalls (WHAT_IS_LEFT.md).
--             So is_internal cannot be the test marker, and flipping it on them would break what they are for.
--           · The ₱0 settled charge: 'waived_import' (computed fee 0, no order, no receipt). It is in every settled
--             list already (FEE_SETTLED_STATUSES, the reuse lists in both mint RPCs, vendor_hold_date_on_fee_settled),
--             and booking_fee_rederive_lock_fee answers 'import_noop' for it, so an amendment never bills it later.
--   missing · a marker for a test account that bills no fee.
--   delta   · ONE column, users.is_test_account (admin-only, it means "no booking fee" and nothing else), ONE rule,
--             public.booking_fee_is_test_run(event, shop), asked by BOTH functions that make a booking fee charge.
--
-- ── WHAT CHANGES ────────────────────────────────────────────────────────────────────────────────────────────────────
--   1 · users.is_test_account BOOLEAN NOT NULL DEFAULT FALSE.
--   2 · guard_users_privilege_columns (VERBATIM from 20271344061337 + two lines): `authenticated` holds a table-level
--       UPDATE on users, so this trigger is the only thing between a person and their own row. It now pins
--       is_test_account like is_internal: forced FALSE on a self-INSERT, kept at OLD on a self-UPDATE. Only a
--       privileged caller (migration, service role, an admin session) can set it.
--   3 · The five test accounts are flagged by EXACT email. Anything but 5 matches (or 0 on an empty database: the
--       PGlite replay, a fresh branch) rolls the whole migration back.
--   4 · public.booking_fee_is_test_run(event, shop): TRUE only when the event has at least one couple, EVERY couple on
--       it (event_members, member_type 'couple', the roster event_couple_key reads) is a test or internal account,
--       AND the shop's owner is too. A couple member with no account, or one real account anywhere, answers FALSE:
--       the rule fails toward billing. A team member who books does not matter: the shop's owner decides.
--       TS twin: apps/web/lib/booking-fee-test-run.ts `isTestRunBooking`.
--   5 · booking_fee_open_lock_charge (VERBATIM from 20271360986087 + the test-run arm, marked ⟵ 30 NOV): a test run
--       gets the ₱0 waived_import charge before any other arm.
--   6 · booking_fee_open_charge (VERBATIM from 20271240512825 + the test-run arm, marked ⟵ 30 NOV): the dormant
--       proposal-send fee. Nothing calls it today; it makes charges, so it asks the same rule.
--       apps/web/tests/db/test-runs-carry-no-booking-fee.db.test.ts fails if any function that inserts a
--       booking_fee_charges row does not call booking_fee_is_test_run.
--   6b · booking_fee_rederive_lock_fee (VERBATIM from 20271356196197 + one early return, marked ⟵ 30 NOV): an
--       amendment never tops up a test run.
--   7 · BACKFILL: every still-'pending' charge on a test run becomes the ₱0 waived_import charge. Its open bill is
--       cancelled and its pending payment rejected through booking_fee_upsert_vendor_order (the one function that
--       closes a bill whose charge is no longer owed), and the date is held through vendor_hold_date_on_fee_settled,
--       as the mint does for any charge settled at birth.
--
-- ── MEASURED ON PROD, 30 Nov 2026 (SELECT only) ─────────────────────────────────────────────────────────────────────
--   users matching the five test emails: 5 (all is_internal = FALSE). users with is_internal = TRUE: 1 (the owner).
--   booking_fee_charges on prod: 1 in all. It is the target:
--     event test-w1-date-rule-off (couple testnayan3), shop testnayanw1lights (owner testnayan4), kind primary,
--     status pending, ₱500 due 7 Dec; its bill S89O-BVHTPRHD66 is 'submitted' with 1 pending payment.
--   So this backfill changes 1 charge, cancels 1 order and rejects 1 payment. Found by the rule, never by an id.
--   Prod function bodies checked by md5 against the files copied here (all four match).
--
-- ⛔ NEVER RUN BY HAND. It reaches prod only through merge → deploy-prod db push. DO-NOT-AUTO-MERGE.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

-- A busy users table must not hold the deploy: give up after 5 s rather than queue behind it.
SET LOCAL lock_timeout = '5s';

-- ── 1 · The flag ────────────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS is_test_account BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.users.is_test_account IS
  'A test account (owner 30 Nov 2026, "yes waive all fees on test run"). It means ONE thing: a booking where every '
  'couple and the shop''s owner are test (or internal) accounts carries no booking fee (public.booking_fee_is_test_run). '
  'It opens NO paywall and changes nothing else; is_internal is a different column. Only an admin or a migration can set '
  'it: guard_users_privilege_columns pins it for everyone else. Migration 20271370485360.';

-- ── 2 · The guard learns it ─────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.guard_users_privilege_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_role      TEXT := auth.role();  -- NULL under a direct/superuser connection
  privileged  BOOLEAN;
BEGIN
  privileged := (v_role IS NULL)                 -- migration / superuser / direct DB
             OR (v_role = 'service_role')        -- elevated admin client
             OR (current_user NOT IN ('authenticated', 'anon'))
             OR public.is_admin();               -- authenticated admin session

  IF privileged THEN
    RETURN NEW;
  END IF;

  -- ⛔ DO NOT DROP THIS BRANCH WHEN YOU CREATE OR REPLACE THIS FUNCTION.
  -- The trigger is BEFORE INSERT OR UPDATE (migration 20271132891176), because
  -- DELETE-then-INSERT was a complete bypass of the UPDATE branch below and
  -- yielded is_admin() = true. On INSERT there is no OLD row, so the UPDATE
  -- branch's `NEW.x := OLD.x` writes NULL into a NOT NULL column and refuses
  -- EVERY insert. Both halves are load-bearing — one is a privilege
  -- escalation, the other is a crash. This migration lost both once.
  IF TG_OP = 'INSERT' THEN
    NEW.is_internal    := FALSE;
    NEW.is_team_member := FALSE;
    -- ⟵ 30 NOV (20271370485360): nor mark itself a test account, which bills no booking fee.
    NEW.is_test_account := FALSE;
    -- A self-inserted row may not arrive carrying its own consent record.
    -- Both NULL together satisfies users_terms_agreement_ck.
    NEW.terms_accepted_at := NULL;
    NEW.terms_version     := NULL;
    -- 2026-11-13: nor its own suspension (all three NULL satisfies users_suspension_shape_ck).
    NEW.suspended_at     := NULL;
    NEW.suspended_until  := NULL;
    NEW.suspended_reason := NULL;
    IF NEW.account_type = 'admin' THEN
      NEW.account_type := 'customer';
    END IF;
    RETURN NEW;
  END IF;

  -- Non-privileged caller: neutralize any attempt to change a privilege flag.
  NEW.is_internal    := OLD.is_internal;
  NEW.is_team_member := OLD.is_team_member;
  -- ⟵ 30 NOV (20271370485360): a test account bills no booking fee, so only an admin (or a migration) may set it.
  NEW.is_test_account := OLD.is_test_account;

  -- CTRL-B3 build 2, added 2026-09-22. The clickwrap record is evidence ABOUT
  -- the subject, so the subject must not be able to write it — forward (to
  -- manufacture an agreement) or backward (to erase one). `signUp` writes both
  -- on the service-role client, which is privileged above and passes through.
  NEW.terms_accepted_at := OLD.terms_accepted_at;
  NEW.terms_version     := OLD.terms_version;

  -- 2026-11-13 · ACCOUNT SUSPEND. An admin's decision ABOUT the subject: the
  -- subject may neither lift their own hold nor shorten it.
  NEW.suspended_at     := OLD.suspended_at;
  NEW.suspended_until  := OLD.suspended_until;
  NEW.suspended_reason := OLD.suspended_reason;

  -- account_type: customer <-> vendor are peer identities (open-shop / callback
  -- self-heal them and confer no privilege), so only block ESCALATION to
  -- 'admin' — is_admin() keys off account_type = 'admin'.
  IF NEW.account_type = 'admin' AND OLD.account_type IS DISTINCT FROM 'admin' THEN
    NEW.account_type := OLD.account_type;
  END IF;

  RETURN NEW;
END;
$$;

-- ── 3 · The five test accounts, by exact email ──────────────────────────────────────────────────────────────────────
DO $flag$
DECLARE
  c_emails CONSTANT TEXT[] := ARRAY[
    'testnayan1@test.com', 'testnayan2@test.com', 'testnayan3@test.com', 'testnayan4@test.com', 'testnayan5@test.com'];
  v_found BIGINT;
  v_set   BIGINT;
BEGIN
  SELECT count(*) INTO v_found FROM public.users u WHERE lower(u.email) = ANY (c_emails);
  IF v_found NOT IN (0, 5) THEN
    RAISE EXCEPTION 'test-account flag refused: % users match the five test emails, expected exactly 5', v_found;
  END IF;
  UPDATE public.users u SET is_test_account = TRUE
   WHERE lower(u.email) = ANY (c_emails) AND NOT u.is_test_account;
  SELECT count(*) INTO v_set FROM public.users u WHERE u.is_test_account;
  IF v_set <> v_found THEN
    RAISE EXCEPTION 'test-account flag refused: % accounts carry the flag, expected %', v_set, v_found;
  END IF;
END
$flag$;

-- ── 4 · The one rule ────────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_is_test_run(p_event_id UUID, p_vendor_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
           EXISTS (SELECT 1 FROM public.event_members em
                    WHERE em.event_id = p_event_id AND em.member_type = 'couple')
       AND NOT EXISTS (SELECT 1 FROM public.event_members em
                         LEFT JOIN public.users u ON u.user_id = em.user_id
                        WHERE em.event_id = p_event_id AND em.member_type = 'couple'
                          AND NOT COALESCE(u.is_test_account OR u.is_internal, FALSE))
       AND EXISTS (SELECT 1 FROM public.vendor_profiles vp
                     JOIN public.users o ON o.user_id = vp.user_id
                    WHERE vp.vendor_profile_id = p_vendor_profile_id
                      AND (o.is_test_account OR o.is_internal)),
         FALSE);
$$;
COMMENT ON FUNCTION public.booking_fee_is_test_run(UUID, UUID) IS
  'A test run carries no booking fee (owner 30 Nov 2026). TRUE only when the event has a couple, every couple account '
  'is a test or internal account, and the shop''s owner is too. One real account anywhere ⇒ FALSE (billed as usual). '
  'Asked by every function that makes a booking_fee_charges row. TS twin: lib/booking-fee-test-run.ts isTestRunBooking. '
  'Service role only. Migration 20271370485360.';
REVOKE ALL ON FUNCTION public.booking_fee_is_test_run(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_is_test_run(UUID, UUID) TO service_role;

-- ── 5 · The lock RPC asks it first ──────────────────────────────────────────────────────────────────────────────────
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
  v_for_you := public.booking_fee_event_is_for_you(v_ev.event_id);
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

  IF v_ledger.attribution = 'import' AND v_for_you THEN   -- ⟵ 23 NOV: an import is free only on a For-you event
    SELECT charge_id, status INTO v_existing
      FROM public.booking_fee_charges
      WHERE event_vendor_id = p_event_vendor_id
        AND status IN ('pending', 'paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch')
      LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'charge_id', v_existing.charge_id, 'status', v_existing.status,
        'amount_charged_centavos', 0, 'computed_fee_centavos', 0,
        'is_free', TRUE, 'attribution', 'import', 'for_you', TRUE, 'reused', TRUE);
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
      'is_free', TRUE, 'attribution', 'import', 'for_you', TRUE, 'reused', FALSE);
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

-- ── 6 · The dormant proposal-send fee asks it too ───────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_open_charge(
  p_proposal_id     UUID,
  p_attribution     TEXT DEFAULT 'sourced',
  p_thread_id       UUID DEFAULT NULL,
  p_schedule_version TEXT DEFAULT '2026-07-23-flat2'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_proposal RECORD;
  v_ledger   RECORD;
  v_existing RECORD;
  v_fee            BIGINT;
  v_remaining      BIGINT;
  v_charge_amount  BIGINT;
  v_status         TEXT;
  v_charge_id      UUID;
  v_test_run       BOOLEAN := FALSE;  -- ⟵ 30 NOV: every couple and the shop's owner are test accounts
BEGIN
  SELECT vendor_profile_id, event_id, COALESCE(total_centavos, 0) AS amount
    INTO v_proposal
    FROM public.vendor_proposals
    WHERE proposal_id = p_proposal_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'proposal_not_found';
  END IF;

  -- Upsert the ledger; attribution + freeze stamp only on first insert.
  INSERT INTO public.booking_fee_ledger
    (vendor_profile_id, event_id, attribution, attribution_thread_id,
     attribution_frozen_at, highest_declared_centavos)
  VALUES
    (v_proposal.vendor_profile_id, v_proposal.event_id,
     CASE WHEN p_attribution = 'import' THEN 'import' ELSE 'sourced' END,
     p_thread_id, NOW(), v_proposal.amount)
  ON CONFLICT (vendor_profile_id, event_id) DO UPDATE
    SET highest_declared_centavos =
          GREATEST(COALESCE(public.booking_fee_ledger.highest_declared_centavos, 0),
                   EXCLUDED.highest_declared_centavos),
        updated_at = NOW()
  RETURNING * INTO v_ledger;

  -- ⟵ 30 NOV (owner: "yes waive all fees on test run"): the ONE rule, public.booking_fee_is_test_run.
  v_test_run := public.booking_fee_is_test_run(v_proposal.event_id, v_proposal.vendor_profile_id);

  -- Idempotent: a live charge already exists for this proposal → return it.
  SELECT charge_id, status, amount_charged_centavos, computed_fee_centavos
    INTO v_existing
    FROM public.booking_fee_charges
    WHERE proposal_id = p_proposal_id
      AND status IN ('pending', 'paid', 'waived_import', 'waived_promo')
    LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'charge_id', v_existing.charge_id, 'status', v_existing.status,
      'amount_charged_centavos', v_existing.amount_charged_centavos,
      'computed_fee_centavos', v_existing.computed_fee_centavos,
      'attribution', v_ledger.attribution, 'reused', true);
  END IF;

  v_fee := public.booking_fee_centavos(v_proposal.amount);
  v_remaining := GREATEST(0, 400000 - v_ledger.fee_paid_total_centavos);
  v_charge_amount := LEAST(v_fee, v_remaining);

  IF v_ledger.attribution = 'import' OR v_test_run THEN   -- ⟵ 30 NOV: a test run is never billed
    v_status := 'waived_import';
    v_charge_amount := 0;
  ELSIF v_charge_amount <= 0 THEN
    v_status := 'paid';        -- cap reached or fee 0 → nothing to collect
    v_charge_amount := 0;
  -- ── THE FREE-FEE WINDOW ────────────────────────────────────────────
  -- Sits BELOW the free-5 and the zero-fee arms on purpose. A booking
  -- that is already free stays `waived_free5`: the window must not
  -- silently spend one of a shop's five courtesies during a period when
  -- everything was free anyway. The window only decides bookings that
  -- would otherwise have been billed.
  -- `computed_fee_centavos` still records what the fee WOULD have been,
  -- so the owner can count what a promotion gave away.
  ELSIF public.booking_fee_free_window_active() THEN
    v_status := 'waived_promo';
    v_charge_amount := 0;
  ELSE
    v_status := 'pending';
  END IF;

  INSERT INTO public.booking_fee_charges
    (ledger_id, proposal_id, vendor_profile_id, event_id, proposal_amount_centavos,
     computed_fee_centavos, amount_charged_centavos, schedule_version, status,
     paid_at, expires_at)
  VALUES
    (v_ledger.ledger_id, p_proposal_id, v_proposal.vendor_profile_id, v_proposal.event_id,
     v_proposal.amount, v_fee, v_charge_amount, p_schedule_version, v_status,
     CASE WHEN v_status IN ('paid', 'waived_import', 'waived_promo') THEN NOW() END,
     CASE WHEN v_status = 'pending' THEN NOW() + INTERVAL '7 days' END)
  RETURNING charge_id INTO v_charge_id;

  RETURN jsonb_build_object(
    'charge_id', v_charge_id, 'status', v_status,
    'amount_charged_centavos', v_charge_amount, 'computed_fee_centavos', v_fee,
    'attribution', v_ledger.attribution, 'test_run', v_test_run, 'reused', false);
END;
$$;

REVOKE ALL ON FUNCTION public.booking_fee_open_charge(UUID, TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_open_charge(UUID, TEXT, UUID, TEXT) TO service_role;

-- ── 6b · An amendment never tops up a test run ──────────────────────────────────────────────────────────────────────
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
         fee_basis                                                     -- ⟵ 20 NOV ship review
    INTO v_primary
    FROM public.booking_fee_charges
    WHERE event_vendor_id = p_event_vendor_id AND kind = 'primary'
      AND status IN ('pending', 'paid', 'waived_import', 'waived_free5', 'waived_promo', 'waived_launch')
    ORDER BY created_at
    LIMIT 1;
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
    IF v_primary.amount_charged_centavos = v_new_fee
       AND v_primary.proposal_amount_centavos = v_new_total THEN
      RETURN jsonb_build_object('action', 'pending_noop');
    END IF;

    IF v_new_fee <= 0 THEN
      UPDATE public.booking_fee_charges
        SET amount_charged_centavos = 0, computed_fee_centavos = 0,
            proposal_amount_centavos = v_new_total,
            status = 'paid', paid_at = NOW(), expires_at = NULL, updated_at = NOW()
        WHERE charge_id = v_primary.charge_id;
      PERFORM public.booking_fee_upsert_vendor_order(v_primary.charge_id);
      RETURN jsonb_build_object('action', 'pending_cleared_zero',
        'charge_id', v_primary.charge_id);
    END IF;

    UPDATE public.booking_fee_charges
      SET amount_charged_centavos = v_new_fee, computed_fee_centavos = v_new_fee,
          proposal_amount_centavos = v_new_total, updated_at = NOW()
      WHERE charge_id = v_primary.charge_id;
    PERFORM public.booking_fee_upsert_vendor_order(v_primary.charge_id);
    RETURN jsonb_build_object('action', 'pending_updated',
      'charge_id', v_primary.charge_id, 'amount_charged_centavos', v_new_fee);
  END IF;

  SELECT COALESCE(SUM(amount_charged_centavos), 0) INTO v_paid_total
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

-- ── 7 · Backfill: every unpaid fee on a test run becomes the ₱0 waived charge ───────────────────────────────────────
DO $waive$
DECLARE
  r          RECORD;
  v_n        BIGINT;
  v_stray    TEXT;
  v_left     BIGINT;
BEGIN
  CREATE TEMP TABLE _test_run_fees ON COMMIT DROP AS
  SELECT c.charge_id, c.kind, c.event_id, c.vendor_profile_id
    FROM public.booking_fee_charges c
   WHERE c.status = 'pending'
     AND public.booking_fee_is_test_run(c.event_id, c.vendor_profile_id);
  SELECT count(*) INTO v_n FROM _test_run_fees;

  -- The refusal, by plain joins and not by the rule: a charge whose event has a real couple, no couple at all, or
  -- whose shop is owned by a real account is never touched. Any one rolls the whole migration back.
  SELECT string_agg(t.charge_id::text, ', ') INTO v_stray
    FROM _test_run_fees t
   WHERE NOT EXISTS (SELECT 1 FROM public.event_members m
                      WHERE m.event_id = t.event_id AND m.member_type = 'couple')
      OR EXISTS (SELECT 1 FROM public.event_members m
                   LEFT JOIN public.users u ON u.user_id = m.user_id
                  WHERE m.event_id = t.event_id AND m.member_type = 'couple'
                    AND (u.user_id IS NULL OR NOT (u.is_test_account OR u.is_internal)))
      OR NOT EXISTS (SELECT 1 FROM public.vendor_profiles vp
                       JOIN public.users o ON o.user_id = vp.user_id
                      WHERE vp.vendor_profile_id = t.vendor_profile_id
                        AND (o.is_test_account OR o.is_internal));
  IF v_stray IS NOT NULL THEN
    RAISE EXCEPTION 'test-run waiver refused: these charges involve a real account: %', v_stray;
  END IF;

  UPDATE public.booking_fee_charges c
     SET status = 'waived_import', amount_charged_centavos = 0, computed_fee_centavos = 0,
         expires_at = NULL, updated_at = NOW()
   WHERE c.charge_id IN (SELECT charge_id FROM _test_run_fees);

  FOR r IN SELECT charge_id, kind FROM _test_run_fees ORDER BY charge_id LOOP
    -- The charge is no longer owed: cancel its open bill, reject its pending payment.
    PERFORM public.booking_fee_upsert_vendor_order(r.charge_id);
    -- Settled at the instant it is made, as the mint does: hold the supplier's date (refuses an unsettled booking).
    IF r.kind = 'primary' THEN
      PERFORM public.vendor_hold_date_on_fee_settled(r.charge_id);
    END IF;
  END LOOP;

  -- Postconditions: nothing pending is left on a test run, and no bill for these charges is still open.
  SELECT count(*) INTO v_left FROM public.booking_fee_charges c
   WHERE c.status = 'pending' AND public.booking_fee_is_test_run(c.event_id, c.vendor_profile_id);
  IF v_left <> 0 THEN
    RAISE EXCEPTION 'test-run waiver refused: % pending charges remain on test runs', v_left;
  END IF;
  SELECT count(*) INTO v_left FROM public.orders o
   WHERE o.service_key IN (SELECT 'vendor_booking_fee__' || charge_id::text FROM _test_run_fees)
     AND o.status NOT IN ('paid', 'fulfilled', 'refunded', 'cancelled');
  IF v_left <> 0 THEN
    RAISE EXCEPTION 'test-run waiver refused: % bills for waived test-run charges are still open', v_left;
  END IF;

  RAISE NOTICE 'test runs carry no booking fee: % charges waived', v_n;
END
$waive$;

COMMIT;
