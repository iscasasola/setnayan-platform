-- THE FEE WAITS FOR A PAYMENT THAT CAME (owner, 2 Jan 2027, DECISION_LOG).
--
-- A booking fee is due 7 days after the hosts' first payment (20271384044129). When the shop answers that this payment
-- never arrived, the fee went on being due. Now:
--   1 · the FIRST such answer on a booking takes the due date away. From the second on, the date stays until Setnayan
--       decides; "it did not arrive" from Setnayan takes it away whichever answer it was;
--   2 · the hosts record it again, or Setnayan decides that it arrived: 7 days from that moment;
--   3 · the shop says itself that it arrived after all: the days it had left when it answered, at least 2;
--   4 · any other payment that is not refused counts from its own day, as before.
-- An answer on a payment after the first one counts as an answer on the booking, so the second one is the second one.
-- The answers of a booking before this one (`set_aside`) are not this booking's.
--
-- `booking_fee_restamp_due` writes the date, and only on a bill that is still open. It holds four things:
--   · a date that stands never moves to an earlier day, and no day that is over is ever written: a bill without a date
--     gets at least 2 days;
--   · while a payment of the fee itself is being checked, the date stands still; if that payment is refused, it is read again;
--   · a date Setnayan gave when it said "the booking is not off" never goes away and never moves to an earlier day;
--   · two changes at the same moment stand in a row: the bill is locked first, then the date is read.
-- No amount, rate or status is touched. No new table, column or policy. Idempotent.

