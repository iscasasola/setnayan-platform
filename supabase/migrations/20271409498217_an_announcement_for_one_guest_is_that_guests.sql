-- an_announcement_for_one_guest_is_that_guests
-- 1 · An announcement for one guest is read by that guest and the hosts' side: the hosts, a coordinator or helper whose Guest
-- list is not Off, an admin, and whoever sent it. An announcement to everybody is read as before. The rule only narrows
-- the reading rules beside it. The Event Hub reads a guest's own notice with the server's key, and is not asked.
DROP POLICY IF EXISTS one_guest_read_coordinator_broadcasts ON public.coordinator_broadcasts;
CREATE POLICY one_guest_read_coordinator_broadcasts ON public.coordinator_broadcasts AS RESTRICTIVE FOR SELECT TO authenticated
  USING (target_guest_id IS NULL
         OR target_guest_id IN (SELECT public.current_user_guest_ids())
         OR sender_user_id = (SELECT auth.uid())
         OR (SELECT public.is_admin())
         OR event_id IN (SELECT public.current_couple_event_ids())
         OR ((event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
              OR event_id IN (SELECT public.current_moderator_event_ids()))
             AND event_id NOT IN (SELECT public.seat_closed_event_ids('guest_list'))));

-- 2 · Which guest a shop scanned is of the guest list: a seat whose Guest list is not open to it reads only the rows of a
-- shop it belongs to. This takes the place of the rule of 20271409478336, which asked the same of a coordinator the hosts
-- switched Off, and asks it of a booked supplier's own seat too. The hosts and a coordinator at work read as before.
DROP POLICY IF EXISTS so_read_supplier_scan_claims ON public.supplier_scan_claims;
CREATE POLICY so_read_supplier_scan_claims ON public.supplier_scan_claims AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('guest_list'))
         OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
