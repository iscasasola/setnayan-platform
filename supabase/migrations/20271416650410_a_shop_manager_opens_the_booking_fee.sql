-- A Shop Manager opens the booking fee of the shop he manages, the way its owner does. Reading only: the bill stays the
-- owner's, nobody else may change, cancel or add one, and every other order stays as private as it was.
-- One added read rule beside the ones that stand. Safe to run twice.

-- The booking fees of the shops I run. The bill and its fee must both name the shop; who it is billed to plays no part.
-- Not for a celebration I am part of myself: there the event's own rule on orders decides.
CREATE OR REPLACE FUNCTION public.my_shops_fee_order_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT o.order_id
    FROM public.booking_fee_charges c
    JOIN public.orders o
      ON o.service_key = 'vendor_booking_fee__' || c.charge_id::text
     AND o.vendor_profile_id = c.vendor_profile_id
   WHERE c.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
     AND NOT EXISTS (
       SELECT 1 FROM public.event_members m
        WHERE m.event_id = o.event_id AND m.user_id = auth.uid()
     );
$function$;
REVOKE ALL ON FUNCTION public.my_shops_fee_order_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_shops_fee_order_ids() TO authenticated, service_role;

DROP POLICY IF EXISTS orders_shop_fee_read ON public.orders;
CREATE POLICY orders_shop_fee_read ON public.orders
  FOR SELECT TO authenticated
  USING (order_id IN (SELECT public.my_shops_fee_order_ids()));
