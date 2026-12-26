-- a_story_photo_answer_is_the_hosts_and_the_shops
-- A photo a shop shared for the event's story, and the hosts' answer to it, are read by the hosts and that shop.
-- The public story reads its accepted photos on the server, as before.
DROP POLICY IF EXISTS event_supplier_story_shares_shop_read ON public.event_supplier_story_shares;
CREATE POLICY event_supplier_story_shares_shop_read
  ON public.event_supplier_story_shares FOR SELECT TO authenticated
  USING (
    vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
    OR vendor_profile_id IN (SELECT public.current_vendor_ids())
    OR event_id IN (SELECT public.current_couple_event_ids())
    OR (SELECT public.is_admin())
  );
