-- The shop's own times on an event (call, arrive, done) are set by whoever may change the client: the owner, a Shop Manager,
-- or the person who holds the client. The rest of the shop goes on reading them. The same two rules as before
-- (20271346335702) with that one line added; the booking-fee rules beside them, the reads and the rows are untouched.

DROP POLICY IF EXISTS supplier_own_times_shop_insert ON public.supplier_own_times;
CREATE POLICY supplier_own_times_shop_insert
  ON public.supplier_own_times FOR INSERT TO authenticated
  WITH CHECK (
    (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()))
    AND event_id IN (SELECT public.current_vendor_booked_event_ids())
    AND updated_by = (SELECT auth.uid())
    AND public.may_change_client(vendor_profile_id, event_id)
  );

DROP POLICY IF EXISTS supplier_own_times_shop_update ON public.supplier_own_times;
CREATE POLICY supplier_own_times_shop_update
  ON public.supplier_own_times FOR UPDATE TO authenticated
  USING (
    (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()))
    AND event_id IN (SELECT public.current_vendor_booked_event_ids())
    AND public.may_change_client(vendor_profile_id, event_id)
  )
  WITH CHECK (
    (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()))
    AND event_id IN (SELECT public.current_vendor_booked_event_ids())
    AND updated_by = (SELECT auth.uid())
    AND public.may_change_client(vendor_profile_id, event_id)
  );
