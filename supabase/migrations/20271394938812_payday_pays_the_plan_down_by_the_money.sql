/*
  THE PAYDAY FUNCTIONS PAY A PLAN DOWN BY THE MONEY (24 Dec 2026).

  A booking made from an accepted quote logs its payments without naming an instalment (`schedule_instance_seq` NULL).
  `vendor_payday_installments` and `clear_vendor_payment_plan` knew a paid instalment by that name alone, so a shop that
  had confirmed 7,000 read "0 received", and a plan paid in full could not be marked cleared. PR 9301 made the app fold
  the payments itself (`settleInstallments`, lib/vendor-service-payment-schedules.ts). This is the same fold in SQL:

    * a payment that names no instalment (or one the plan does not have) pays them down in the order they are paid;
    * a payment that names one stays on it, and what that one does not need carries on to the next;
    * part of an instalment is counted and leaves it due; logged and not yet confirmed is 'pending', never 'paid';
    * a refused payment pays nothing (the first payment's refusal stands on the booking, `deposit_declined_at`);
    * an instalment with no amount yet is paid only by a payment that names it, and nothing unnamed reaches past it.

  1. settle_plan_installments: the fold, pure. Twin of `settleInstallments`; the DB test holds them equal.
  2. plan_settlement: one booking's plan and payments through it.
  3. vendor_payday_installments: the latest body (20271233896417); only `confirmed` in arm 1 changes. Same columns, one row
     per instalment, so the app before and after this migration reads it unchanged. The app still splits a part-paid
     instalment in two on its own (`paydayRowsSettled`).
  4. clear_vendor_payment_plan: the latest body (20270202160007); only the gate changes. It is also stricter in one case,
     as the app already is: a small payment that names an instalment no longer passes for the whole of it.

  No data is changed, no price, no fee. Guard: apps/web/tests/db/payday-pays-the-plan-down-by-the-money.db.test.ts
*/

-- 1 · the fold
CREATE OR REPLACE FUNCTION public.settle_plan_installments(p_instances JSONB, p_payments JSONB)
RETURNS TABLE (seq INTEGER, state TEXT, received_php NUMERIC, pending_php NUMERIC)
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $function$
DECLARE
  r             RECORD;
  v_known       INTEGER[];
  v_pool        NUMERIC := 0;  -- confirmed money that names no instalment
  v_wait_pool   NUMERIC := 0;  -- logged money that names none
  v_got         NUMERIC;
  v_more        NUMERIC;
  v_left        NUMERIC;
  v_waits       NUMERIC;
