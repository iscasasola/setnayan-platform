-- the_fee_is_due_a_week_after_the_first_payment
-- Created via `pnpm migration:new`. KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied):
-- CREATE OR REPLACE FUNCTION · DROP TRIGGER IF EXISTS + CREATE TRIGGER · an UPDATE that only moves a value that differs.
--
-- ⏳ OWNER, 9 Dec 2026 (specs DECISION_LOG cb0e43d2 decision 4, and d6c0c64f "Yes, both"; plan platform PR #8939):
--   (a) A booking fee is MADE at the supplier's yes and DUE 7 days after the couple's first payment is confirmed.
--       "The couple's own record of that payment starts the same clock", so a supplier cannot sit on the confirmation.
--   (b) While ANY of a shop's booking fees is overdue, that shop cannot say yes to a NEW booking until it is paid.
--       Bookings it already has keep working as they do. "Pay later" is unlimited while nothing is overdue.
--
-- Before this migration `booking_fee_charges.expires_at` was `NOW() + 7 days` from the yes and read by nothing for a
-- primary charge (lib/booking-fee-disclosure.ts § 3), and overdue changed only the words.
--
-- WHAT THIS MIGRATION DOES (nothing else is touched; no price, rate or amount moves):
--   1 · `booking_fee_due_at(event_vendor_id)` — THE ONE answer to "when is this booking's fee due": noon Manila on the
--       day 7 days after the FIRST of (the supplier's confirmation `event_vendors.deposit_acknowledged_at`, the
--       couple's first recorded payment on the booking that was not refused `event_vendor_payments.created_at`).
--       NULL while neither exists: nothing is due yet, so nothing can be overdue.
--       Noon Manila, like the top-up's due day (20271340632149), so every `expires_at.slice(0, 10)` reader in the app
--       reads the Manila day.
--   2 · A BEFORE INSERT trigger on `booking_fee_charges` writes that date onto every new PENDING PRIMARY charge, over
--       the `NOW() + 7 days` the makers still pass (`booking_fee_open_lock_charge`, `booking_fee_rederive_lock_fee`).
--       A trigger, not a re-typed maker: those functions are several hundred lines each and are re-defined by most
--       fee migrations; one small trigger cannot drift from them. Top-ups (`amendment_delta`) and credits are untouched:
--       a top-up stays due on the event day.
--   3 · The clock moves when the first payment lands: triggers on `event_vendor_payments` (insert, delete, a refusal)
--       and on `event_vendors.deposit_acknowledged_at` re-stamp that booking's pending primary charge.
--   4 · Back-fill: every pending primary charge is re-stamped by the same function (production on 9 Dec held none:
--       two charges, both `waived_import`).
--   5 · `booking_fee_shop_overdue(vendor_profile_id)` — THE ONE answer to "is any of this shop's fees overdue": a
--       pending primary charge whose due day has passed (Manila), or an unsettled top-up past its event day
--       (`booking_fee_top_up_is_held`). A charge with a dispute under review is not counted (the supplier contested it;
--       the admin's answer decides it). Server-only.
--   6 · The SQL door of the yes: a BEFORE UPDATE trigger on `event_vendors` refuses the supplier's yes (the one write
--       that stamps `lock_agreed_at`, inside `vendor_agree_to_lock`) while the shop is overdue, raising
--       `booking_fee_overdue`. `vendorAgreeToLock` asks the same predicate first, so the supplier reads the plain
--       sentence (`lock_agree=fee_overdue`); this trigger holds if anything reaches the RPC anyway. Only the yes is
--       refused: a booking already agreed is never re-checked, and no other write to the row is touched.
--
-- Guards: apps/web/lib/the-fee-is-due-after-the-first-payment.test.ts.

BEGIN;

-- ── 1 · When the fee is due ────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_due_at(p_event_vendor_id UUID)
RETURNS TIMESTAMPTZ
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH first_paid AS (
    SELECT LEAST(
             (SELECT ev.deposit_acknowledged_at
                FROM public.event_vendors ev
               WHERE ev.vendor_id = p_event_vendor_id),
             (SELECT MIN(p.created_at)
                FROM public.event_vendor_payments p
               WHERE p.vendor_id = p_event_vendor_id
                 AND p.payment_refused_at IS NULL)
           ) AS at
  )
  SELECT CASE
           WHEN first_paid.at IS NULL THEN NULL
           ELSE (((first_paid.at AT TIME ZONE 'Asia/Manila')::date + 7) + TIME '12:00') AT TIME ZONE 'Asia/Manila'
         END
    FROM first_paid;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_due_at(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_due_at(UUID) TO service_role;

COMMENT ON FUNCTION public.booking_fee_due_at(UUID) IS
  'Owner 9 Dec 2026 (DECISION_LOG cb0e43d2 #4 + d6c0c64f): a booking fee is due 7 days after the couple''s first payment is confirmed — the first of the supplier''s confirmation (event_vendors.deposit_acknowledged_at) and the couple''s own first recorded, unrefused payment. Noon Manila on that day. NULL = no payment yet, nothing due. Written onto pending primary charges by booking_fee_charges_due_after_first_payment. Migration 20271384044129.';

-- ── 2 · A new pending primary charge carries that date ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_charge_takes_its_due_date()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.kind = 'primary' AND NEW.status = 'pending' AND NEW.event_vendor_id IS NOT NULL THEN
    NEW.expires_at := public.booking_fee_due_at(NEW.event_vendor_id);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_charge_takes_its_due_date() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS booking_fee_charges_due_after_first_payment ON public.booking_fee_charges;
CREATE TRIGGER booking_fee_charges_due_after_first_payment
  BEFORE INSERT ON public.booking_fee_charges
  FOR EACH ROW EXECUTE FUNCTION public.booking_fee_charge_takes_its_due_date();

-- ── 3 · The clock moves when the first payment lands ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_fee_restamp_due(p_event_vendor_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_due TIMESTAMPTZ;
BEGIN
  IF p_event_vendor_id IS NULL THEN
    RETURN;
  END IF;
  v_due := public.booking_fee_due_at(p_event_vendor_id);
  UPDATE public.booking_fee_charges
     SET expires_at = v_due, updated_at = NOW()
   WHERE event_vendor_id = p_event_vendor_id
     AND kind = 'primary'
     AND status = 'pending'
     AND expires_at IS DISTINCT FROM v_due;
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_restamp_due(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_restamp_due(UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.booking_fee_due_follows_the_payments()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Never let a fee stamp undo the couple's payment record: a hiccup here is logged, not raised.
  BEGIN
    IF TG_OP = 'DELETE' THEN
      PERFORM public.booking_fee_restamp_due(OLD.vendor_id);
    ELSE
      PERFORM public.booking_fee_restamp_due(NEW.vendor_id);
      IF TG_OP = 'UPDATE' AND OLD.vendor_id IS DISTINCT FROM NEW.vendor_id THEN
        PERFORM public.booking_fee_restamp_due(OLD.vendor_id);
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'booking_fee_due_follows_the_payments: %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_due_follows_the_payments() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS booking_fee_due_follows_the_payments ON public.event_vendor_payments;
CREATE TRIGGER booking_fee_due_follows_the_payments
  AFTER INSERT OR DELETE OR UPDATE OF payment_refused_at, vendor_id ON public.event_vendor_payments
  FOR EACH ROW EXECUTE FUNCTION public.booking_fee_due_follows_the_payments();

CREATE OR REPLACE FUNCTION public.booking_fee_due_follows_the_confirmation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.deposit_acknowledged_at IS DISTINCT FROM OLD.deposit_acknowledged_at THEN
    BEGIN
      PERFORM public.booking_fee_restamp_due(NEW.vendor_id);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'booking_fee_due_follows_the_confirmation: %', SQLERRM;
    END;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_due_follows_the_confirmation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS booking_fee_due_follows_the_confirmation ON public.event_vendors;
CREATE TRIGGER booking_fee_due_follows_the_confirmation
  AFTER UPDATE OF deposit_acknowledged_at ON public.event_vendors
  FOR EACH ROW EXECUTE FUNCTION public.booking_fee_due_follows_the_confirmation();

-- ── 4 · Back-fill every pending primary charge ───────────────────────────────────────────────────────────────────
UPDATE public.booking_fee_charges c
   SET expires_at = public.booking_fee_due_at(c.event_vendor_id), updated_at = NOW()
 WHERE c.kind = 'primary'
   AND c.status = 'pending'
   AND c.event_vendor_id IS NOT NULL
   AND c.expires_at IS DISTINCT FROM public.booking_fee_due_at(c.event_vendor_id);

-- ── 5 · Is any of this shop's fees overdue ────────────────────────────────────────────────────────────────────────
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
REVOKE ALL ON FUNCTION public.booking_fee_shop_overdue(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_shop_overdue(UUID) TO service_role;

COMMENT ON FUNCTION public.booking_fee_shop_overdue(UUID) IS
  'Owner 9 Dec 2026 (DECISION_LOG d6c0c64f (b)): TRUE while any of this shop''s booking fees is overdue — a pending primary charge past its due day (booking_fee_due_at), or an unsettled top-up past its event day. A charge with a dispute under review does not count. While TRUE the shop cannot say yes to a new booking (event_vendors_refuse_yes_while_fee_overdue; vendorAgreeToLock asks first). Server-only. Migration 20271384044129.';

-- ── 6 · The SQL door of the yes ─────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.refuse_yes_while_fee_overdue()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Only the supplier's yes: the one write that stamps lock_agreed_at (vendor_agree_to_lock). An agreed booking is
  -- never re-checked, an off-platform row has no shop, and every other write to the row passes untouched.
  IF NEW.marketplace_vendor_id IS NULL
     OR NEW.lock_agreed_at IS NULL
     OR OLD.lock_agreed_at IS NOT NULL THEN
    RETURN NEW;
  END IF;

  IF public.booking_fee_shop_overdue(NEW.marketplace_vendor_id) THEN
    RAISE EXCEPTION
      'booking_fee_overdue: a booking fee of this shop is overdue, so it cannot take a new booking until it is paid (marketplace_vendor_id=%)',
      NEW.marketplace_vendor_id
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.refuse_yes_while_fee_overdue() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS event_vendors_refuse_yes_while_fee_overdue ON public.event_vendors;
CREATE TRIGGER event_vendors_refuse_yes_while_fee_overdue
  BEFORE UPDATE OF lock_agreed_at ON public.event_vendors
  FOR EACH ROW EXECUTE FUNCTION public.refuse_yes_while_fee_overdue();

COMMIT;
