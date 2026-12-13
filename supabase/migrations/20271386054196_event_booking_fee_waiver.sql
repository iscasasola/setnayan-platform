-- event_booking_fee_waiver
-- Created via `pnpm migration:new`. Prefix auto-allocated to sort AFTER every
-- existing migration. KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied):
--   • CREATE TABLE IF NOT EXISTS …   (+ ALTER TABLE … ENABLE ROW LEVEL SECURITY in the SAME migration)
--   • ALTER TABLE … ADD COLUMN IF NOT EXISTS …
--   • CREATE INDEX IF NOT EXISTS …
--   • CREATE OR REPLACE FUNCTION …
--   • DROP POLICY IF EXISTS … ; CREATE POLICY …   (policies have no IF NOT EXISTS)


-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- AN EVENT CAN CARRY NO BOOKING FEE (owner 13 Dec 2026, verbatim, through the controller: "All suppliers for Cale-Ice
-- will have no booking fee for that event.")
--
-- ── FIND IT FIRST (RULE 0) ─────────────────────────────────────────────────────────────────────────────────────────
--   exists  · `public.booking_fee_is_test_run(event, shop)` (20271370485360): the ONE rule every function that makes a
--             booking_fee_charges row asks first. TRUE ⇒ the ₱0 settled `waived_import` charge (no order, no receipt),
--             which is in every settled list, holds the date (`vendor_hold_date_on_fee_settled`) and is never topped up
--             (`booking_fee_rederive_lock_fee` returns early). Its backfill (step 7 there) is the proven way to turn
--             pending charges into that charge and close their bills.
--           · `public.vendor_event_fee_gate_stage_for_shop` (20271383915451): the SQL gate every supplier write and the
--             RLS door `caller_shop_fee_open` ask.
--   missing · a way to say "this event carries no fee" for every shop on it.
--   delta   · 1 · `booking_fee_event_waivers` — one row per waived event. Service role only: no browser role can read or
--                 write it, so a host can never waive their own event. Written by a migration or an admin
--                 (`/admin/events/<event>` → "Booking fee for this event", `setEventBookingFeeWaived`).
--             2 · `booking_fee_event_is_waived(event)` — the one reader (TS twin: the same table, read by the gate and
--                 the fee words).
--             3 · `booking_fee_is_test_run` (VERBATIM from 20271370485360) OR the waiver: every charge-making function
--                 (the lock mint, the dormant send fee, the amendment re-derive) now waives a waived event's fee.
--             4 · `vendor_event_fee_gate_stage_for_shop` (VERBATIM from 20271383915451 + one early return): a waived
--                 event is open, even for a booked shop that has no charge yet.
--             5 · `booking_fee_event_waive(event, by, reason)` — records the waiver AND runs the test-run backfill for
--                 that event: every 'pending' or 'failed' charge becomes the ₱0 `waived_import` charge, its open bill is
--                 closed through `booking_fee_upsert_vendor_order`, and the date is held. `booking_fee_event_unwaive`
--                 stops it for new bookings (a waiver granted is never taken back).
--             6 · `cale-ice` is waived through it, found by its slug — never an id. No such event (the PGlite replay, a
--                 branch) changes nothing.
--
-- ⛔ NEVER RUN BY HAND. It reaches prod only through merge → deploy-prod db push. DO-NOT-AUTO-MERGE.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════

BEGIN;

SET LOCAL lock_timeout = '5s';

-- ── 1 · The waiver ──────────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.booking_fee_event_waivers (
  event_id          UUID PRIMARY KEY REFERENCES public.events(event_id) ON DELETE CASCADE,
  waived_by_user_id UUID REFERENCES public.users(user_id) ON DELETE SET NULL,
  reason            TEXT CHECK (reason IS NULL OR length(reason) <= 500),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.booking_fee_event_waivers ENABLE ROW LEVEL SECURITY;
-- Service role only (no policy for any browser role): a host must never be able to waive their own event.
REVOKE ALL ON TABLE public.booking_fee_event_waivers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.booking_fee_event_waivers TO service_role;

COMMENT ON TABLE public.booking_fee_event_waivers IS
  'An event that carries no booking fee for any shop on it (owner 13 Dec 2026: "All suppliers for Cale-Ice will have no '
  'booking fee for that event"). One row per event. Service role only. Written by a migration or an admin '
  '(setEventBookingFeeWaived, /admin/events/<event>); read by booking_fee_event_is_waived. Migration 20271386054196.';

-- ── 2 · The one reader ──────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_event_is_waived(p_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p_event_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.booking_fee_event_waivers w WHERE w.event_id = p_event_id);
$$;
COMMENT ON FUNCTION public.booking_fee_event_is_waived(UUID) IS
  'TRUE when an admin (or a migration) waived the booking fee for every shop on this event. Asked by '
  'booking_fee_is_test_run (every charge) and vendor_event_fee_gate_stage_for_shop (every gate). Service role only. '
  'Migration 20271386054196.';
REVOKE ALL ON FUNCTION public.booking_fee_event_is_waived(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_event_is_waived(UUID) TO service_role;

-- ── 3 · Every charge asks it (the test-run rule, VERBATIM from 20271370485360 + the waiver, marked ⟵ 13 DEC) ─────────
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
         FALSE)
      -- ⟵ 13 DEC (owner, "All suppliers for Cale-Ice will have no booking fee for that event"): an event an admin has
      -- waived carries no fee for ANY shop on it, through every function that makes a charge.
      OR public.booking_fee_event_is_waived(p_event_id);
$$;
COMMENT ON FUNCTION public.booking_fee_is_test_run(UUID, UUID) IS
  'No booking fee for this booking: a test run (owner 30 Nov 2026 — every couple account and the shop''s owner are test '
  'or internal accounts) OR an event whose fee an admin waived (owner 13 Dec 2026, booking_fee_event_is_waived). Asked '
  'by every function that makes a booking_fee_charges row. TS twin: lib/booking-fee-test-run.ts isTestRunBooking (the '
  'test-run half). Service role only. Migrations 20271370485360, 20271386054196.';
REVOKE ALL ON FUNCTION public.booking_fee_is_test_run(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_is_test_run(UUID, UUID) TO service_role;

-- ── 4 · Every gate asks it (VERBATIM from 20271383915451 + one early return, marked ⟵ 13 DEC) ───────────────────────
CREATE OR REPLACE FUNCTION public.vendor_event_fee_gate_stage_for_shop(
  p_event_id          UUID,
  p_vendor_profile_id UUID,
  p_booked            BOOLEAN
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_enforced BOOLEAN;
  v_profile  UUID;
  v_status   TEXT;
  v_open     TEXT;
BEGIN
  v_open := CASE WHEN COALESCE(p_booked, TRUE) THEN 'unlocked' ELSE 'quoting' END;

  BEGIN
    SELECT ps.fee_unlocks_event_enforced INTO v_enforced
    FROM public.platform_settings ps
    WHERE ps.id = 1;
  EXCEPTION WHEN OTHERS THEN
    RETURN 'unlocked';
  END;
  IF COALESCE(v_enforced, FALSE) IS NOT TRUE THEN
    RETURN 'unlocked';
  END IF;

  v_profile := p_vendor_profile_id;
  IF v_profile IS NULL OR p_event_id IS NULL THEN
    RETURN 'unlocked';
  END IF;

  -- ⟵ 13 DEC: a waived event owes no fee, so nothing on it ever waits for one (not even a booking with no charge yet).
  IF public.booking_fee_event_is_waived(p_event_id) THEN
    RETURN v_open;
  END IF;

  BEGIN
    SELECT c.status INTO v_status
    FROM public.booking_fee_charges c
    WHERE c.vendor_profile_id = v_profile
      AND c.event_id = p_event_id
      -- ⟵ CHANGED: a voided former booking's charge decides nothing.
      AND c.status <> 'cancelled_unbilled'
      -- ⟵ CHANGED (owner 2026-10-13): neither does a STALE amendment top-up.
      -- `booking_fee_rederive_lock_fee` is the only writer of `expired`, and it
      -- writes it to a pending amendment delta it is VOIDING (the total moved
      -- again). Read as "still owed" it locked a booking over a bill that no
      -- longer exists.
      AND NOT (c.kind = 'amendment_delta' AND c.status = 'expired')
      -- ⟵ HELD (owner 2026-11-12 #1 + #4): a top-up is HELD, not owed, up to and including its due day (the event
      -- day). It decides nothing until the day after — no gate before then.
      AND NOT public.booking_fee_top_up_is_held(c.kind, c.status, c.expires_at)
    ORDER BY (c.status IN ('pending', 'failed', 'expired')) DESC, c.created_at DESC
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    RETURN v_open;
  END;

  -- ⟵ CHANGED: no charge at all. Not booked ⇒ still quoting (nothing is owed
  -- and nothing beyond a quote is theirs). BOOKED ⇒ no handshake has made the
  -- fee, so the rest of the event waits for it (`{ kind: 'none' }` in the TS
  -- rule, which now answers the same).
  IF v_status IS NULL THEN
    RETURN CASE WHEN COALESCE(p_booked, TRUE) THEN 'booked_fee_due' ELSE 'quoting' END;
  END IF;

  IF v_status NOT IN ('pending', 'failed', 'expired') THEN
    RETURN v_open;
  END IF;

  RETURN 'booked_fee_due';
END;
$$;
REVOKE ALL ON FUNCTION public.vendor_event_fee_gate_stage_for_shop(UUID, UUID, BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.vendor_event_fee_gate_stage_for_shop(UUID, UUID, BOOLEAN) FROM anon;
REVOKE ALL ON FUNCTION public.vendor_event_fee_gate_stage_for_shop(UUID, UUID, BOOLEAN) FROM authenticated;

-- ── 5 · Waive an event (and everything still unpaid on it), and stop waiving it ───────────────────────────────────
-- The ONE writer besides a migration: the admin switch (`setEventBookingFeeWaived` intent on /admin/events/<event>).
-- Waiving runs the test-run backfill (20271370485360 step 7) for THIS event: every 'pending' or 'failed' charge becomes
-- the ₱0 `waived_import` charge, its open bill is closed (`booking_fee_upsert_vendor_order`), the date is held.
CREATE OR REPLACE FUNCTION public.booking_fee_event_waive(p_event_id UUID, p_by UUID, p_reason TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r      RECORD;
  v_n    INTEGER := 0;
  v_left INTEGER;
BEGIN
  IF p_event_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.events e WHERE e.event_id = p_event_id) THEN
    RETURN jsonb_build_object('result', 'no_event');
  END IF;
  INSERT INTO public.booking_fee_event_waivers (event_id, waived_by_user_id, reason)
  VALUES (p_event_id, p_by, left(NULLIF(btrim(COALESCE(p_reason, '')), ''), 500))
  ON CONFLICT (event_id) DO NOTHING;

  FOR r IN
    SELECT c.charge_id, c.kind FROM public.booking_fee_charges c
     WHERE c.event_id = p_event_id AND c.status IN ('pending', 'failed')
     ORDER BY c.charge_id
     FOR UPDATE
  LOOP
    UPDATE public.booking_fee_charges
       SET status = 'waived_import', amount_charged_centavos = 0, computed_fee_centavos = 0,
           expires_at = NULL, updated_at = NOW()
     WHERE charge_id = r.charge_id;
    -- No longer owed: cancel its open bill, reject its pending payment.
    PERFORM public.booking_fee_upsert_vendor_order(r.charge_id);
    -- Settled now, as the mint does: hold the supplier's date.
    IF r.kind = 'primary' THEN
      PERFORM public.vendor_hold_date_on_fee_settled(r.charge_id);
    END IF;
    v_n := v_n + 1;
  END LOOP;

  -- Postcondition: nothing unpaid is left on the event.
  SELECT count(*) INTO v_left FROM public.booking_fee_charges c
   WHERE c.event_id = p_event_id AND c.status IN ('pending', 'failed');
  IF v_left <> 0 THEN
    RAISE EXCEPTION 'event fee waiver refused: % unpaid charges remain on event %', v_left, p_event_id;
  END IF;
  RETURN jsonb_build_object('result', 'waived', 'charges_waived', v_n);
END;
$$;
COMMENT ON FUNCTION public.booking_fee_event_waive(UUID, UUID, TEXT) IS
  'Waive the booking fee for every shop on an event (owner 13 Dec 2026): records the waiver and turns every unpaid '
  'charge on it into the ₱0 waived_import charge, closing its bill and holding the date. Idempotent. Service role only. '
  'Migration 20271386054196.';
REVOKE ALL ON FUNCTION public.booking_fee_event_waive(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_event_waive(UUID, UUID, TEXT) TO service_role;

-- Stop waiving: new bookings on the event are charged again. A charge already waived stays waived (a waiver granted is
-- never taken back, as with every other free path).
CREATE OR REPLACE FUNCTION public.booking_fee_event_unwaive(p_event_id UUID)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH d AS (DELETE FROM public.booking_fee_event_waivers w WHERE w.event_id = p_event_id RETURNING 1)
  SELECT jsonb_build_object('result', CASE WHEN EXISTS (SELECT 1 FROM d) THEN 'unwaived' ELSE 'not_waived' END);
$$;
REVOKE ALL ON FUNCTION public.booking_fee_event_unwaive(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_event_unwaive(UUID) TO service_role;

-- ── 6 · Cale-Ice, by its slug (owner 13 Dec 2026). No such event (the replay, a branch) changes nothing ──────────
SELECT public.booking_fee_event_waive(e.event_id, NULL,
         'Owner 13 Dec 2026: all suppliers for Cale-Ice have no booking fee for that event.')
  FROM public.events e
 WHERE lower(e.slug) = 'cale-ice';

COMMIT;
