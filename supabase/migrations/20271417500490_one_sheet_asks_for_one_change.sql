-- A change order's own id may come from the sheet that asks for it, so one sheet sent twice is one row (the primary key
-- refuses the second). The row policies are unchanged: they still decide who may ask, for which booking.
GRANT INSERT (change_order_id) ON public.vendor_change_orders TO authenticated;
