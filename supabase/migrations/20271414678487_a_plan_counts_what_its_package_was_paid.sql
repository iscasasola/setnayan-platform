-- A payment plan counts what was paid on its package.
--
-- A payment logged on a line inside a booked package is paid on that package, and the app counts it on the package's main
-- line, once (lib/package-money.ts). plan_settlement still read the main line's own payments only, so the page could say
-- "all paid" while "Mark payment cleared" was refused. It now reads both, with the app's own rule:
--
--   * only while the package is booked, and only lines that are on the list and not voided;
--   * a payment from a line names none of the plan's instalments, so it pays them down in the order they are paid;
--   * "Not received" counts nothing, whether it stands on the payment or, for a first payment, on the line.
--
-- clear_vendor_payment_plan, vendor_payday_installments (the "confirmed" of a planned row) and the two functions that
-- follow a quote read this function and need no change. Without such a payment the answer is the same as before. No
-- payment, price or plan that is stored is changed.

CREATE OR REPLACE FUNCTION public.plan_settlement(p_event_vendor_id uuid)
 RETURNS TABLE(seq integer, state text, received_php numeric, pending_php numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT s.seq, s.state, s.received_php, s.pending_php
    FROM public.event_vendor_payment_plan pl
    JOIN public.event_vendors ev
      ON ev.vendor_id = pl.event_vendor_id
    CROSS JOIN LATERAL public.settle_plan_installments(
      pl.instances_json,
      -- A payment as the app reads it (`planPaymentOf`, lib/plan-payments.ts; `countedOnMainLine`, lib/package-money.ts).
      (SELECT jsonb_agg(jsonb_build_object(
                'seq', CASE WHEN p.vendor_id = ev.vendor_id THEN p.schedule_instance_seq END,
                'amount', COALESCE(p.amount_php, 0),
                'confirmed', p.vendor_confirmed_at IS NOT NULL,
                'refused', p.payment_refused_at IS NOT NULL
                           OR (p.is_deposit_record AND p.vendor_confirmed_at IS NULL AND own.deposit_declined_at IS NOT NULL)))
         FROM public.event_vendor_payments p
         JOIN public.event_vendors own
           ON own.vendor_id = p.vendor_id
        WHERE own.vendor_id = ev.vendor_id
           OR (ev.package_role = 'anchor'
               AND ev.archived_at IS NULL
               AND ev.voided_by_fraud IS NOT TRUE
               AND own.package_role = 'covered'
               AND own.event_vendor_package_id = ev.event_vendor_package_id
               AND own.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
               AND own.archived_at IS NULL
               AND own.voided_by_fraud IS NOT TRUE))
    ) s
   WHERE pl.event_vendor_id = p_event_vendor_id;
$function$;
