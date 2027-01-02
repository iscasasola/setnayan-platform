-- only_the_hosts_change_the_ways_to_give
-- The ways to give are added, changed and removed by the hosts. Every other seat on the event reads them.

-- 1 · A gift record is corrected by the same seats as before: the rule of 20271408397215, kept under its own name, because
-- the list it asked now names every seat that is not a host.
CREATE OR REPLACE FUNCTION public.gift_records_closed_event_ids()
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
REVOKE ALL ON FUNCTION public.gift_records_closed_event_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gift_records_closed_event_ids() TO authenticated, service_role;

DROP POLICY IF EXISTS event_gift_records_open_update ON public.event_gift_records;
CREATE POLICY event_gift_records_open_update ON public.event_gift_records AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (event_id NOT IN (SELECT public.gift_records_closed_event_ids()));

-- 2 · The events on which this person's seat may not change the ways to give: every event where they hold a seat and are
-- not a host. The three writing rules on event_egift_methods ask this list as before. An admin is not named.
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
     AND NOT COALESCE(public.is_admin(), FALSE);
$function$;
REVOKE ALL ON FUNCTION public.egift_methods_closed_event_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.egift_methods_closed_event_ids() TO authenticated, service_role;
