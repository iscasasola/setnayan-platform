-- who_changes_the_ways_to_give
-- The e-gift methods hold the accounts guests send money to. They are added, changed and removed by the hosts and by a
-- working coordinator whose Budget & payments is open (moderator_area_level, the answer money_hidden_event_ids gives).
-- A limited helper, a supplier's seat and a coordinator who is switched off read them as before and change none.

-- The events on which this person's seat may not change the methods. Asked of the seat itself, so it holds whatever
-- kind of membership stands beside it. A host has no seat here, and neither does an admin.
CREATE OR REPLACE FUNCTION public.egift_methods_closed_event_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT m.event_id
    FROM public.event_moderators m
   WHERE m.user_id = auth.uid()
     AND m.accepted_at IS NOT NULL
     AND m.removed_at IS NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.event_members c
        WHERE c.event_id = m.event_id AND c.user_id = m.user_id AND c.member_type = 'couple')
     AND NOT COALESCE(public.is_admin(), FALSE)
     AND (public.moderator_area_level(m.event_id, 'budget') IS NULL
          OR public.is_limited_helper(m.event_id)
          OR m.role_subtype IN ('viewer', 'family_helper')
          OR public.seat_is_a_suppliers(m.event_id, m.user_id)
          OR public.supplier_proposes_only_for(m.event_id, m.user_id)
          OR public.seat_is_switched_off(m.event_id, m.user_id));
$function$;
REVOKE ALL ON FUNCTION public.egift_methods_closed_event_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.egift_methods_closed_event_ids() TO authenticated, service_role;

DROP POLICY IF EXISTS egift_methods_open_insert ON public.event_egift_methods;
CREATE POLICY egift_methods_open_insert ON public.event_egift_methods AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (event_id NOT IN (SELECT public.egift_methods_closed_event_ids()));
DROP POLICY IF EXISTS egift_methods_open_update ON public.event_egift_methods;
CREATE POLICY egift_methods_open_update ON public.event_egift_methods AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (event_id NOT IN (SELECT public.egift_methods_closed_event_ids()))
  WITH CHECK (event_id NOT IN (SELECT public.egift_methods_closed_event_ids()));
DROP POLICY IF EXISTS egift_methods_open_delete ON public.event_egift_methods;
CREATE POLICY egift_methods_open_delete ON public.event_egift_methods AS RESTRICTIVE FOR DELETE TO authenticated
  USING (event_id NOT IN (SELECT public.egift_methods_closed_event_ids()));
