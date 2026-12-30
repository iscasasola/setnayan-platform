-- A shop's planning steps are its own.
--
-- A supplier reads the planning steps it added itself: its owner, its Shop Managers, and an Account or Branch Manager for
-- the clients given to them (`event_preparation_items_own_clients_only`, unchanged).
-- Every supplier screen already asks for just those. The hosts read all of theirs, as before
-- (`event_prep_items_couple_all`). Whoever coordinates the event reads its steps on their own seat, while that seat is on
-- and has the schedule; a step that names an amount, in its own field or typed in
-- its words, follows the same rule as every other amount (`money_hidden_event_ids`, `chat_text_has_money`).
-- No row is changed or removed.

ALTER POLICY event_prep_items_vendor_read ON public.event_preparation_items
  USING (vendor_profile_id IN (SELECT public.current_vendor_ids('agent'))
      OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()));

ALTER POLICY event_prep_items_vendor_delete ON public.event_preparation_items
  USING (vendor_profile_id IN (SELECT public.current_vendor_ids('agent')));

ALTER POLICY event_prep_items_vendor_insert ON public.event_preparation_items
  WITH CHECK (
    vendor_profile_id IN (SELECT public.current_vendor_ids('agent'))
    AND event_id IN (SELECT t.event_id FROM public.chat_threads t
                      WHERE t.vendor_profile_id IN (SELECT public.current_vendor_ids('agent'))
                        AND t.inquiry_status = 'accepted'::public.chat_inquiry_status)
    AND source_tag::text = 'vendor_prep'
    AND created_by = (SELECT auth.uid())
    AND completed_at IS NULL
  );

DROP POLICY IF EXISTS event_prep_items_coordinator_read ON public.event_preparation_items;
CREATE POLICY event_prep_items_coordinator_read ON public.event_preparation_items
  FOR SELECT TO authenticated
  USING (
    event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
    AND NOT (event_id IN (SELECT public.switched_off_event_ids()))
    AND NOT (event_id IN (SELECT public.seat_closed_event_ids('schedule')))
    AND (
      NOT (event_id IN (SELECT public.money_hidden_event_ids()))
      OR (amount_php IS NULL
          AND NOT COALESCE(public.chat_text_has_money(label), FALSE)
          AND NOT COALESCE(public.chat_text_has_money(notes), FALSE))
    )
  );
