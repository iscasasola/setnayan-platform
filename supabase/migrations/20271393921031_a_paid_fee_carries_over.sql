-- A PAID BOOKING FEE CARRIES OVER WHEN ITS BOOKING IS CANCELLED
--
-- Owner 9 Dec 2026 (DECISION_LOG "all nine approved", 6): "A paid fee on a booking that never happens carries to that
-- shop's next booking fee. Not a refund." Owner 24 Dec 2026 ("Build both"): before the couple has paid the supplier it
-- carries by itself; once the couple has paid, only after an admin confirms the booking is off.
--
-- No new table: the charge the shop paid IS the record. Money moves between charges and is never created:
--   carry_over_centavos   what this charge hands on to the shop's next fees
--   carry_used_centavos   how much of that a later fee has already used
--   carried_in_centavos   the part of THIS fee that earlier charges paid; `amount_charged_centavos` stays the cash part
--   carried_over_at       when this charge's money was handed on. Set once, so nothing is handed on twice
--   booking_ended_at      the booking ended while this fee was paid, or while its payment was still being checked
--
-- New status `carried_over`: the fee was paid, its booking ended, its money moved on. Like `cancelled_unbilled` it says
-- nothing about a later booking, so a re-agreed booking makes a fresh fee, which the carried money then pays.
--
-- Unchanged: the rates, the minimum, the maximum, and that nothing is carried by itself once the event day has come.
-- Idempotent throughout.

-- ── 1 · Columns, status, anchor ─────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.booking_fee_charges
  ADD COLUMN IF NOT EXISTS carry_over_centavos BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS carry_used_centavos BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS carried_in_centavos BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS carried_over_at     TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS booking_ended_at    TIMESTAMPTZ;

COMMENT ON COLUMN public.booking_fee_charges.carry_over_centavos IS
  'Money this charge hands on to the same shop''s next booking fees (owner 9 Dec 2026, 6). Never paid out as cash.';
COMMENT ON COLUMN public.booking_fee_charges.carry_used_centavos IS
  'How much of carry_over_centavos later fees have used.';
COMMENT ON COLUMN public.booking_fee_charges.carried_in_centavos IS
  'The part of this fee paid by earlier carried-over fees. amount_charged_centavos is the cash part only.';
COMMENT ON COLUMN public.booking_fee_charges.carried_over_at IS
  'When this charge''s money was handed on. Set once, so the same money is never handed on twice.';
COMMENT ON COLUMN public.booking_fee_charges.booking_ended_at IS
  'The booking ended with this fee paid, or with its payment still being checked. Cleared if it is booked again.';

ALTER TABLE public.booking_fee_charges DROP CONSTRAINT IF EXISTS booking_fee_charges_carry_ck;
ALTER TABLE public.booking_fee_charges
  ADD CONSTRAINT booking_fee_charges_carry_ck
  CHECK (carried_in_centavos >= 0
         AND carry_used_centavos >= 0
         AND carry_used_centavos <= carry_over_centavos);

-- A signed-in shop may read its own charges; nobody writes one through a session (there is no write policy, only server
-- code does). The table still carried the platform's default grants, so the new columns would have been open to
-- anon and authenticated too. Now: a session reads the columns it always could, and nothing else.
DO $$
DECLARE
  v_cols TEXT;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO v_cols
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'booking_fee_charges'
     AND column_name NOT IN ('carry_over_centavos', 'carry_used_centavos', 'carried_in_centavos',
                             'carried_over_at', 'booking_ended_at');
  REVOKE ALL ON public.booking_fee_charges FROM anon, authenticated;
  EXECUTE format('GRANT SELECT (%s) ON public.booking_fee_charges TO authenticated', v_cols);
  GRANT ALL ON public.booking_fee_charges TO service_role;
END $$;

