/*
  A CONFIRMED PAYMENT KEEPS ITS AMOUNT (walk, 24 Dec 2026).

  The app never lets a couple change or remove a payment the supplier has confirmed: `deletePayment`
  (app/dashboard/[eventId]/budget/actions.ts) refuses it, "a confirmed payment is the supplier's word as much as the
  hosts'" (owner, 3 Dec 2026, SIMPLEST BUDGET answer 8), and a first payment sent again changes only while unconfirmed.
  The database did not hold it. Seen on a local database, as the couple, straight through the API: a confirmed 7,000
  became a confirmed 30,000, and the same row could be deleted. Both sides' books and the receipt read that row.

  guard_vendor_payment_confirmation already fences the confirmation, the refusal and the settlement. This fences what was
  confirmed: how much, on what day, for which booking; and that the row stays.

  Who is not stopped, on purpose:
    * the supplier's and Setnayan's own functions (SECURITY DEFINER) and the server's service role: not a session role;
    * a cascade (the event or the supplier removed): it runs as the table's owner;
    * an admin's own session (`is_admin()`), as in the guard beside it.
  Method, reference, note, receipt and the instalment it names stay editable: none is what the supplier confirmed.

  No data is changed. Guard: apps/web/tests/db/a-confirmed-payment-keeps-its-amount.db.test.ts
*/
CREATE OR REPLACE FUNCTION public.keep_confirmed_vendor_payment()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.vendor_confirmed_at IS NOT NULL
     AND current_user IN ('authenticated', 'anon')
     AND NOT public.is_admin() THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'event_vendor_payments: a payment the supplier confirmed cannot be deleted'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.amount_php IS DISTINCT FROM OLD.amount_php
       OR NEW.paid_at IS DISTINCT FROM OLD.paid_at
       OR NEW.vendor_id IS DISTINCT FROM OLD.vendor_id
       OR NEW.event_id IS DISTINCT FROM OLD.event_id THEN
      RAISE EXCEPTION 'event_vendor_payments: a payment the supplier confirmed cannot be changed'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_keep_confirmed_vendor_payment ON public.event_vendor_payments;
CREATE TRIGGER trg_keep_confirmed_vendor_payment
  BEFORE UPDATE OR DELETE ON public.event_vendor_payments
  FOR EACH ROW EXECUTE FUNCTION public.keep_confirmed_vendor_payment();
