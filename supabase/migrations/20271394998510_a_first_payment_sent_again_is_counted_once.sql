/*
  A FIRST PAYMENT SENT AGAIN IS COUNTED ONCE (24 Dec 2026)

  The couple records their first payment (the deposit); the supplier says it never arrived; the couple logs the same
  money again as a SEPARATE payment and the supplier confirms that one. "The payment stands" on /admin/disputes then
  confirmed the first record too: ₱7,000 counted as ₱14,000. The instalment twin was closed by 20271394152610; that one
  could simply refuse the ruling, but here a refusal alone would leave the booking without its first-payment mark
  (`deposit_acknowledged_at`), and gifts, forms and the date hold wait for that mark.

  THE RULE: when a separate payment took its place, that payment BECOMES the first payment.
    · the later one is confirmed → the ruling moves "first payment" onto it, marks the first record as not received, and
      stamps the booking's mark exactly as it always did. Counted once; never stuck.
    · the later one still waits → nothing changes ('later_waits') until the supplier answers it.
    · "It did not arrive" while a confirmed later payment exists → nothing changes ('use_later'): it would leave the
      booking without its mark.
    · no later payment → unchanged, both outcomes.
  The supplier can still confirm the first record at any time, before the ruling (acknowledge) or after it (an ordinary
  payment), if both truly arrived.

  THE FEE DOES NOT MOVE. The mark lands at the same moment as before, so the same fee is made or found. The due day is
  counted from the couple's first record; that record is now marked refused, which would have pushed the day later, so
  `booking_fee_due_at` keeps counting a record that was replaced this way (`replaced_payment_id`, in the history table no
  session can write). For every other booking its answer is the same. No amount, rate or status is touched here.

  ALSO: refused_payments_sent_again no longer takes a first payment whose refusal stands on the BOOKING for a payment
  that arrived (its own row never carries the refusal).

  Built from the latest bodies: settle_vendor_deposit_dispute (20271177105435), booking_fee_due_at (20271384044129),
  refused_payments_sent_again (20271394152610).
  Guard: apps/web/tests/db/a-first-payment-sent-again-is-counted-once.db.test.ts
*/

-- 1 · the history remembers which record a later payment replaced
ALTER TABLE public.event_vendor_deposit_refusals ADD COLUMN IF NOT EXISTS replaced_payment_id UUID;
COMMENT ON COLUMN public.event_vendor_deposit_refusals.replaced_payment_id IS
  'The first-payment record a later separate payment replaced, by Setnayan''s ruling. Written only by settle_vendor_deposit_dispute; read by booking_fee_due_at so the fee''s due day does not move.';
CREATE INDEX IF NOT EXISTS event_vendor_deposit_refusals_replaced
  ON public.event_vendor_deposit_refusals (replaced_payment_id) WHERE replaced_payment_id IS NOT NULL;
ALTER TABLE public.event_vendor_deposit_refusals DROP CONSTRAINT IF EXISTS event_vendor_deposit_refusals_closed_by_check;
ALTER TABLE public.event_vendor_deposit_refusals ADD CONSTRAINT event_vendor_deposit_refusals_closed_by_check
  CHECK (closed_by IN ('couple_resent', 'supplier_confirmed', 'setnayan_ruled_it_stands',
                       'booking_deleted', 'cleared_by_service', 'later_payment_counts'));

-- 2 · the fee's due day: the same answer, also after a first payment was replaced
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
                 AND (p.payment_refused_at IS NULL
                      OR EXISTS (SELECT 1 FROM public.event_vendor_deposit_refusals h
                                  WHERE h.replaced_payment_id = p.payment_id)))
           ) AS at
  )
  SELECT CASE
           WHEN first_paid.at IS NULL THEN NULL
           ELSE (((first_paid.at AT TIME ZONE 'Asia/Manila')::date + 7) + TIME '12:00') AT TIME ZONE 'Asia/Manila'
         END
    FROM first_paid;
$$;

