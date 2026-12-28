-- Everybody with a live seat on the shop's team reads which of its days are booked, closed or held, as the owner does.
-- A client's name and event stay with the people the client opens for (client_is_open_to_me); the day itself is always
-- there. Somebody who is not on the team is refused, never answered with an empty calendar. Safe to run twice.

-- Is the caller the shop's own server, its owner, or somebody with a live seat? Anybody else is refused.
CREATE OR REPLACE FUNCTION public.assert_reads_shop_days(p_vendor_profile_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     AND NOT EXISTS (SELECT 1 FROM public.vendor_profiles vp
                      WHERE vp.vendor_profile_id = p_vendor_profile_id AND vp.user_id = auth.uid())
     AND p_vendor_profile_id NOT IN (SELECT public.current_vendor_ids()) THEN
    RAISE EXCEPTION 'not_your_shop' USING ERRCODE = '42501';
  END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.assert_reads_shop_days(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assert_reads_shop_days(uuid) TO service_role;

-- The days Setnayan bookings hold. For a client who doesn't open for the caller: the day and its schedule only.
CREATE OR REPLACE FUNCTION public.shop_booked_days(p_vendor_profile_id uuid)
 RETURNS TABLE(pool_booking_id uuid, vendor_profile_id uuid, pool_id uuid, booked_date date, event_id uuid, event_vendor_id uuid, takes_seat boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
BEGIN
  PERFORM public.assert_reads_shop_days(p_vendor_profile_id);
  RETURN QUERY
  WITH held AS (
    SELECT pb.*
      FROM public.vendor_schedule_pool_bookings pb
     WHERE pb.vendor_profile_id = p_vendor_profile_id
       AND pb.released_at IS NULL
  ), mine AS MATERIALIZED (
    SELECT e.event_id
      FROM (SELECT DISTINCT h.event_id FROM held h) e
     WHERE COALESCE(auth.role() = 'service_role', FALSE)
        OR public.client_is_open_to_me(p_vendor_profile_id, e.event_id)
  )
  SELECT h.pool_booking_id, h.vendor_profile_id, h.pool_id, h.booked_date,
         m.event_id,
         CASE WHEN m.event_id IS NOT NULL THEN h.event_vendor_id END,
         -- A by-the-piece booking is listed on its day and takes no seat (as schedule_pool_taken_on counts).
         vs.availability_style IS DISTINCT FROM 'piece'
    FROM held h
    LEFT JOIN mine m ON m.event_id = h.event_id
    LEFT JOIN public.event_vendors ev ON ev.vendor_id = h.event_vendor_id
    LEFT JOIN public.vendor_services vs ON vs.vendor_service_id = ev.service_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.shop_booked_days(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shop_booked_days(uuid) TO authenticated, service_role;

-- The days the shop closed itself and its bookings from outside. An Account Manager reads no name or reason; the
-- contact and the note stay with the owner and the managers, who read them today.
CREATE OR REPLACE FUNCTION public.shop_closed_days(p_vendor_profile_id uuid)
 RETURNS TABLE(block_id uuid, vendor_profile_id uuid, pool_id uuid, block_source text, block_label text, client_name text, client_contact text, client_note text, client_time time, blocked_at timestamptz, blocked_until timestamptz, repeat_rule text, repeat_until date, day_part text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_runs  BOOLEAN;
  v_names BOOLEAN;
BEGIN
  PERFORM public.assert_reads_shop_days(p_vendor_profile_id);
  v_runs := COALESCE(auth.role() = 'service_role', FALSE)
         OR p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids());
  v_names := v_runs OR EXISTS (
    SELECT 1 FROM public.vendor_team_members tm
     WHERE tm.vendor_profile_id = p_vendor_profile_id
       AND tm.user_id = auth.uid()
       AND tm.deactivated_at IS NULL
       AND tm.role <> 'agent');
  RETURN QUERY
  SELECT b.block_id, b.vendor_profile_id, b.pool_id, b.block_source,
         CASE WHEN v_names THEN b.block_label ELSE 'Unavailable' END,
         CASE WHEN v_names THEN b.client_name END,
         CASE WHEN v_runs THEN b.client_contact END,
         CASE WHEN v_runs THEN b.client_note END,
         b.client_time, b.blocked_at, b.blocked_until, b.repeat_rule, b.repeat_until, b.day_part
    FROM public.vendor_calendar_blocks b
   WHERE b.vendor_profile_id = p_vendor_profile_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.shop_closed_days(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shop_closed_days(uuid) TO authenticated, service_role;

-- The days the shop holds or approves itself. Its private note stays with the owner and the managers.
CREATE OR REPLACE FUNCTION public.shop_held_days(p_vendor_profile_id uuid)
 RETURNS TABLE(day_state_id uuid, vendor_profile_id uuid, pool_id uuid, state_date date, day_state text, note text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_runs BOOLEAN;
BEGIN
  PERFORM public.assert_reads_shop_days(p_vendor_profile_id);
  v_runs := COALESCE(auth.role() = 'service_role', FALSE)
         OR p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids());
  RETURN QUERY
  SELECT s.day_state_id, s.vendor_profile_id, s.pool_id, s.state_date, s.day_state, CASE WHEN v_runs THEN s.note END
    FROM public.vendor_calendar_day_states s
   WHERE s.vendor_profile_id = p_vendor_profile_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.shop_held_days(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shop_held_days(uuid) TO authenticated, service_role;

-- The schedules those days are counted on: a published shop's open ones are public already; before that, its own team
-- reads the same ones. A schedule that was put away stays with the owner.
DROP POLICY IF EXISTS vendor_schedule_pools_team_read ON public.vendor_schedule_pools;
CREATE POLICY vendor_schedule_pools_team_read ON public.vendor_schedule_pools
  FOR SELECT TO authenticated USING (is_active = TRUE AND vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS vendor_schedule_pool_categories_team_read ON public.vendor_schedule_pool_categories;
CREATE POLICY vendor_schedule_pool_categories_team_read ON public.vendor_schedule_pool_categories
  FOR SELECT TO authenticated USING (vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS vendor_schedule_calendar_services_team_read ON public.vendor_schedule_calendar_services;
CREATE POLICY vendor_schedule_calendar_services_team_read ON public.vendor_schedule_calendar_services
  FOR SELECT TO authenticated USING (vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS vendor_service_halls_team_read ON public.vendor_service_halls;
CREATE POLICY vendor_service_halls_team_read ON public.vendor_service_halls
  FOR SELECT TO authenticated USING (vendor_profile_id IN (SELECT public.current_vendor_ids()));
