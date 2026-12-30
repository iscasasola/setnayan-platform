-- A FIRST PAYMENT THE HOSTS REMOVE IS NOT RECORDED ANY MORE (30 Dec 2026).
--
-- A first payment is two things: its row in `event_vendor_payments` and the mark on the booking
-- (`event_vendors.deposit_recorded_at`, with its amount, its picture and its way to pay). Removing the row left the mark, so the
-- hosts could not record it again, and the shop was still asked to confirm a payment that was not there.
--
-- Now the mark goes with the row, in one step, for whoever removes it:
--   · never when the shop has confirmed the first payment, and never when it answered "Not received" (that record is
--     what Setnayan settles the question from): a person's own session is refused, as for every other payment;
--   · the day this record held goes back to the shop, as when a first record fails; a day a settled booking fee holds
--     stays held;
--   · the booking itself stays as it was agreed;
--   · the booking fee's due date ends with it, because it counts from the hosts' first payment
--     (`booking_fee_due_follows_the_payments`): recorded again, it counts from then.
-- `acknowledge_vendor_deposit` and `reject_vendor_deposit` already answer `not_recorded` without the mark.
-- No new table, column, policy or grant.

CREATE OR REPLACE FUNCTION public.first_payment_row_takes_its_mark()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ev public.event_vendors%ROWTYPE;
BEGIN
  -- The booking or the event itself is being deleted: there is nothing to put back.
  IF pg_trigger_depth() > 1 THEN RETURN OLD; END IF;

  SELECT * INTO v_ev FROM public.event_vendors WHERE vendor_id = OLD.vendor_id FOR UPDATE;
  IF NOT FOUND OR v_ev.deposit_recorded_at IS NULL THEN RETURN OLD; END IF;

  IF v_ev.deposit_acknowledged_at IS NOT NULL OR v_ev.deposit_declined_at IS NOT NULL THEN
    IF COALESCE(auth.role(), '') IN ('authenticated', 'anon') THEN
      RAISE EXCEPTION 'event_vendor_payments: a first payment the supplier answered cannot be deleted'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  UPDATE public.event_vendors
     SET deposit_recorded_at  = NULL,
         deposit_paid_php     = NULL,
         deposit_proof_url    = NULL,
         deposit_method_id    = NULL,
         deposit_method_label = NULL,
         updated_at           = NOW()
   WHERE vendor_id = OLD.vendor_id;

  UPDATE public.vendor_schedule_pool_bookings b
     SET released_at = NOW(), release_reason = 'status_downgrade'
   WHERE b.event_vendor_id = OLD.vendor_id
     AND b.released_at IS NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.booking_fee_charges c
        WHERE c.event_vendor_id = OLD.vendor_id
          AND c.status IN ('paid', 'waived_free5', 'waived_import', 'waived_promo', 'waived_launch', 'carried_over'));

  RETURN OLD;
END;
$function$;

REVOKE ALL ON FUNCTION public.first_payment_row_takes_its_mark() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_first_payment_row_takes_its_mark ON public.event_vendor_payments;
CREATE TRIGGER trg_first_payment_row_takes_its_mark
  BEFORE DELETE ON public.event_vendor_payments
  FOR EACH ROW WHEN (OLD.is_deposit_record)
  EXECUTE FUNCTION public.first_payment_row_takes_its_mark();