CREATE OR REPLACE FUNCTION public.booking_fee_due_at(p_event_vendor_id UUID)
RETURNS TIMESTAMPTZ
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH b AS (
    SELECT ev.deposit_acknowledged_at AS acknowledged_at, ev.deposit_declined_at AS declined_at, ev.deposit_dispute_outcome AS outcome,
           COALESCE((SELECT MAX(s.closed_at) FROM public.event_vendor_deposit_refusals s
                      WHERE s.event_vendor_id = ev.vendor_id AND s.closed_by = 'set_aside'), '-infinity') AS began
      FROM public.event_vendors ev WHERE ev.vendor_id = p_event_vendor_id
  ),
  -- The "never arrived" answers on the first payment that have ended, in this booking.
  ended AS (
    SELECT h.refused_at, h.closed_at, h.closed_by, h.dispute_outcome
      FROM public.event_vendor_deposit_refusals h, b
     WHERE h.event_vendor_id = p_event_vendor_id
       AND h.closed_by NOT IN ('set_aside', 'cleared_by_service')
       AND h.refused_at > b.began
  ),
  -- The first answer of all, whichever payment it was on.
  first_answer AS (
    SELECT MIN(a.at) AS at FROM (
      SELECT e.refused_at AS at FROM ended e
      UNION ALL SELECT b.declined_at FROM b WHERE b.acknowledged_at IS NULL
      UNION ALL SELECT p.payment_refused_at FROM public.event_vendor_payments p, b
                 WHERE p.vendor_id = p_event_vendor_id AND p.payment_refused_at > b.began) a
  ),
  -- The ones that took the date away.
  took AS (
    SELECT e.refused_at, e.closed_at, e.closed_by FROM ended e, first_answer f
     WHERE e.dispute_outcome IS NOT DISTINCT FROM 'not_received' OR e.refused_at = f.at
  ),
  first_paid AS (
    SELECT MIN(CASE
             WHEN p.is_deposit_record THEN COALESCE(back.at, p.created_at)
             -- The only answer of this booking was on this payment, and Setnayan decided that it arrived.
             WHEN p.payment_dispute_outcome = 'payment_stands' AND f.at IS NULL THEN GREATEST(p.created_at, p.payment_dispute_settled_at)
             ELSE p.created_at END) AS at
      FROM public.event_vendor_payments p
      CROSS JOIN b
      CROSS JOIN first_answer f
      LEFT JOIN LATERAL (
        -- The last of them that has ended says from when the days count.
        SELECT CASE
                 WHEN t.closed_by = 'supplier_confirmed' THEN
                   -- As if the first day stood so many days before this press as it did before the answer (5 at most: 2 are left).
                   t.closed_at - make_interval(days => LEAST(5, GREATEST(0,
                     (t.refused_at AT TIME ZONE 'Asia/Manila')::date
                     - (GREATEST(p.created_at,
                                 (SELECT MAX(x.closed_at) FROM took x
                                   WHERE x.closed_at >= p.created_at AND x.closed_at <= t.refused_at
                                     AND x.closed_by IN ('couple_resent', 'setnayan_ruled_it_stands')))
                          AT TIME ZONE 'Asia/Manila')::date)))
                 ELSE t.closed_at
               END AS at
          FROM took t
         WHERE t.closed_at >= p.created_at
           AND t.closed_by IN ('couple_resent', 'supplier_confirmed', 'setnayan_ruled_it_stands')
         ORDER BY t.closed_at DESC
         LIMIT 1
      ) back ON TRUE
     WHERE p.vendor_id = p_event_vendor_id
       -- A payment after the first one that is refused now.
       AND (p.payment_refused_at IS NULL
            OR (p.payment_refused_at > b.began AND p.payment_refused_at > f.at
                AND p.payment_dispute_outcome IS DISTINCT FROM 'not_received'))
       -- The first payment: its answer stands on the booking, never on its row.
       AND NOT (p.is_deposit_record AND b.declined_at IS NOT NULL AND b.acknowledged_at IS NULL
                AND (b.outcome IS NOT DISTINCT FROM 'not_received' OR b.declined_at = f.at))
  ),
  started AS (
    SELECT LEAST((SELECT b.acknowledged_at FROM b), (SELECT fp.at FROM first_paid fp)) AS at
  )
  SELECT CASE
           WHEN started.at IS NULL THEN NULL
           ELSE (((started.at AT TIME ZONE 'Asia/Manila')::date + 7) + TIME '12:00') AT TIME ZONE 'Asia/Manila'
         END
    FROM started;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_due_at(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_due_at(UUID) TO service_role;

DROP FUNCTION IF EXISTS public.booking_fee_restamp_due(UUID);
-- `p_days_left`: the shop took back its own answer on a payment after the first one. Read only when the bill has no date.
CREATE OR REPLACE FUNCTION public.booking_fee_restamp_due(p_event_vendor_id UUID, p_days_left INTEGER DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
           WHEN v_due IS NULL THEN c.off_check_answer IS DISTINCT FROM 'not_off' AND NOT public.booking_fee_money_was_sent(c.charge_id)
           WHEN v_due > c.expires_at AND (v_due AT TIME ZONE 'Asia/Manila')::date >= v_today
             THEN NOT public.booking_fee_money_was_sent(c.charge_id)
           ELSE FALSE
         END;
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_restamp_due(UUID, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_restamp_due(UUID, INTEGER) TO service_role;

CREATE OR REPLACE FUNCTION public.booking_fee_due_follows_the_payments()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_left INTEGER;
BEGIN
  -- Never let a fee stamp undo the couple's payment record: a hiccup here is logged, not raised.
  BEGIN
    IF TG_OP = 'DELETE' THEN
      PERFORM public.booking_fee_restamp_due(OLD.vendor_id);
    ELSE
      IF TG_OP = 'UPDATE' AND NOT NEW.is_deposit_record AND OLD.payment_refused_at IS NOT NULL AND NEW.payment_refused_at IS NULL
         AND NEW.payment_dispute_outcome IS DISTINCT FROM 'payment_stands' THEN
        v_left := 7 - ((OLD.payment_refused_at AT TIME ZONE 'Asia/Manila')::date - (OLD.created_at AT TIME ZONE 'Asia/Manila')::date);
      END IF;
      PERFORM public.booking_fee_restamp_due(NEW.vendor_id, v_left);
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
DROP TRIGGER IF EXISTS booking_fee_due_follows_the_payments ON public.event_vendor_payments;
CREATE TRIGGER booking_fee_due_follows_the_payments
  AFTER INSERT OR DELETE OR UPDATE OF payment_refused_at, payment_dispute_outcome, vendor_id ON public.event_vendor_payments
  FOR EACH ROW EXECUTE FUNCTION public.booking_fee_due_follows_the_payments();

CREATE OR REPLACE FUNCTION public.booking_fee_due_follows_the_confirmation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.deposit_acknowledged_at IS DISTINCT FROM OLD.deposit_acknowledged_at
     OR NEW.deposit_declined_at IS DISTINCT FROM OLD.deposit_declined_at
     OR NEW.deposit_dispute_outcome IS DISTINCT FROM OLD.deposit_dispute_outcome THEN
    BEGIN
      PERFORM public.booking_fee_restamp_due(NEW.vendor_id);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'booking_fee_due_follows_the_confirmation: %', SQLERRM;
    END;
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS booking_fee_due_follows_the_confirmation ON public.event_vendors;
CREATE TRIGGER booking_fee_due_follows_the_confirmation
  AFTER UPDATE OF deposit_acknowledged_at, deposit_declined_at, deposit_dispute_outcome ON public.event_vendors
  FOR EACH ROW EXECUTE FUNCTION public.booking_fee_due_follows_the_confirmation();

-- The history row of an answer that ended is written after the booking's own triggers ran: one more look when it lands.
CREATE OR REPLACE FUNCTION public.booking_fee_due_follows_an_ended_refusal()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.closed_by IS DISTINCT FROM 'booking_deleted' THEN
    BEGIN
      PERFORM public.booking_fee_restamp_due(NEW.event_vendor_id);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'booking_fee_due_follows_an_ended_refusal: %', SQLERRM;
    END;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_due_follows_an_ended_refusal() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS booking_fee_due_follows_an_ended_refusal ON public.event_vendor_deposit_refusals;
CREATE TRIGGER booking_fee_due_follows_an_ended_refusal
  AFTER INSERT ON public.event_vendor_deposit_refusals
  FOR EACH ROW EXECUTE FUNCTION public.booking_fee_due_follows_an_ended_refusal();

-- A payment of the fee itself that is refused, or an online one that did not go through: the date is read again.
CREATE OR REPLACE FUNCTION public.booking_fee_due_after_a_payment_that_failed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_booking UUID;
BEGIN
  BEGIN
    SELECT c.event_vendor_id INTO v_booking
      FROM public.orders o JOIN public.booking_fee_charges c ON o.service_key = 'vendor_booking_fee__' || c.charge_id::text
     WHERE o.order_id = NEW.order_id AND c.kind = 'primary' AND c.status = 'pending';
    PERFORM public.booking_fee_restamp_due(v_booking);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'booking_fee_due_after_a_payment_that_failed: %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.booking_fee_due_after_a_payment_that_failed() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS booking_fee_due_after_a_payment_that_failed ON public.payments;
CREATE TRIGGER booking_fee_due_after_a_payment_that_failed
  AFTER UPDATE OF status ON public.payments
  FOR EACH ROW WHEN (NEW.status = 'rejected' AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.booking_fee_due_after_a_payment_that_failed();
DROP TRIGGER IF EXISTS booking_fee_due_after_a_payment_that_failed ON public.maya_checkouts;
CREATE TRIGGER booking_fee_due_after_a_payment_that_failed
  AFTER UPDATE OF status ON public.maya_checkouts
  FOR EACH ROW WHEN (OLD.status = 'queued' AND NEW.status IN ('failed', 'cancelled', 'expired'))
  EXECUTE FUNCTION public.booking_fee_due_after_a_payment_that_failed();

-- Open bills of bookings that already had such an answer take the date this rule gives. A paid bill is not touched.
DO $$
DECLARE v_id UUID;
BEGIN
  FOR v_id IN
    SELECT DISTINCT c.event_vendor_id
      FROM public.booking_fee_charges c
     WHERE c.kind = 'primary' AND c.status = 'pending' AND c.event_vendor_id IS NOT NULL
       AND (EXISTS (SELECT 1 FROM public.event_vendors ev WHERE ev.vendor_id = c.event_vendor_id AND ev.deposit_declined_at IS NOT NULL)
            OR EXISTS (SELECT 1 FROM public.event_vendor_deposit_refusals h WHERE h.event_vendor_id = c.event_vendor_id))
  LOOP
    PERFORM public.booking_fee_restamp_due(v_id);
  END LOOP;
END $$;
