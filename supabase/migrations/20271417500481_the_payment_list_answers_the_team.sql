-- THE PAYMENTS OF A SHOP'S CLIENTS, for everybody of the shop who may see them. The function answered the shop's own login
-- alone, so a Shop Manager's Money page read as if nothing had come in.
--   owner, Shop Manager              every client of the shop asked about
--   Account Manager, Branch Manager  the clients given to them (my_given_clients), never another
--   Helper, Marketing, Event Crew    none
-- With no shop named it answers as before: the caller's own shops. A person of two shops never reads both as one.
-- Reads only. No amount, no fee and no row changes.
DROP FUNCTION public.vendor_payday_installments();
CREATE FUNCTION public.vendor_payday_installments(p_vendor_profile_id uuid DEFAULT NULL)  -- CHANGED: the shop asked about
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
  WHERE vp.vendor_profile_id IN (   -- CHANGED: was `vp.user_id = auth.uid()`; the shop first, then whose clients
            SELECT o.vendor_profile_id FROM public.vendor_profiles o
             WHERE o.user_id = auth.uid() AND (p_vendor_profile_id IS NULL OR o.vendor_profile_id = p_vendor_profile_id)
            UNION
            SELECT m FROM public.current_vendor_ids('agent') m WHERE m = p_vendor_profile_id)
    AND (
      (vp.user_id = auth.uid() AND (p_vendor_profile_id IS NULL OR vp.vendor_profile_id = p_vendor_profile_id))
      OR (vp.vendor_profile_id = p_vendor_profile_id AND (
            vp.vendor_profile_id IN (SELECT public.current_vendor_ids('admin'))
            OR (vp.vendor_profile_id, ev.event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)))
    )
    -- Registered after the event: nothing on a plan is asked for. Money that was logged still shows, from ARM 2.
    AND ev.work_credit_id IS NULL

  UNION ALL

  -- ARM 2 — a booking with no plan: the money actually logged, then the balance.
  SELECT
    b.vendor_id, b.event_id, b.display_name, b.event_date,
    r.seq, r.label, r.amount_php, r.due_date, r.confirmed
  FROM (
    SELECT ev.vendor_id, ev.event_id, ev.total_cost_php, ev.work_credit_id,
           ev.deposit_declined_at, ev.deposit_acknowledged_at,
           e.display_name, e.event_date
    FROM public.vendor_profiles vp
    JOIN public.event_vendors ev
      ON ev.marketplace_vendor_id = vp.vendor_profile_id
    JOIN public.events e
      ON e.event_id = ev.event_id
    WHERE vp.vendor_profile_id IN (   -- CHANGED: was `vp.user_id = auth.uid()`; the shop first, then whose clients
              SELECT o.vendor_profile_id FROM public.vendor_profiles o
               WHERE o.user_id = auth.uid() AND (p_vendor_profile_id IS NULL OR o.vendor_profile_id = p_vendor_profile_id)
              UNION
              SELECT m FROM public.current_vendor_ids('agent') m WHERE m = p_vendor_profile_id)
      AND (
        (vp.user_id = auth.uid() AND (p_vendor_profile_id IS NULL OR vp.vendor_profile_id = p_vendor_profile_id))
        OR (vp.vendor_profile_id = p_vendor_profile_id AND (
              vp.vendor_profile_id IN (SELECT public.current_vendor_ids('admin'))
              OR (vp.vendor_profile_id, ev.event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)))
      )
      AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
      AND ev.archived_at IS NULL
      AND ev.voided_by_fraud IS NOT TRUE
      AND (ev.work_credit_id IS NOT NULL OR NOT EXISTS (
        SELECT 1 FROM public.event_vendor_payment_plan pl
         WHERE pl.event_vendor_id = ev.vendor_id
           -- A plan of `[]` is the documented "no schedule / direct-pay"
           -- snapshot: it yields no Arm-1 rows, so it must not hide Arm 2.
           AND jsonb_array_length(pl.instances_json) > 0
      ))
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
       AND b.work_credit_id IS NULL
       AND b.total_cost_php - COALESCE((SELECT sum(amount_php) FROM counted), 0) > 0
  ) r;
$function$;

REVOKE ALL ON FUNCTION public.vendor_payday_installments(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_payday_installments(uuid) TO authenticated, service_role;
