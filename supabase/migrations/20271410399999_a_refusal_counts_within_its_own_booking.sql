-- A refusal counts within its own booking.
--
-- `refused_payments_sent_again` says which payment took a refused one's place. It looked at every payment of the supplier,
-- so when a supplier was let go and booked again, a payment of the new booking with the same amount was read as the old one
-- sent again, and the question about the old one could not be answered with "the payment stands".
--
-- Now a refused payment is compared only when it was refused in the booking that stands. The same amount sent again within
-- one booking is still found. The function is the one that runs today with that one condition; nothing else in it moved,
-- and no row is rewritten.

CREATE OR REPLACE FUNCTION public.refused_payments_sent_again(p_payment_ids UUID[])
RETURNS TABLE (refused_payment_id UUID, payment_id UUID, amount_php NUMERIC, paid_at TIMESTAMPTZ, confirmed BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  WITH refused AS (
    SELECT p.payment_id, p.vendor_id, p.amount_php, p.created_at, p.is_deposit_record AS is_first, pl.steps, began.at AS booking_began,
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
      -- When this booking began, as far as the rows keep it: its ask (a package's ask stands on its main line), its package,
      -- or the moment the first payment of the booking before it was set aside. Nothing kept: no limit, as before.
      LEFT JOIN LATERAL (
        SELECT GREATEST(
                 (SELECT MAX(line.lock_requested_at) FROM public.event_vendors line
                   WHERE line.vendor_id = ev.vendor_id
                      OR (line.event_vendor_package_id = ev.event_vendor_package_id AND line.package_role IS DISTINCT FROM 'covered')),
                 (SELECT b.created_at FROM public.event_vendor_packages b WHERE b.booking_id = ev.event_vendor_package_id),
                 (SELECT MAX(h.closed_at) FROM public.event_vendor_deposit_refusals h
                   WHERE h.event_vendor_id = ev.vendor_id AND h.closed_by = 'cleared_by_service')) AS at
      ) began ON TRUE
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
   WHERE r.refused_at IS NOT NULL
     -- Refused in an earlier booking of this supplier: a payment of this booking is not that one sent again.
     AND (r.booking_began IS NULL OR r.refused_at >= r.booking_began);
$function$;
REVOKE ALL ON FUNCTION public.refused_payments_sent_again(UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refused_payments_sent_again(UUID[]) TO service_role;
