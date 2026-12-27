-- an agreed price is not moved from the browser
--
-- Owner, 9 and 11 Sep 2026: after a booking the agreed total stands, and a change is a line of its own beside it that both
-- sides said yes to. The booked price of a shop on Setnayan (event_vendors.total_cost_php) is written by the server's own
-- functions: an accepted quote, the guest list, an offer, a package. A signed-in session could also write the column
-- itself. From the shop's yes on, or once a payment is confirmed, it can no longer move it, down or up. Empty and 0 are
-- the same.
--
-- Unchanged: a booking with no price yet may still get its first one; a price nobody said yes to; a booking that was
-- cancelled, or is asked again; a supplier the hosts typed themselves; an admin; everything the server's own functions
-- write.
--
-- And a booking the hosts took back is booked again by a new yes, not by the one that was given for it. Idempotent.

BEGIN;

CREATE OR REPLACE FUNCTION public.tg_an_agreed_price_is_not_moved()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER  -- a helper may write this row without seeing the payments; the rule still holds for them
SET search_path = public, pg_temp
AS $$
BEGIN
  -- The row as it stood: a statement that moves the status and the price together is judged by what was agreed before it.
  IF NOT COALESCE(public.is_admin(), FALSE)
     AND ((OLD.lock_agreed_at IS NOT NULL AND OLD.status IN ('contracted', 'deposit_paid', 'delivered', 'complete'))
          OR EXISTS (SELECT 1 FROM public.event_vendor_payments p
                      WHERE p.vendor_id = OLD.vendor_id
                        AND p.vendor_confirmed_at IS NOT NULL
                        AND p.payment_refused_at IS NULL)) THEN
    RAISE EXCEPTION 'event_vendors: AGREED_PRICE_STANDS'
      USING ERRCODE = '23514', HINT = 'Ask the supplier for a change instead.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_an_agreed_price_is_not_moved() FROM PUBLIC, anon, authenticated;

-- Who writes is asked here, on the statement itself: inside the function it would always be the function's owner.
DROP TRIGGER IF EXISTS event_vendors_an_agreed_price_is_not_moved ON public.event_vendors;
CREATE TRIGGER event_vendors_an_agreed_price_is_not_moved
  BEFORE UPDATE OF total_cost_php ON public.event_vendors
  FOR EACH ROW
  WHEN (current_user IN ('authenticated', 'anon')
        AND OLD.marketplace_vendor_id IS NOT NULL
        AND COALESCE(OLD.total_cost_php, 0) <> 0
        AND COALESCE(NEW.total_cost_php, 0) <> OLD.total_cost_php)
  EXECUTE FUNCTION public.tg_an_agreed_price_is_not_moved();

-- ── a booking that was left is booked again by a new yes ─────────────────────────────────────────────────────────────
-- A shop's yes belongs to the booking it was given for. When the hosts take that booking back, the price is free again,
-- so the old yes can no longer book it: a signed-in session asks again, and the shop's answer books it.
CREATE OR REPLACE FUNCTION public.tg_an_old_yes_books_nothing()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF COALESCE(public.is_admin(), FALSE) THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'event_vendors: ASK_AGAIN'
    USING ERRCODE = '23514', HINT = 'Ask the supplier again. Their answer books it.';
END;
$$;
REVOKE ALL ON FUNCTION public.tg_an_old_yes_books_nothing() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS event_vendors_an_old_yes_books_nothing ON public.event_vendors;
CREATE TRIGGER event_vendors_an_old_yes_books_nothing
  BEFORE UPDATE OF status ON public.event_vendors
  FOR EACH ROW
  WHEN (current_user IN ('authenticated', 'anon')
        AND OLD.marketplace_vendor_id IS NOT NULL
        AND OLD.lock_agreed_at IS NOT NULL
        AND NEW.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
        AND OLD.status NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete'))
  EXECUTE FUNCTION public.tg_an_old_yes_books_nothing();

COMMIT;