-- Re-listed in full (every member of 20271268832636's list, plus one).
ALTER TABLE public.booking_fee_charges DROP CONSTRAINT IF EXISTS booking_fee_charges_status_check;
ALTER TABLE public.booking_fee_charges
  ADD CONSTRAINT booking_fee_charges_status_check
  CHECK (status IN ('pending', 'paid', 'failed', 'expired',
                    'waived_import', 'waived_free5', 'waived_promo',
                    'cancelled_unbilled', 'waived_launch', 'carried_over'));

-- The couple's cancel DELETES the booking row, and this key used to delete the paid fee with it. It now lets go, the
-- way 20271238896100 did for a deleted proposal: the charge stays, stamped by the trigger in § 3.
ALTER TABLE public.booking_fee_charges DROP CONSTRAINT IF EXISTS booking_fee_charges_anchor_ck;
ALTER TABLE public.booking_fee_charges
  ADD CONSTRAINT booking_fee_charges_anchor_ck
  CHECK (proposal_id IS NOT NULL
         OR event_vendor_id IS NOT NULL
         OR proposal_detached_at IS NOT NULL
         OR booking_ended_at IS NOT NULL);
ALTER TABLE public.booking_fee_charges DROP CONSTRAINT IF EXISTS booking_fee_charges_event_vendor_id_fkey;
ALTER TABLE public.booking_fee_charges
  ADD CONSTRAINT booking_fee_charges_event_vendor_id_fkey
  FOREIGN KEY (event_vendor_id) REFERENCES public.event_vendors(vendor_id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS booking_fee_charges_carry_waiting_idx
  ON public.booking_fee_charges (vendor_profile_id, carried_over_at)
  WHERE carry_over_centavos > carry_used_centavos;

-- ── 2 · What is waiting, and taking it ──────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_carry_available(p_vendor_profile_id UUID)
RETURNS BIGINT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(SUM(c.carry_over_centavos - c.carry_used_centavos), 0)::BIGINT
    FROM public.booking_fee_charges c
   WHERE c.vendor_profile_id = p_vendor_profile_id
     AND c.carry_over_centavos > c.carry_used_centavos;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_carry_available(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_carry_available(UUID) TO service_role;

-- Takes up to p_up_to from this shop's waiting carry, oldest first, and answers what it took. Rows are locked, so two
-- bookings agreed at once cannot spend the same peso.
CREATE OR REPLACE FUNCTION public.booking_fee_take_carry(p_vendor_profile_id UUID, p_up_to BIGINT)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r      RECORD;
  v_left BIGINT := GREATEST(COALESCE(p_up_to, 0), 0);
  v_use  BIGINT;
BEGIN
  FOR r IN
    SELECT charge_id, carry_over_centavos - carry_used_centavos AS waiting
      FROM public.booking_fee_charges
     WHERE vendor_profile_id = p_vendor_profile_id
       AND carry_over_centavos > carry_used_centavos
     ORDER BY carried_over_at NULLS LAST, created_at, charge_id
       FOR UPDATE
  LOOP
    EXIT WHEN v_left <= 0;
    v_use := LEAST(r.waiting, v_left);
    UPDATE public.booking_fee_charges
       SET carry_used_centavos = carry_used_centavos + v_use, updated_at = NOW()
     WHERE charge_id = r.charge_id;
    v_left := v_left - v_use;
  END LOOP;
  RETURN GREATEST(COALESCE(p_up_to, 0), 0) - v_left;
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_take_carry(UUID, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_take_carry(UUID, BIGINT) TO service_role;

-- ── 3 · The charge keeps its own money straight, whoever moves its status ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_charge_keeps_its_carry()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  -- The booking row is gone; the charge is kept, and says so.
  IF OLD.event_vendor_id IS NOT NULL AND NEW.event_vendor_id IS NULL AND NEW.booking_ended_at IS NULL THEN
    NEW.booking_ended_at := NOW();
  END IF;

  IF NEW.status = 'carried_over' AND OLD.status <> 'carried_over' THEN
    NEW.booking_ended_at := COALESCE(NEW.booking_ended_at, NOW());
    -- Everything paid on this fee moves on: the cash, and any earlier carry spent on it. Once only.
    IF NEW.carried_over_at IS NULL THEN
      NEW.carry_over_centavos := NEW.carry_over_centavos + NEW.amount_charged_centavos + NEW.carried_in_centavos;
      NEW.carried_over_at := NOW();
    END IF;
  ELSIF (NEW.status LIKE 'waived\_%' OR NEW.status = 'cancelled_unbilled')
        AND OLD.status IN ('pending', 'paid')
        AND OLD.carried_over_at IS NULL
        AND NEW.carried_in_centavos > 0 THEN
    -- The fee is not owed after all, so the carry it had taken waits for the next one again.
    NEW.carry_over_centavos := NEW.carry_over_centavos + NEW.carried_in_centavos;
    NEW.carried_in_centavos := 0;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_charge_keeps_its_carry() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS booking_fee_charge_keeps_its_carry ON public.booking_fee_charges;
CREATE TRIGGER booking_fee_charge_keeps_its_carry
  BEFORE UPDATE ON public.booking_fee_charges
  FOR EACH ROW EXECUTE FUNCTION public.booking_fee_charge_keeps_its_carry();

-- ── 4 · A booking ends ──────────────────────────────────────────────────────────────────────────────────────────────
-- Has the couple's money moved? The SQL twin of `bookingMoneyMoved` (lib/booking-money-moved.ts) plus the logged
-- payments its caller also asks. Asked of the row as it was BEFORE it ended.
CREATE OR REPLACE FUNCTION public.booking_fee_couple_has_paid(p_booking public.event_vendors)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p_booking.status IN ('deposit_paid', 'delivered', 'complete')
      OR COALESCE(p_booking.deposit_paid_php, 0) > 0
      OR p_booking.deposit_recorded_at IS NOT NULL
      OR p_booking.deposit_acknowledged_at IS NOT NULL
      OR EXISTS (SELECT 1 FROM public.event_vendor_payments p WHERE p.vendor_id = p_booking.vendor_id);
$$;
REVOKE ALL ON FUNCTION public.booking_fee_couple_has_paid(public.event_vendors) FROM PUBLIC, anon, authenticated;

-- The one thing that happens to a booking's fees when it ends.
--   p_close_unpaid   an unpaid bill is let go (owner 12 Oct 2026, 9)
--   p_return_ticket  a free booking fee ticket goes back to the shop (owner 5 Nov 2026)
--   p_before_day     the event day has not come; after it a paid fee is simply a paid fee
--   p_may_carry      paid money is handed on now; otherwise it is marked and waits for an admin
CREATE OR REPLACE FUNCTION public.booking_fee_end_booking(
  p_event_vendor_id UUID, p_close_unpaid BOOLEAN, p_return_ticket BOOLEAN, p_before_day BOOLEAN,
  p_may_carry BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT * FROM public.booking_fee_charges
     WHERE event_vendor_id = p_event_vendor_id AND status IN ('pending', 'paid')
     ORDER BY created_at
       FOR UPDATE
  LOOP
    IF r.status = 'pending' THEN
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
$$;
REVOKE ALL ON FUNCTION public.booking_fee_end_booking(UUID, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN) FROM PUBLIC, anon, authenticated;

-- 4a · un-booked or archived (from 20271323363853; the loops moved into booking_fee_end_booking)
CREATE OR REPLACE FUNCTION public.booking_fee_expires_when_booking_cancelled()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_date   DATE;
  v_before BOOLEAN;
  v_was    BOOLEAN := OLD.archived_at IS NULL
                      AND OLD.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');
  v_is     BOOLEAN := NEW.archived_at IS NULL
                      AND NEW.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');
BEGIN
  IF v_was = v_is THEN
    RETURN NULL;  -- still booked (contracted → deposit_paid is not a cancel), or never was.
  END IF;

  BEGIN
    IF v_is THEN
      -- Booked again before its fee moved on: the same fee stands for it.
      UPDATE public.booking_fee_charges SET booking_ended_at = NULL, updated_at = NOW()
       WHERE event_vendor_id = NEW.vendor_id AND status IN ('pending', 'paid')
         AND booking_ended_at IS NOT NULL AND carried_over_at IS NULL;
      RETURN NULL;
    END IF;

    SELECT event_date INTO v_date FROM public.events WHERE event_id = NEW.event_id;
    -- Once the day has come the bill stands and nothing moves by itself; an admin can still confirm it is off.
    v_before := v_date IS NULL OR v_date > (NOW() AT TIME ZONE 'Asia/Manila')::date;
    PERFORM public.booking_fee_end_booking(
      NEW.vendor_id, v_before, v_before, v_before, v_before AND NOT public.booking_fee_couple_has_paid(OLD));
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'booking_fee_expires_when_booking_cancelled: booking %: %', NEW.vendor_id, SQLERRM;
  END;
  RETURN NULL;
END;
$$;

-- 4b · the booking row is deleted (the couple's cancel). Runs before the key lets go.
CREATE OR REPLACE FUNCTION public.booking_fee_ends_when_booking_deleted()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_date   DATE;
  v_found  BOOLEAN;
  v_before BOOLEAN;
  v_held   BOOLEAN;
BEGIN
  BEGIN
    SELECT event_date INTO v_date FROM public.events WHERE event_id = OLD.event_id;
    v_found := FOUND;
    -- No event left: its own delete has already settled the fees (4c).
    IF v_found AND OLD.archived_at IS NULL
       AND OLD.status IN ('contracted', 'deposit_paid', 'delivered', 'complete') THEN
      v_held := OLD.status = 'contracted' AND OLD.marketplace_vendor_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.booking_fee_charges c
         WHERE c.event_vendor_id = OLD.vendor_id
           AND c.status IN ('paid', 'waived_free5', 'waived_import', 'waived_promo', 'waived_launch'));
      v_before := v_date IS NULL OR v_date > (NOW() AT TIME ZONE 'Asia/Manila')::date;
      PERFORM public.booking_fee_end_booking(
        OLD.vendor_id, v_before, v_before, v_before, v_before AND NOT public.booking_fee_couple_has_paid(OLD));
      -- The settled fee held this day. The release trigger runs after the key lets go and can no longer see the fee,
      -- so the day is given back here.
      IF v_held AND v_date IS NOT NULL THEN
        PERFORM public.vendor_unblock_booked_date(OLD.marketplace_vendor_id, v_date, OLD.vendor_id);
      END IF;
    END IF;
    -- A fee nobody paid anything on goes with its booking, as before. Children first (parent_charge_id).
    DELETE FROM public.booking_fee_charges
     WHERE event_vendor_id = OLD.vendor_id AND kind = 'amendment_credit';
    DELETE FROM public.booking_fee_charges c
     WHERE c.event_vendor_id = OLD.vendor_id
       AND c.status NOT IN ('pending', 'cancelled_unbilled', 'carried_over')
       AND c.amount_charged_centavos + c.carried_in_centavos + c.carry_over_centavos = 0
       AND NOT EXISTS (SELECT 1 FROM public.booking_fee_charges k WHERE k.parent_charge_id = c.charge_id);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'booking_fee_ends_when_booking_deleted: booking %: %', OLD.vendor_id, SQLERRM;
  END;
  RETURN OLD;  -- BEFORE DELETE: returning NULL would silently cancel the delete.
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_ends_when_booking_deleted() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS booking_fee_ends_when_booking_deleted ON public.event_vendors;
CREATE TRIGGER booking_fee_ends_when_booking_deleted
  BEFORE DELETE ON public.event_vendors
  FOR EACH ROW EXECUTE FUNCTION public.booking_fee_ends_when_booking_deleted();

-- 4c · the whole event is deleted (from 20271268087628; paid fees now move on too when the day has not come)
CREATE OR REPLACE FUNCTION public.booking_fee_expires_when_event_deleted()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  b        public.event_vendors%ROWTYPE;
  r        RECORD;
  v_before BOOLEAN := OLD.event_date IS NULL
                      OR OLD.event_date > (NOW() AT TIME ZONE 'Asia/Manila')::date;
BEGIN
  BEGIN
    FOR b IN SELECT * FROM public.event_vendors WHERE event_id = OLD.event_id LOOP
      PERFORM public.booking_fee_end_booking(
        b.vendor_id, TRUE, FALSE, v_before, v_before AND NOT public.booking_fee_couple_has_paid(b));
    END LOOP;
    -- Whatever is still unpaid with no booking row behind it.
    FOR r IN
      SELECT charge_id FROM public.booking_fee_charges
       WHERE event_id = OLD.event_id AND status = 'pending' AND booking_ended_at IS NULL
    LOOP
      UPDATE public.booking_fee_charges
         SET status = 'cancelled_unbilled', expires_at = NOW(), updated_at = NOW()
       WHERE charge_id = r.charge_id;
      PERFORM public.booking_fee_upsert_vendor_order(r.charge_id);
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'booking_fee_expires_when_event_deleted: event %: %', OLD.event_id, SQLERRM;
  END;
  RETURN OLD;  -- BEFORE DELETE: returning NULL would silently cancel the delete.
END;
$$;

-- 4d · the day is given back when a paid fee held it (from 20271268832636; one status added)
CREATE OR REPLACE FUNCTION public.event_vendor_reopen_on_release()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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

  SELECT event_date INTO v_date FROM public.events WHERE event_id = v_row.event_id;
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
$$;

-- ── 5 · The payment that was being checked when the booking ended ───────────────────────────────────────────────────
-- Refused: the bill was open only for it, so it closes.
CREATE OR REPLACE FUNCTION public.booking_fee_refused_payment_closes_an_ended_bill()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_charge UUID;
BEGIN
  SELECT c.charge_id INTO v_charge
    FROM public.orders o
    JOIN public.booking_fee_charges c ON o.service_key = 'vendor_booking_fee__' || c.charge_id::text
   WHERE o.order_id = NEW.order_id AND c.status = 'pending' AND c.booking_ended_at IS NOT NULL;
  IF v_charge IS NULL OR EXISTS (
    SELECT 1 FROM public.payments p
     WHERE p.order_id = NEW.order_id AND p.payment_id <> NEW.payment_id AND p.status <> 'rejected'
       AND (btrim(COALESCE(p.reference_number, '')) <> '' OR btrim(COALESCE(p.screenshot_url, '')) <> '')
  ) THEN
    RETURN NULL;
  END IF;
  UPDATE public.booking_fee_charges
     SET status = 'cancelled_unbilled', expires_at = NOW(), updated_at = NOW()
   WHERE charge_id = v_charge;
  PERFORM public.booking_fee_upsert_vendor_order(v_charge);
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_refused_payment_closes_an_ended_bill() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS booking_fee_refused_payment_closes_an_ended_bill ON public.payments;
CREATE TRIGGER booking_fee_refused_payment_closes_an_ended_bill
  AFTER UPDATE OF status ON public.payments
  FOR EACH ROW WHEN (NEW.status = 'rejected' AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.booking_fee_refused_payment_closes_an_ended_bill();

-- Approved: from 20270916909942. New: a payment that lands on a fee whose booking has ended is never lost.
CREATE OR REPLACE FUNCTION public.booking_fee_settle_charge(
  p_charge_id   UUID,
  p_gateway     TEXT DEFAULT NULL,
  p_payment_ref TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_charge RECORD;
  v_ended  BOOLEAN;
  v_date   DATE;
  v_to     TEXT := 'paid';
BEGIN
  SELECT * INTO v_charge FROM public.booking_fee_charges WHERE charge_id = p_charge_id FOR UPDATE;
  IF NOT FOUND OR v_charge.status NOT IN ('pending', 'cancelled_unbilled') THEN
    RETURN jsonb_build_object('charge_id', p_charge_id,
      'status', COALESCE(v_charge.status, 'unknown'), 'settled', false);
  END IF;

  -- ⟵ CARRY. Already let go (`cancelled_unbilled`): the money moves on. Kept open for this payment: it moves on too,
  -- unless the couple had paid or the day has come; then it is a paid fee waiting for an admin.
  v_ended := v_charge.status = 'cancelled_unbilled' OR v_charge.booking_ended_at IS NOT NULL;
  IF v_charge.status = 'cancelled_unbilled' THEN
    v_to := 'carried_over';
  ELSIF v_ended THEN
    SELECT COALESCE(e.event_date, ev.event_date_at_delete) INTO v_date
      FROM (SELECT 1) x
      LEFT JOIN public.events e ON e.event_id = v_charge.event_id
      LEFT JOIN public.event_vendors ev ON ev.vendor_id = v_charge.event_vendor_id;
    IF (v_date IS NULL OR v_date > (v_charge.booking_ended_at AT TIME ZONE 'Asia/Manila')::date)
       AND NOT COALESCE((SELECT public.booking_fee_couple_has_paid(ev)
                           FROM public.event_vendors ev WHERE ev.vendor_id = v_charge.event_vendor_id), FALSE) THEN
      v_to := 'carried_over';
    END IF;
  END IF;

  UPDATE public.booking_fee_charges
    SET status = v_to, gateway = p_gateway, payment_ref = p_payment_ref,
        paid_at = NOW(), updated_at = NOW()
    WHERE charge_id = p_charge_id;

  UPDATE public.booking_fee_ledger
    SET fee_paid_total_centavos = fee_paid_total_centavos + v_charge.amount_charged_centavos,
        cap_reached_at = CASE
          WHEN fee_paid_total_centavos + v_charge.amount_charged_centavos >= 400000
               AND cap_reached_at IS NULL THEN NOW()
          ELSE cap_reached_at END,
        updated_at = NOW()
    WHERE ledger_id = v_charge.ledger_id;

  RETURN jsonb_build_object('charge_id', p_charge_id, 'status', v_to, 'settled', true, 'booking_ended', v_ended);
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_settle_charge(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_settle_charge(UUID, TEXT, TEXT) TO service_role;

-- ── 6 · The payment is given back ───────────────────────────────────────────────────────────────────────────────────
-- From 20271238736716. New: cash returned cannot also be waiting as a carry, so what is unused is taken back, and a fee
-- whose booking has ended is closed instead of being owed again.
CREATE OR REPLACE FUNCTION public.booking_fee_reverse_charge(
  p_charge_id UUID,
  p_reason    TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_charge RECORD;
  v_back   BIGINT := 0;
  v_to     TEXT;
BEGIN
  -- Only a PAID charge (or one whose paid money moved on) can be reversed; a second call answers reversed=false.
  SELECT * INTO v_charge FROM public.booking_fee_charges WHERE charge_id = p_charge_id FOR UPDATE;
  IF NOT FOUND OR v_charge.status NOT IN ('paid', 'carried_over') THEN
    RETURN jsonb_build_object('charge_id', p_charge_id,
      'status', COALESCE(v_charge.status, 'unknown'), 'reversed', false);
  END IF;

  v_to := CASE WHEN v_charge.status = 'paid' AND v_charge.booking_ended_at IS NULL
               THEN 'pending' ELSE 'cancelled_unbilled' END;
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
$$;
REVOKE ALL ON FUNCTION public.booking_fee_reverse_charge(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_reverse_charge(UUID, TEXT) TO service_role;

-- ── 7 · An admin confirms the booking is off (owner 24 Dec 2026) ────────────────────────────────────────────────────
-- For a paid fee that did not move by itself. Hands on the fee and every paid top-up of the same booking. While the
-- booking still reads as booked (the couple's payments keep it so) the charge stays `paid`: were it to read as gone,
-- the catch-up would bill the same booking again and eat the carry.
CREATE OR REPLACE FUNCTION public.booking_fee_confirm_booking_off(p_charge_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_charge RECORD;
  r        RECORD;
  v_total  BIGINT := 0;
  v_booked BOOLEAN;
BEGIN
  SELECT * INTO v_charge FROM public.booking_fee_charges WHERE charge_id = p_charge_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'not_found'); END IF;
  IF v_charge.carried_over_at IS NOT NULL THEN RETURN jsonb_build_object('result', 'already_carried'); END IF;
  IF v_charge.status <> 'paid' THEN RETURN jsonb_build_object('result', 'not_paid'); END IF;

  v_booked := EXISTS (
    SELECT 1 FROM public.event_vendors ev
     WHERE ev.vendor_id = v_charge.event_vendor_id AND ev.archived_at IS NULL AND ev.event_id IS NOT NULL
       AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete'));

  FOR r IN
    SELECT charge_id, amount_charged_centavos + carried_in_centavos AS paid
      FROM public.booking_fee_charges
     WHERE ledger_id = v_charge.ledger_id
       AND (charge_id = p_charge_id OR event_vendor_id = v_charge.event_vendor_id
            OR parent_charge_id = COALESCE(v_charge.parent_charge_id, p_charge_id)
            OR charge_id = v_charge.parent_charge_id)
       AND status = 'paid' AND carried_over_at IS NULL AND badge_reward_id IS NULL
       AND amount_charged_centavos + carried_in_centavos > 0
     ORDER BY created_at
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
  END LOOP;
  IF v_total = 0 THEN RETURN jsonb_build_object('result', 'nothing_paid'); END IF;
  RETURN jsonb_build_object('result', 'carried', 'carried_centavos', v_total);
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_confirm_booking_off(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_confirm_booking_off(UUID) TO service_role;

-- ── 8 · The next fee uses it ────────────────────────────────────────────────────────────────────────────────────────
-- From 20271393170031. Every line is that migration's except those marked ⟵ CARRY.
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
  v_carried     BIGINT := 0;       -- ⟵ CARRY: what this shop's carried-over fees pay of this one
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
        -- ⟵ CARRY (owner 9 Dec 2026, 6): money this shop paid on a booking that never happened comes off this fee
        -- first, oldest first. Below the every-Nth and the ticket on purpose: a fee nobody owes must not spend money.
        v_carried := public.booking_fee_take_carry(v_ev.vpid, v_fee);
        v_charge_amount := v_fee - v_carried;
        v_status := CASE WHEN v_charge_amount <= 0 THEN 'paid' ELSE 'pending' END;
      END IF;
    END IF;
  END IF;

  INSERT INTO public.booking_fee_charges
    (ledger_id, proposal_id, event_vendor_id, source, vendor_profile_id, event_id,
     proposal_amount_centavos, computed_fee_centavos, amount_charged_centavos,
     schedule_version, status, paid_at, expires_at, badge_reward_id,
     platform_fee_number, free_by_platform_count,                       -- ⟵ 20 NOV
     carried_in_centavos)                                               -- ⟵ CARRY
  VALUES
    (v_ledger.ledger_id, NULL, p_event_vendor_id, 'lock', v_ev.vpid, v_ev.event_id,
     v_ev.amount_centavos, v_fee, v_charge_amount, p_schedule_version, v_status,
     CASE WHEN v_status = 'paid' THEN NOW() ELSE NULL END,
     CASE WHEN v_status = 'pending' THEN NOW() + INTERVAL '7 days' ELSE NULL END,
     v_badge,
     v_platform_no, v_platform_free,                                    -- ⟵ 20 NOV
     v_carried)                                                         -- ⟵ CARRY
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
    'carried_in_centavos', v_carried,              -- ⟵ CARRY
    'attribution', v_ledger.attribution, 'for_you', v_for_you, 'reused', false);
END;
$function$;
REVOKE ALL ON FUNCTION public.booking_fee_open_lock_charge(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_open_lock_charge(UUID, TEXT) TO service_role;

-- From 20271370485360. Every line is that migration's except those marked ⟵ CARRY.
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

-- ── 9 · A moved-on fee decides nothing about a later booking ────────────────────────────────────────────────────────
-- From 20271386054196 and 20271384044129; marked lines only.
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
      AND c.status NOT IN ('cancelled_unbilled', 'carried_over')   -- ⟵ CARRY
      -- ⟵ CARRY: nor does a bill kept open only because the supplier had already sent the money when the booking ended.
      AND NOT (c.status = 'pending' AND c.booking_ended_at IS NOT NULL)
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

CREATE OR REPLACE FUNCTION public.booking_fee_shop_overdue(p_vendor_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p_vendor_profile_id IS NOT NULL
     AND EXISTS (
           SELECT 1
             FROM public.booking_fee_charges c
            WHERE c.vendor_profile_id = p_vendor_profile_id
              AND c.amount_charged_centavos > 0
              AND c.booking_ended_at IS NULL   -- ⟵ CARRY: a booking that ended holds up no other yes
              AND (
                    -- A booking fee past its due day (7 days after the couple's first payment), unpaid.
                    -- Only a charge anchored to a booking: its date is booking_fee_due_at's. A legacy send-path charge
                    -- (proposal anchor, event_vendor_id NULL) never took that date and still carries the old
                    -- "7 days from the yes", so it must not read as overdue (fails open, like every fee read).
                    (c.kind = 'primary'
                       AND c.status = 'pending'
                       AND c.event_vendor_id IS NOT NULL
                       AND c.expires_at IS NOT NULL
                       AND (c.expires_at AT TIME ZONE 'Asia/Manila')::date < (NOW() AT TIME ZONE 'Asia/Manila')::date)
                    OR
                    -- A top-up past its event day, unsettled (owner 12 Nov, top-up rule 4 — the same carry-over).
                    (c.kind = 'amendment_delta'
                       AND c.status IN ('pending', 'failed')
                       AND c.expires_at IS NOT NULL
                       AND NOT public.booking_fee_top_up_is_held(c.kind, c.status, c.expires_at))
                  )
              AND NOT EXISTS (
                    SELECT 1 FROM public.booking_fee_disputes d
                     WHERE d.charge_id = c.charge_id AND d.status = 'under_review'));
$$;
