-- orders_follow_the_budget_area
-- An event's orders are read by its hosts and by a seat whose Budget & payments the hosts opened. A person's own order
-- stays theirs. The same rule as every other amount: money_hidden_event_ids().
DROP POLICY IF EXISTS orders_owner_read ON public.orders;
CREATE POLICY orders_owner_read ON public.orders
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_admin())
    OR (
      event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
      AND event_id NOT IN (SELECT public.money_hidden_event_ids())
      AND (user_id IS NULL OR public.is_event_member(event_id, user_id))
    )
  );
