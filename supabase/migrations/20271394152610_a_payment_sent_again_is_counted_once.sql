/*
  A PAYMENT SENT AGAIN IS COUNTED ONCE (walk, 24 Dec 2026)

  A supplier refuses a payment ("this never reached me"). The couple sends it again: that is a NEW row, the supplier
  confirms it, and the refused one stays open on /admin/disputes. `settle_vendor_payment_dispute(…, 'payment_stands')`
  looked at the refused row alone and confirmed it as well, so one ₱7,000 payment counted as ₱14,000 and ran on into the
  next instalment. Proved by the DB test below on the old body.

  WHAT CHANGES
  1. refused_payments_sent_again(uuid[]): for each refused payment, the later payment that took its place, if any.
       a. same booking, same amount, not refused, and logged after the refusal (or it is an earlier copy that Setnayan
          already ruled stands), unless the two name different instalments; or
       b. it names the same instalment, and the instalment cannot hold both (or its amount is not known).
     One that still waits for the supplier counts too: it may be confirmed a minute later.
  2. settle_vendor_payment_dispute: the latest body (20271222394035), with one gate. 'payment_stands' on such a payment
     changes nothing and answers {status: 'paid_again', again: {…}}. 'not_received' still closes it.

  NOT CHANGED: who may settle (a full admin), the supplier's own confirm, the deposit, any fee, any price, any row.
  Guard: apps/web/tests/db/a-payment-sent-again-is-counted-once.db.test.ts
*/