-- 3 · which payment took a refused one's place, now for the first payment too
CREATE OR REPLACE FUNCTION public.refused_payments_sent_again(p_payment_ids UUID[])
RETURNS TABLE (refused_payment_id UUID, payment_id UUID, amount_php NUMERIC, paid_at TIMESTAMPTZ, confirmed BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  WITH refused AS (
    SELECT p.payment_id, p.vendor_id, p.amount_php, p.created_at, p.is_deposit_record AS is_first, pl.steps,
           -- A first payment's refusal stands on the booking, never on its row.
           COALESCE(p.payment_refused_at, CASE WHEN p.is_deposit_record THEN ev.deposit_declined_at END) AS refused_at,
           -- The first payment is the plan's first instalment, named or not.
           COALESCE(p.schedule_instance_seq,
                    CASE WHEN p.is_deposit_record THEN (SELECT MIN((e->>'seq')::INTEGER) FROM jsonb_array_elements(pl.steps) e) END) AS seq
      FROM public.event_vendor_payments p
      JOIN public.event_vendors ev ON ev.vendor_id = p.vendor_id
      LEFT JOIN LATERAL (
        SELECT CASE WHEN jsonb_typeof(x.instances_json) = 'array' THEN x.instances_json ELSE '[]'::jsonb END AS steps
          FROM public.event_vendor_payment_plan x
         WHERE x.event_vendor_id = p.vendor_id
         LIMIT 1
      ) pl ON TRUE
     WHERE p.payment_id = ANY (p_payment_ids)
       AND p.vendor_confirmed_at IS NULL
  ),
  -- Money that arrived or may still arrive: confirmed, or logged and not refused (a first payment is refused on its booking).
  live AS (
    SELECT o.payment_id, o.vendor_id, o.amount_php, o.paid_at, o.created_at, o.schedule_instance_seq AS seq,
           o.vendor_confirmed_at IS NOT NULL AS confirmed, o.payment_dispute_outcome
      FROM public.event_vendor_payments o
      JOIN public.event_vendors ev ON ev.vendor_id = o.vendor_id
     WHERE o.vendor_id IN (SELECT r.vendor_id FROM refused r)
       AND (o.vendor_confirmed_at IS NOT NULL
            OR (o.payment_refused_at IS NULL AND NOT (o.is_deposit_record AND ev.deposit_declined_at IS NOT NULL)))
  )
  SELECT r.payment_id, n.payment_id, n.amount_php, n.paid_at::timestamptz, n.confirmed
    FROM refused r
    CROSS JOIN LATERAL (
      -- What its instalment asks for, and what the other payments naming it already bring.
      SELECT (SELECT (e->>'amount_php')::NUMERIC FROM jsonb_array_elements(r.steps) e WHERE (e->>'seq')::INTEGER = r.seq LIMIT 1) AS need,
             (SELECT COALESCE(SUM(o.amount_php), 0) FROM live o
               WHERE o.vendor_id = r.vendor_id AND o.payment_id <> r.payment_id AND o.seq = r.seq) AS others,
             (SELECT COALESCE(SUM(o.amount_php), 0) FROM live o
               WHERE o.vendor_id = r.vendor_id AND o.payment_id <> r.payment_id AND o.seq IS NULL
                 AND o.created_at >= r.refused_at) AS unnamed_since,
             -- Another instalment asks for exactly this amount, so an equal payment may be that one's.
             EXISTS (SELECT 1 FROM jsonb_array_elements(r.steps) e
                      WHERE (e->>'seq')::INTEGER IS DISTINCT FROM r.seq AND (e->>'amount_php')::NUMERIC = r.amount_php) AS twin
    ) inst
    CROSS JOIN LATERAL (
      SELECT o.payment_id, o.amount_php, o.paid_at, o.confirmed
        FROM live o
       WHERE o.vendor_id = r.vendor_id
         AND o.payment_id <> r.payment_id
         AND (
           -- the same money, logged after the refusal
           (o.amount_php = r.amount_php
             AND (o.created_at >= r.refused_at OR o.payment_dispute_outcome = 'payment_stands')
             AND (o.seq IS NULL OR r.seq IS NULL OR o.seq = r.seq))
           OR
           -- the same instalment, which cannot hold both
           (o.seq = r.seq AND (inst.need IS NULL OR inst.others + COALESCE(r.amount_php, 0) > inst.need))
           OR
           -- a first payment only: money that names no instalment fills the first one. Logged after the refusal and,
           -- together, at least as much; or the same amount logged as a second copy even before it.
           (r.is_first AND o.seq IS NULL
             AND ((o.created_at >= r.refused_at AND inst.unnamed_since >= r.amount_php)
                  OR (o.amount_php = r.amount_php AND NOT inst.twin)))
         )
       -- One the supplier has confirmed says the most; then the latest.
       ORDER BY o.confirmed DESC, o.created_at DESC, o.payment_id
       LIMIT 1
    ) n
   WHERE r.refused_at IS NOT NULL;
$function$;

REVOKE ALL ON FUNCTION public.refused_payments_sent_again(UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refused_payments_sent_again(UUID[]) TO service_role;
COMMENT ON FUNCTION public.refused_payments_sent_again(UUID[]) IS
  'For each refused payment, the payment that took its place (sent again), if any. Read by /admin/disputes and by settle_vendor_payment_dispute, which will not confirm a payment that was sent again.';

-- 4 · the ruling
CREATE OR REPLACE FUNCTION public.settle_vendor_deposit_dispute(
  p_event_vendor_id uuid,
  p_outcome         text,
  p_note            text DEFAULT NULL::text
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_declined_at TIMESTAMPTZ;
  v_settled_at  TIMESTAMPTZ;
  v_reason      TEXT;
  v_note        TEXT;
  v_rows        INTEGER;
  v_first       UUID;
  v_later       RECORD;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'settling a downpayment dispute is Setnayan-only'
      USING ERRCODE = '42501';
  END IF;

  IF p_outcome IS NULL OR p_outcome NOT IN ('payment_stands', 'not_received') THEN
    RAISE EXCEPTION 'unknown settlement outcome %', COALESCE(p_outcome, '(null)')
      USING ERRCODE = '22023';
  END IF;

  -- FOR UPDATE serializes two admins answering the same row at once; the loser
  -- re-reads and is caught by the idempotent branch below.
  SELECT deposit_declined_at, deposit_dispute_settled_at, deposit_decline_reason
    INTO v_declined_at, v_settled_at, v_reason
    FROM public.event_vendors
   WHERE vendor_id = p_event_vendor_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Nothing to settle: the supplier never refused, or the couple has already
  -- sent it again (which lifts the refusal and hands the question back to them).
  IF v_declined_at IS NULL THEN
    RETURN jsonb_build_object('status', 'no_dispute');
  END IF;
  IF v_settled_at IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'already');
  END IF;

  v_note := NULLIF(BTRIM(COALESCE(p_note, '')), '');
  IF v_note IS NOT NULL THEN
    v_note := LEFT(v_note, 500);
  END IF;

  -- 🔁 Did a separate payment take its place? Then this row must never be confirmed beside it.
  SELECT p.payment_id INTO v_first
    FROM public.event_vendor_payments p
   WHERE p.vendor_id = p_event_vendor_id AND p.is_deposit_record AND p.vendor_confirmed_at IS NULL
   FOR UPDATE;
  SELECT a.payment_id, a.amount_php, a.confirmed INTO v_later
    FROM public.refused_payments_sent_again(ARRAY[v_first]) a;
  IF FOUND THEN
    IF NOT v_later.confirmed THEN
      -- The supplier has not answered the later one yet. Nothing changes; the case closes once they have.
      RETURN jsonb_build_object('status', 'later_waits');
    END IF;
    IF p_outcome <> 'payment_stands' THEN
      -- "It did not arrive" alone would leave a booking whose first payment IS in without its mark.
      RETURN jsonb_build_object('status', 'use_later');
    END IF;

    -- The history row first: it carries what `booking_fee_due_at` needs, and the archive trigger then writes nothing.
    INSERT INTO public.event_vendor_deposit_refusals
      (event_vendor_id, event_id, vendor_name, refused_at, reason, refused_by_user_id,
       dispute_settled_at, dispute_outcome, dispute_note, dispute_settled_by_user_id,
       closed_by, closed_by_user_id, replaced_payment_id)
    SELECT ev.vendor_id, ev.event_id, ev.vendor_name, ev.deposit_declined_at,
           ev.deposit_decline_reason, ev.deposit_declined_by_user_id,
           NOW(), 'not_received', v_note, auth.uid(), 'later_payment_counts', auth.uid(), v_first
      FROM public.event_vendors ev
     WHERE ev.vendor_id = p_event_vendor_id
    ON CONFLICT (event_vendor_id, refused_at) DO UPDATE SET replaced_payment_id = EXCLUDED.replaced_payment_id;

    -- The first record becomes an ordinary payment that did not arrive. The supplier can still confirm it.
    UPDATE public.event_vendor_payments p
       SET is_deposit_record                  = FALSE,
           payment_refused_at                 = ev.deposit_declined_at,
           payment_refusal_reason             = ev.deposit_decline_reason,
           payment_refused_by_user_id         = ev.deposit_declined_by_user_id,
           payment_dispute_settled_at         = NOW(),
           payment_dispute_outcome            = 'not_received',
           payment_dispute_note               = v_note,
           payment_dispute_settled_by_user_id = auth.uid()
      FROM public.event_vendors ev
     WHERE p.payment_id = v_first AND ev.vendor_id = p_event_vendor_id;
    -- The later one is the first payment. The booking's mark follows below, exactly as when a payment stands.
    UPDATE public.event_vendor_payments SET is_deposit_record = TRUE WHERE payment_id = v_later.payment_id;
  END IF;

  IF p_outcome = 'payment_stands' THEN
    UPDATE public.event_vendors
       SET deposit_acknowledged_at        = NOW(),
           deposit_declined_at            = NULL,
           deposit_decline_reason         = NULL,
           deposit_declined_by_user_id    = NULL,
           deposit_dispute_settled_at         = NOW(),
           deposit_dispute_outcome            = 'payment_stands',
           deposit_dispute_note               = v_note,
           deposit_dispute_settled_by_user_id = auth.uid(),
           updated_at                     = NOW()
     WHERE vendor_id = p_event_vendor_id
       AND deposit_declined_at IS NOT NULL
       AND deposit_dispute_settled_at IS NULL;
  ELSE
    UPDATE public.event_vendors
       SET deposit_dispute_settled_at         = NOW(),
           deposit_dispute_outcome            = 'not_received',
           deposit_dispute_note               = v_note,
           deposit_dispute_settled_by_user_id = auth.uid(),
           updated_at                     = NOW()
     WHERE vendor_id = p_event_vendor_id
       AND deposit_declined_at IS NOT NULL
       AND deposit_dispute_settled_at IS NULL;
  END IF;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RETURN jsonb_build_object('status', 'already');
  END IF;

  -- The supplier's own words go back to the caller so the audit row can keep
  -- them verbatim: `payment_stands` is about to clear them from the row, and
  -- the audit log is where they survive.
  RETURN jsonb_build_object(
    'status', 'ok',
    'outcome', p_outcome,
    'claim', v_reason,
    'opened_at', v_declined_at)
    || CASE WHEN v_later.payment_id IS NULL THEN '{}'::jsonb
            ELSE jsonb_build_object('later_payment_id', v_later.payment_id, 'later_amount_php', v_later.amount_php) END;
END;
$function$;

REVOKE ALL ON FUNCTION public.settle_vendor_deposit_dispute(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.settle_vendor_deposit_dispute(UUID, TEXT, TEXT) TO authenticated, service_role;
