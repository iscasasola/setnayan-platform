-- The bills of a shop (its plan, seats, branches, tools and gifts) open for whoever runs the shop: its owner and an
-- unpaused Shop Manager, whichever of them started the bill. Reading only: a bill stays with whoever started it, nobody
-- else may change, cancel or add one. What a shop buys from Setnayan is keyed `vendor_…`; no other order is one of its
-- bills, and the booking fee and every other order stay as they were. Safe to run twice.
CREATE OR REPLACE FUNCTION public.my_shops_bill_order_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT o.order_id
    FROM public.orders o
   WHERE o.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
     AND o.event_id IS NULL
     AND o.service_key LIKE 'vendor\_%';
$function$;
REVOKE ALL ON FUNCTION public.my_shops_bill_order_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_shops_bill_order_ids() TO authenticated, service_role;

DROP POLICY IF EXISTS orders_shop_bill_read ON public.orders;
CREATE POLICY orders_shop_bill_read ON public.orders
  FOR SELECT TO authenticated
  USING (event_id IS NULL AND vendor_profile_id IS NOT NULL AND service_key LIKE 'vendor\_%' AND order_id IN (SELECT public.my_shops_bill_order_ids()));