CREATE OR REPLACE FUNCTION public.refused_payments_sent_again(p_payment_ids UUID[])
RETURNS TABLE (refused_payment_id UUID, payment_id UUID, amount_php NUMERIC, paid_at TIMESTAMPTZ, confirmed BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT r.payment_id, n.payment_id, n.amount_php, n.paid_at::timestamptz, n.vendor_confirmed_at IS NOT NULL
    FROM public.event_vendor_payments r
    CROSS JOIN LATERAL (
      -- What the instalment it names asks for, and what the other payments naming it already bring.
      SELECT (SELECT (e->>'amount_php')::NUMERIC
                FROM public.event_vendor_payment_plan pl
                CROSS JOIN LATERAL jsonb_array_elements(
                  CASE WHEN jsonb_typeof(pl.instances_json) = 'array' THEN pl.instances_json ELSE '[]'::jsonb END) e
               WHERE pl.event_vendor_id = r.vendor_id
                 AND (e->>'seq')::INTEGER = r.schedule_instance_seq
               LIMIT 1) AS need,
             (SELECT COALESCE(SUM(o.amount_php), 0)
                FROM public.event_vendor_payments o
               WHERE o.vendor_id = r.vendor_id
                 AND o.payment_id <> r.payment_id
                 AND o.schedule_instance_seq = r.schedule_instance_seq
                 AND (o.vendor_confirmed_at IS NOT NULL OR o.payment_refused_at IS NULL)) AS others
    ) inst
    CROSS JOIN LATERAL (
      SELECT o.payment_id, o.amount_php, o.paid_at, o.vendor_confirmed_at
        FROM public.event_vendor_payments o
       WHERE o.vendor_id = r.vendor_id
         AND o.payment_id <> r.payment_id
         AND (o.vendor_confirmed_at IS NOT NULL OR o.payment_refused_at IS NULL)
         AND (
           (o.amount_php = r.amount_php
             AND (o.created_at >= r.payment_refused_at OR o.payment_dispute_outcome = 'payment_stands')
             AND (o.schedule_instance_seq IS NULL OR r.schedule_instance_seq IS NULL
                  OR o.schedule_instance_seq = r.schedule_instance_seq))
           OR
           (o.schedule_instance_seq = r.schedule_instance_seq
             AND (inst.need IS NULL OR inst.others + COALESCE(r.amount_php, 0) > inst.need))
         )
       -- One the supplier has confirmed says the most; then the latest.
       ORDER BY (o.vendor_confirmed_at IS NOT NULL) DESC, o.created_at DESC, o.payment_id
       LIMIT 1
    ) n
   WHERE r.payment_id = ANY (p_payment_ids)
     AND r.payment_refused_at IS NOT NULL;
$function$;

REVOKE ALL ON FUNCTION public.refused_payments_sent_again(UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refused_payments_sent_again(UUID[]) TO service_role;
COMMENT ON FUNCTION public.refused_payments_sent_again(UUID[]) IS
  'For each refused payment, the payment that took its place (sent again), if any. Read by /admin/disputes and by settle_vendor_payment_dispute, which will not confirm a payment that was sent again.';

CREATE OR REPLACE FUNCTION public.settle_vendor_payment_dispute(
  p_payment_id uuid,
  p_outcome    text,
  p_note       text DEFAULT NULL::text
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_refused_at TIMESTAMPTZ;
  v_settled_at TIMESTAMPTZ;
  v_reason     TEXT;
  v_note       TEXT;
  v_rows       INTEGER;
  v_again      JSONB;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'settling a payment dispute is Setnayan-only'
      USING ERRCODE = '42501';
  END IF;

  IF p_outcome IS NULL OR p_outcome NOT IN ('payment_stands', 'not_received') THEN
    RAISE EXCEPTION 'unknown settlement outcome %', COALESCE(p_outcome, '(null)')
      USING ERRCODE = '22023';
  END IF;

  SELECT payment_refused_at, payment_dispute_settled_at, payment_refusal_reason
    INTO v_refused_at, v_settled_at, v_reason
    FROM public.event_vendor_payments
   WHERE payment_id = p_payment_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'payment_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_refused_at IS NULL THEN
    RETURN jsonb_build_object('status', 'no_dispute');
  END IF;
  IF v_settled_at IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'already');
  END IF;

  v_note := NULLIF(BTRIM(COALESCE(p_note, '')), '');
  IF v_note IS NOT NULL THEN
    v_note := LEFT(v_note, 500);
  END IF;

  IF p_outcome = 'payment_stands' THEN
    -- 🔁 The couple sent this payment again: standing the first one too would count one payment twice. Nothing changes;
    -- the supplier can still confirm the first one themselves if both arrived.
    SELECT to_jsonb(a) - 'refused_payment_id' INTO v_again
      FROM public.refused_payments_sent_again(ARRAY[p_payment_id]) a;
    IF v_again IS NOT NULL THEN
      RETURN jsonb_build_object('status', 'paid_again', 'again', v_again);
    END IF;
    UPDATE public.event_vendor_payments
       SET vendor_confirmed_at               = NOW(),
           vendor_confirmed_by               = auth.uid(),
           payment_refused_at                = NULL,
           payment_refusal_reason            = NULL,
           payment_refused_by_user_id        = NULL,
           payment_dispute_settled_at         = NOW(),
           payment_dispute_outcome            = 'payment_stands',
           payment_dispute_note               = v_note,
           payment_dispute_settled_by_user_id = auth.uid()
     WHERE payment_id = p_payment_id
       AND payment_refused_at IS NOT NULL
       AND payment_dispute_settled_at IS NULL;
  ELSE
    UPDATE public.event_vendor_payments
       SET payment_dispute_settled_at         = NOW(),
           payment_dispute_outcome            = 'not_received',
           payment_dispute_note               = v_note,
           payment_dispute_settled_by_user_id = auth.uid()
     WHERE payment_id = p_payment_id
       AND payment_refused_at IS NOT NULL
       AND payment_dispute_settled_at IS NULL;
  END IF;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RETURN jsonb_build_object('status', 'already');
  END IF;

  -- The supplier's words go back so the audit row keeps them verbatim:
  -- `payment_stands` clears them from the row.
  RETURN jsonb_build_object(
    'status', 'ok',
    'outcome', p_outcome,
    'claim', v_reason,
    'opened_at', v_refused_at);
END;
$function$;

REVOKE ALL ON FUNCTION public.settle_vendor_payment_dispute(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.settle_vendor_payment_dispute(uuid, text, text) TO authenticated, service_role;