BEGIN
  IF p_instances IS NULL OR jsonb_typeof(p_instances) <> 'array' THEN
    RETURN;
  END IF;
  SELECT COALESCE(array_agg((e->>'seq')::INTEGER), '{}') INTO v_known FROM jsonb_array_elements(p_instances) e;

  SELECT COALESCE(SUM(x.amount) FILTER (WHERE x.confirmed), 0), COALESCE(SUM(x.amount) FILTER (WHERE NOT x.confirmed), 0)
    INTO v_pool, v_wait_pool
    FROM jsonb_to_recordset(COALESCE(p_payments, '[]'::jsonb)) AS x(seq INTEGER, amount NUMERIC, confirmed BOOLEAN, refused BOOLEAN)
   WHERE (x.confirmed OR NOT x.refused)
     AND (x.seq IS NULL OR NOT x.seq = ANY (v_known));

  FOR r IN
    SELECT (e->>'seq')::INTEGER AS inst_seq,
           round((e->>'amount_php')::NUMERIC, 2) AS need,
           n.confirmed, n.waiting, n.any_confirmed, n.any_waiting
      FROM jsonb_array_elements(p_instances) WITH ORDINALITY AS t(e, o)
      CROSS JOIN LATERAL (
        SELECT COALESCE(SUM(x.amount) FILTER (WHERE x.confirmed), 0)     AS confirmed,
               COALESCE(SUM(x.amount) FILTER (WHERE NOT x.confirmed), 0) AS waiting,
               COALESCE(bool_or(x.confirmed), FALSE)                     AS any_confirmed,
               COALESCE(bool_or(NOT x.confirmed), FALSE)                 AS any_waiting
          FROM jsonb_to_recordset(COALESCE(p_payments, '[]'::jsonb)) AS x(seq INTEGER, amount NUMERIC, confirmed BOOLEAN, refused BOOLEAN)
         WHERE (x.confirmed OR NOT x.refused)
           AND x.seq = (e->>'seq')::INTEGER
      ) n
     -- The order a plan is paid in is its seq order: a date that disagrees never re-orders it (`orderPlanSteps`).
     ORDER BY (e->>'seq')::INTEGER, o
  LOOP
    seq := r.inst_seq;
    IF r.need IS NULL OR r.need <= 0 THEN
      state := CASE WHEN r.any_confirmed THEN 'paid' WHEN r.any_waiting THEN 'pending' ELSE 'due' END;
      received_php := 0;
      pending_php := 0;
      IF r.need IS NULL THEN
        v_pool := 0;
        v_wait_pool := 0;
      END IF;
      RETURN NEXT;
      CONTINUE;
    END IF;

    v_pool := v_pool + GREATEST(0, r.confirmed - r.need);
    v_got  := LEAST(r.need, r.confirmed);
    v_more := LEAST(v_pool, r.need - v_got);
    v_got  := v_got + v_more;
    v_pool := v_pool - v_more;

    v_left      := r.need - v_got;
    v_wait_pool := v_wait_pool + GREATEST(0, r.waiting - v_left);
    v_waits     := LEAST(v_left, r.waiting);
    v_more      := LEAST(v_wait_pool, v_left - v_waits);
    v_waits     := v_waits + v_more;
    v_wait_pool := v_wait_pool - v_more;

    state := CASE WHEN v_got >= r.need THEN 'paid' WHEN v_got + v_waits >= r.need THEN 'pending' ELSE 'due' END;
    received_php := v_got;
    pending_php := v_waits;
    RETURN NEXT;
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION public.settle_plan_installments(JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_plan_installments(JSONB, JSONB) TO service_role;
COMMENT ON FUNCTION public.settle_plan_installments(JSONB, JSONB) IS
  'Pure: how far payments [{seq, amount, confirmed, refused}] reach down a plan''s instalments. SQL twin of settleInstallments (apps/web/lib/vendor-service-payment-schedules.ts); the DB test holds the two equal.';

-- 2 · one booking
CREATE OR REPLACE FUNCTION public.plan_settlement(p_event_vendor_id UUID)
RETURNS TABLE (seq INTEGER, state TEXT, received_php NUMERIC, pending_php NUMERIC)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT s.seq, s.state, s.received_php, s.pending_php
    FROM public.event_vendor_payment_plan pl
    JOIN public.event_vendors ev
      ON ev.vendor_id = pl.event_vendor_id
    CROSS JOIN LATERAL public.settle_plan_installments(
      pl.instances_json,
      -- A payment as the app reads it (`planPaymentOf`, lib/plan-payments.ts).
      (SELECT jsonb_agg(jsonb_build_object(
                'seq', p.schedule_instance_seq,
                'amount', COALESCE(p.amount_php, 0),
                'confirmed', p.vendor_confirmed_at IS NOT NULL,
                'refused', p.payment_refused_at IS NOT NULL
                           OR (p.is_deposit_record AND p.vendor_confirmed_at IS NULL AND ev.deposit_declined_at IS NOT NULL)))
         FROM public.event_vendor_payments p
        WHERE p.vendor_id = pl.event_vendor_id)
    ) s
   WHERE pl.event_vendor_id = p_event_vendor_id;
$function$;

REVOKE ALL ON FUNCTION public.plan_settlement(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_settlement(UUID) TO service_role;
COMMENT ON FUNCTION public.plan_settlement(UUID) IS
  'One booking''s plan, each instalment with its state (paid, pending, due) and what was received and what waits. Internal: read by vendor_payday_installments and clear_vendor_payment_plan, which check who asks.';

-- 3 · the payday timeline
CREATE OR REPLACE FUNCTION public.vendor_payday_installments()
 RETURNS TABLE(event_vendor_id uuid, event_id uuid, event_name text, event_date date, seq integer, label text, amount_php numeric, due_date date, confirmed boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- ARM 1 — the frozen installment plan.
  SELECT
    ev.vendor_id                                   AS event_vendor_id,
    pl.event_id                                    AS event_id,
    e.display_name                                 AS event_name,
    e.event_date                                   AS event_date,
    (inst->>'seq')::INT                            AS seq,
    (inst->>'label')                               AS label,
    CASE
      WHEN inst->>'amount_php' IS NULL THEN NULL
      ELSE (inst->>'amount_php')::NUMERIC
    END                                            AS amount_php,
    CASE
      WHEN inst->>'due_date' IS NULL THEN NULL
      ELSE (inst->>'due_date')::DATE
    END                                            AS due_date,
    -- By the money, not by the instalment's number alone (public.plan_settlement).
    EXISTS (
      SELECT 1
      FROM public.plan_settlement(ev.vendor_id) s
      WHERE s.seq = (inst->>'seq')::INT
        AND s.state = 'paid'
    )                                              AS confirmed
  FROM public.vendor_profiles vp
  JOIN public.event_vendors ev
    ON ev.marketplace_vendor_id = vp.vendor_profile_id
  JOIN public.event_vendor_payment_plan pl
    ON pl.event_vendor_id = ev.vendor_id
  JOIN public.events e
    ON e.event_id = pl.event_id
  CROSS JOIN LATERAL jsonb_array_elements(pl.instances_json) AS inst
  WHERE vp.user_id = auth.uid()

  UNION ALL

  -- ARM 2 — a booking with no plan: the money actually logged, then the balance.
  SELECT
    b.vendor_id, b.event_id, b.display_name, b.event_date,
    r.seq, r.label, r.amount_php, r.due_date, r.confirmed
  FROM (
    SELECT ev.vendor_id, ev.event_id, ev.total_cost_php,
           ev.deposit_declined_at, ev.deposit_acknowledged_at,
           e.display_name, e.event_date
    FROM public.vendor_profiles vp
    JOIN public.event_vendors ev
      ON ev.marketplace_vendor_id = vp.vendor_profile_id
    JOIN public.events e
      ON e.event_id = ev.event_id
    WHERE vp.user_id = auth.uid()
      AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
      AND ev.archived_at IS NULL
      AND ev.voided_by_fraud IS NOT TRUE
      AND NOT EXISTS (
        SELECT 1 FROM public.event_vendor_payment_plan pl
         WHERE pl.event_vendor_id = ev.vendor_id
           -- A plan of `[]` is the documented "no schedule / direct-pay"
           -- snapshot: it yields no Arm-1 rows, so it must not hide Arm 2.
           AND jsonb_array_length(pl.instances_json) > 0
      )
  ) b
  CROSS JOIN LATERAL (
    WITH counted AS (
      SELECT p.payment_id, p.amount_php, p.paid_at, p.created_at, p.is_deposit_record,
             (p.vendor_confirmed_at IS NOT NULL
               OR p.payment_dispute_outcome IS NOT DISTINCT FROM 'payment_stands') AS is_confirmed
        FROM public.event_vendor_payments p
       WHERE p.vendor_id = b.vendor_id
         AND (p.payment_refused_at IS NULL OR p.payment_dispute_outcome = 'payment_stands')
         AND NOT (p.is_deposit_record
                  AND b.deposit_declined_at IS NOT NULL
                  AND b.deposit_acknowledged_at IS NULL)
    )
    SELECT (1000 + row_number() OVER (ORDER BY c.paid_at, c.created_at, c.payment_id))::INT AS seq,
           CASE WHEN c.is_deposit_record THEN 'Deposit' ELSE 'Payment' END
             || CASE WHEN c.is_confirmed THEN '' ELSE ' · awaiting your confirmation' END AS label,
           c.amount_php::NUMERIC AS amount_php,
           CASE WHEN c.is_confirmed THEN c.paid_at::DATE ELSE NULL END AS due_date,
           c.is_confirmed AS confirmed
      FROM counted c
    UNION ALL
    SELECT 9999, 'Balance',
           (b.total_cost_php - COALESCE((SELECT sum(amount_php) FROM counted), 0))::NUMERIC,
           NULL::DATE, false
     WHERE b.total_cost_php IS NOT NULL
       AND b.total_cost_php - COALESCE((SELECT sum(amount_php) FROM counted), 0) > 0
  ) r;
$function$;

REVOKE ALL ON FUNCTION public.vendor_payday_installments() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_payday_installments() TO authenticated;

-- 4 · "Mark payment cleared"
CREATE OR REPLACE FUNCTION public.clear_vendor_payment_plan(p_event_vendor_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event_id        UUID;
  v_marketplace_id  UUID;
  v_owns            BOOLEAN;
  v_already         TIMESTAMPTZ;
  v_unconfirmed     INTEGER;
BEGIN
  -- (a) Resolve the booking → its event + marketplace vendor.
  SELECT event_id, marketplace_vendor_id
    INTO v_event_id, v_marketplace_id
  FROM public.event_vendors
  WHERE vendor_id = p_event_vendor_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_marketplace_id IS NULL THEN
    -- No marketplace vendor on this booking (off-platform / manual vendor):
    -- there is no vendor account that could clear it.
    RAISE EXCEPTION 'not_a_marketplace_booking' USING ERRCODE = '42501';
  END IF;

  -- (b) Ownership gate: the CALLER must own that marketplace vendor.
  SELECT EXISTS (
    SELECT 1 FROM public.vendor_profiles
    WHERE vendor_profile_id = v_marketplace_id
      AND user_id = auth.uid()
  ) INTO v_owns;
  IF NOT v_owns THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;

  -- (a, cont.) Lock the plan row so a concurrent clear / unconfirmed check is a
  -- single-winner. The host-RLS read elsewhere is unaffected (definer write).
  SELECT cleared_at
    INTO v_already
  FROM public.event_vendor_payment_plan
  WHERE event_id = v_event_id
    AND event_vendor_id = p_event_vendor_id
  FOR UPDATE;
  IF NOT FOUND THEN
    -- No frozen plan at all (pre-PR-B booking / never locked). Nothing to clear.
    RAISE EXCEPTION 'no_payment_plan' USING ERRCODE = 'P0002';
  END IF;

  -- (d, early) Idempotent: a second clear (or a concurrent one waiting on the
  -- lock) no-ops once the first has stamped cleared_at.
  IF v_already IS NOT NULL THEN
    RETURN;
  END IF;

  -- (c) GATE: every instalment must be PAID by confirmed payments (public.plan_settlement), whether or not a payment
  -- names it. An empty plan yields no rows, so a no-schedule / direct-pay booking may be cleared at the shop's word.
  SELECT COUNT(*)
    INTO v_unconfirmed
  FROM public.plan_settlement(p_event_vendor_id) s
  WHERE s.state <> 'paid';
  IF v_unconfirmed > 0 THEN
    RAISE EXCEPTION
      'Cannot mark cleared — % installment(s) still need a confirmed payment.',
      v_unconfirmed
      USING ERRCODE = 'P0001';
  END IF;

  -- (d) Stamp the plan cleared. Precondition (cleared_at IS NULL) keeps this a
  -- single-winner even without the lock.
  UPDATE public.event_vendor_payment_plan
  SET cleared_at = NOW(),
      cleared_by = auth.uid(),
      updated_at = NOW()
  WHERE event_id = v_event_id
    AND event_vendor_id = p_event_vendor_id
    AND cleared_at IS NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.clear_vendor_payment_plan(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clear_vendor_payment_plan(UUID) TO authenticated;
