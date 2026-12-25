-- a_supplier_sees_the_parts_opened_to_it
-- "They only see these specific parts" (owner, 8 Nov 2026). A supplier the hosts open a part of the event to reads that
-- part, what its own shop holds, and what every booked supplier sees. It proposes changes; it does not make them. The
-- booked coordinator, the hosts' own planner, a helper and a host whose own shop is booked are where they were
-- (`seat_is_a_suppliers`, 20271402568674).

-- The caller's events where this part is not open to their seat. NULL = something that belongs to no part.
CREATE OR REPLACE FUNCTION public.seat_closed_event_ids(p_area text)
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
     AND public.seat_is_a_suppliers(m.event_id, m.user_id)
     AND (p_area IS NULL OR public.moderator_area_level(m.event_id, p_area) IS NULL);
$function$;
COMMENT ON FUNCTION public.seat_closed_event_ids(text) IS
  'The caller''s events where this part (NULL = no part) is not open to their seat.';
REVOKE ALL ON FUNCTION public.seat_closed_event_ids(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seat_closed_event_ids(text) TO authenticated, service_role;

-- Whose seats these are, for the screens: the shop, and `coordination` = it does coordination and is not booked for it yet.
CREATE OR REPLACE FUNCTION public.supplier_seats(p_event_id uuid)
RETURNS TABLE(user_id uuid, vendor_profile_id uuid, shop_name text, coordination boolean)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT DISTINCT ON (m.user_id)
         m.user_id, vp.vendor_profile_id, vp.business_name, public.services_make_a_coordinator(vp.services)
    FROM public.event_moderators m
   CROSS JOIN LATERAL (
         SELECT own.vendor_profile_id FROM public.vendor_profiles own WHERE own.user_id = m.user_id
         UNION
         SELECT tm.vendor_profile_id FROM public.vendor_team_members tm WHERE tm.user_id = m.user_id AND tm.deactivated_at IS NULL) mine
    JOIN public.vendor_profiles vp ON vp.vendor_profile_id = mine.vendor_profile_id
   WHERE m.event_id = p_event_id
     AND public.seat_is_a_suppliers(m.event_id, m.user_id)
     AND (EXISTS (SELECT 1 FROM public.event_vendors ev
                   WHERE ev.event_id = p_event_id AND ev.marketplace_vendor_id = vp.vendor_profile_id)
          OR EXISTS (SELECT 1 FROM public.chat_threads t
                      WHERE t.event_id = p_event_id AND t.kind = 'supplier' AND t.vendor_profile_id = vp.vendor_profile_id))
   ORDER BY m.user_id, public.services_make_a_coordinator(vp.services) DESC, vp.vendor_profile_id;
$function$;
COMMENT ON FUNCTION public.supplier_seats(uuid) IS
  'The supplier seats of an event (`seat_is_a_suppliers`): the shop, and whether it does coordination and is not booked for it yet.';
REVOKE ALL ON FUNCTION public.supplier_seats(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.supplier_seats(uuid) TO service_role;

-- To change: a supplier's seat is asked the same question as a limited helper, by every rule and action.
CREATE OR REPLACE FUNCTION public.is_limited_helper(p_event_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.event_moderators m
    WHERE m.event_id = p_event_id
      AND m.user_id = auth.uid()
      AND m.accepted_at IS NOT NULL
      AND m.removed_at IS NULL
      AND (
        m.role_subtype = 'viewer'
        OR (m.permissions_json ->> 'access_level') = 'limited'
      )
  )
  OR p_event_id IN (SELECT public.seat_closed_event_ids(NULL));
$function$;
-- A shop's own acts on its own booking stay the shop's, whatever its seat on the event.
DO $do$
DECLARE r record; v_own text := ' OR (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()))';
BEGIN
  FOR r IN SELECT c.relname, p.polname, p.polcmd,
                  pg_get_expr(p.polqual, p.polrelid) AS q, pg_get_expr(p.polwithcheck, p.polrelid) AS w
             FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
            WHERE c.relnamespace = 'public'::regnamespace
              AND p.polname IN ('lh_ro_upd_vendor_reviews', 'lh_ro_ins_event_appointments', 'lh_ro_upd_event_appointments')
  LOOP
    IF COALESCE(r.q, r.w) !~ 'current_vendor_profile_ids' THEN
      EXECUTE format('ALTER POLICY %I ON public.%I ', r.polname, r.relname)
           || CASE WHEN r.q IS NOT NULL THEN ' USING (' || r.q || v_own || ')' ELSE '' END
           || CASE WHEN r.w IS NOT NULL THEN ' WITH CHECK (' || r.w || v_own || ')' ELSE '' END;
    END IF;
  END LOOP;
END $do$;
-- To read: a part that is not open is closed; a shop's own rows stay readable to it.
DROP POLICY IF EXISTS pt_read_booking_handovers ON public.booking_handovers;
CREATE POLICY pt_read_booking_handovers ON public.booking_handovers AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('vendors')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS pt_read_coordinator_feature_recommendations ON public.coordinator_feature_recommendations;
CREATE POLICY pt_read_coordinator_feature_recommendations ON public.coordinator_feature_recommendations AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_event_action_log ON public.event_action_log;
CREATE POLICY pt_read_event_action_log ON public.event_action_log AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_event_appointments ON public.event_appointments;
CREATE POLICY pt_read_event_appointments ON public.event_appointments AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('vendors')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS pt_read_event_category_decisions ON public.event_category_decisions;
CREATE POLICY pt_read_event_category_decisions ON public.event_category_decisions AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('vendors')));
DROP POLICY IF EXISTS pt_read_event_checklist_items ON public.event_checklist_items;
CREATE POLICY pt_read_event_checklist_items ON public.event_checklist_items AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_event_editorial ON public.event_editorial;
CREATE POLICY pt_read_event_editorial ON public.event_editorial AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('invitations')));
DROP POLICY IF EXISTS pt_read_event_egift_methods ON public.event_egift_methods;
CREATE POLICY pt_read_event_egift_methods ON public.event_egift_methods AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_event_floor_booths ON public.event_floor_booths;
CREATE POLICY pt_read_event_floor_booths ON public.event_floor_booths AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('seat_plan')));
DROP POLICY IF EXISTS pt_read_event_floor_signs ON public.event_floor_signs;
CREATE POLICY pt_read_event_floor_signs ON public.event_floor_signs AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('seat_plan')));
DROP POLICY IF EXISTS pt_read_event_gift_records ON public.event_gift_records;
CREATE POLICY pt_read_event_gift_records ON public.event_gift_records AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_event_manual_vendors ON public.event_manual_vendors;
CREATE POLICY pt_read_event_manual_vendors ON public.event_manual_vendors AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('vendors')));
DROP POLICY IF EXISTS pt_read_event_meaningful_dates ON public.event_meaningful_dates;
CREATE POLICY pt_read_event_meaningful_dates ON public.event_meaningful_dates AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_event_paperwork ON public.event_paperwork;
CREATE POLICY pt_read_event_paperwork ON public.event_paperwork AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_event_recaps ON public.event_recaps;
CREATE POLICY pt_read_event_recaps ON public.event_recaps AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('photos')));
DROP POLICY IF EXISTS pt_read_event_schedule_suggestions ON public.event_schedule_suggestions;
CREATE POLICY pt_read_event_schedule_suggestions ON public.event_schedule_suggestions AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('schedule')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS pt_read_event_shot_list_items ON public.event_shot_list_items;
CREATE POLICY pt_read_event_shot_list_items ON public.event_shot_list_items AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('photos')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS pt_read_event_std_views ON public.event_std_views;
CREATE POLICY pt_read_event_std_views ON public.event_std_views AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('invitations')));
DROP POLICY IF EXISTS pt_read_event_vendor_working_notes ON public.event_vendor_working_notes;
CREATE POLICY pt_read_event_vendor_working_notes ON public.event_vendor_working_notes AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_event_walkthrough_zones ON public.event_walkthrough_zones;
CREATE POLICY pt_read_event_walkthrough_zones ON public.event_walkthrough_zones AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('seat_plan')));
DROP POLICY IF EXISTS pt_read_event_wish_items ON public.event_wish_items;
CREATE POLICY pt_read_event_wish_items ON public.event_wish_items AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_guest_checkins ON public.guest_checkins;
CREATE POLICY pt_read_guest_checkins ON public.guest_checkins AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('guest_list')));
DROP POLICY IF EXISTS pt_read_guest_columns ON public.guest_columns;
CREATE POLICY pt_read_guest_columns ON public.guest_columns AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('guest_list')));
DROP POLICY IF EXISTS pt_read_guest_groups ON public.guest_groups;
CREATE POLICY pt_read_guest_groups ON public.guest_groups AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('guest_list')));
DROP POLICY IF EXISTS pt_read_guest_message_blocks ON public.guest_message_blocks;
CREATE POLICY pt_read_guest_message_blocks ON public.guest_message_blocks AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('guest_list')));
DROP POLICY IF EXISTS pt_read_guest_souvenir_claims ON public.guest_souvenir_claims;
CREATE POLICY pt_read_guest_souvenir_claims ON public.guest_souvenir_claims AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('guest_list')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS pt_read_hub_guest_views ON public.hub_guest_views;
CREATE POLICY pt_read_hub_guest_views ON public.hub_guest_views AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('invitations')));
DROP POLICY IF EXISTS pt_read_hub_visitor_buckets ON public.hub_visitor_buckets;
CREATE POLICY pt_read_hub_visitor_buckets ON public.hub_visitor_buckets AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('invitations')));
DROP POLICY IF EXISTS pt_read_invitation_widgets ON public.invitation_widgets;
CREATE POLICY pt_read_invitation_widgets ON public.invitation_widgets AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('invitations')));
DROP POLICY IF EXISTS pt_read_kwento_assignments ON public.kwento_assignments;
CREATE POLICY pt_read_kwento_assignments ON public.kwento_assignments AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('photos')));
DROP POLICY IF EXISTS pt_read_live_studio_highlights ON public.live_studio_highlights;
CREATE POLICY pt_read_live_studio_highlights ON public.live_studio_highlights AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_live_studio_overlay_settings ON public.live_studio_overlay_settings;
CREATE POLICY pt_read_live_studio_overlay_settings ON public.live_studio_overlay_settings AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_live_studio_roam_zones ON public.live_studio_roam_zones;
CREATE POLICY pt_read_live_studio_roam_zones ON public.live_studio_roam_zones AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_live_watch_venue_checks ON public.live_watch_venue_checks;
CREATE POLICY pt_read_live_watch_venue_checks ON public.live_watch_venue_checks AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_pakanta_intake_drafts ON public.pakanta_intake_drafts;
CREATE POLICY pt_read_pakanta_intake_drafts ON public.pakanta_intake_drafts AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_panood_camera_operators ON public.panood_camera_operators;
CREATE POLICY pt_read_panood_camera_operators ON public.panood_camera_operators AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_panood_control_state ON public.panood_control_state;
CREATE POLICY pt_read_panood_control_state ON public.panood_control_state AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_panood_moments ON public.panood_moments;
CREATE POLICY pt_read_panood_moments ON public.panood_moments AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_panood_screens ON public.panood_screens;
CREATE POLICY pt_read_panood_screens ON public.panood_screens AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_papic_mission_completions ON public.papic_mission_completions;
CREATE POLICY pt_read_papic_mission_completions ON public.papic_mission_completions AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('photos')));
DROP POLICY IF EXISTS pt_read_papic_missions ON public.papic_missions;
CREATE POLICY pt_read_papic_missions ON public.papic_missions AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('photos')));
DROP POLICY IF EXISTS pt_read_patiktok_render_jobs ON public.patiktok_render_jobs;
CREATE POLICY pt_read_patiktok_render_jobs ON public.patiktok_render_jobs AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_patiktok_source_clips ON public.patiktok_source_clips;
CREATE POLICY pt_read_patiktok_source_clips ON public.patiktok_source_clips AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_photo_messages ON public.photo_messages;
CREATE POLICY pt_read_photo_messages ON public.photo_messages AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('photos')));
DROP POLICY IF EXISTS pt_read_photo_tags ON public.photo_tags;
CREATE POLICY pt_read_photo_tags ON public.photo_tags AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('photos')));
DROP POLICY IF EXISTS pt_read_proposal_amendment_items ON public.proposal_amendment_items;
CREATE POLICY pt_read_proposal_amendment_items ON public.proposal_amendment_items AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id IS NULL OR event_id NOT IN (SELECT public.seat_closed_event_ids('vendors')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS pt_read_proposal_amendments ON public.proposal_amendments;
CREATE POLICY pt_read_proposal_amendments ON public.proposal_amendments AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id IS NULL OR event_id NOT IN (SELECT public.seat_closed_event_ids('vendors')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS pt_read_render_jobs ON public.render_jobs;
CREATE POLICY pt_read_render_jobs ON public.render_jobs AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_supplier_own_times ON public.supplier_own_times;
CREATE POLICY pt_read_supplier_own_times ON public.supplier_own_times AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('schedule')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS pt_read_vendor_change_orders ON public.vendor_change_orders;
CREATE POLICY pt_read_vendor_change_orders ON public.vendor_change_orders AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id IS NULL OR event_id NOT IN (SELECT public.seat_closed_event_ids('vendors')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS pt_read_vendor_contracts ON public.vendor_contracts;
CREATE POLICY pt_read_vendor_contracts ON public.vendor_contracts AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id IS NULL OR event_id NOT IN (SELECT public.seat_closed_event_ids('vendors')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS pt_read_vendor_lock_proposals ON public.vendor_lock_proposals;
CREATE POLICY pt_read_vendor_lock_proposals ON public.vendor_lock_proposals AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('vendors')));
DROP POLICY IF EXISTS pt_read_vendor_papic_captures ON public.vendor_papic_captures;
CREATE POLICY pt_read_vendor_papic_captures ON public.vendor_papic_captures AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('photos')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS pt_read_vendor_payment_asks ON public.vendor_payment_asks;
CREATE POLICY pt_read_vendor_payment_asks ON public.vendor_payment_asks AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id IS NULL OR event_id NOT IN (SELECT public.seat_closed_event_ids('payments')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS pt_read_vendor_proposals ON public.vendor_proposals;
CREATE POLICY pt_read_vendor_proposals ON public.vendor_proposals AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id IS NULL OR event_id NOT IN (SELECT public.seat_closed_event_ids('vendors')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS pt_read_vendor_reuse_requests ON public.vendor_reuse_requests;
CREATE POLICY pt_read_vendor_reuse_requests ON public.vendor_reuse_requests AS RESTRICTIVE FOR SELECT TO authenticated
  USING (target_event_id NOT IN (SELECT public.seat_closed_event_ids('vendors')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS pt_read_wall_display_sessions ON public.wall_display_sessions;
CREATE POLICY pt_read_wall_display_sessions ON public.wall_display_sessions AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('photos')));
DROP POLICY IF EXISTS pt_read_wall_feed ON public.wall_feed;
CREATE POLICY pt_read_wall_feed ON public.wall_feed AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('photos')));

-- Running the day: a supplier's own asks and the notes sent to it are its own; the rest is the Schedule part.
DROP POLICY IF EXISTS pt_read_event_day_requests ON public.event_day_requests;
CREATE POLICY pt_read_event_day_requests ON public.event_day_requests AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('schedule')) OR author_user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS pt_ins_event_day_requests ON public.event_day_requests;
CREATE POLICY pt_ins_event_day_requests ON public.event_day_requests AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)) OR origin = 'vendor');
DROP POLICY IF EXISTS pt_upd_event_day_requests ON public.event_day_requests;
CREATE POLICY pt_upd_event_day_requests ON public.event_day_requests AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
DROP POLICY IF EXISTS pt_read_event_stage_notes ON public.event_stage_notes;
CREATE POLICY pt_read_event_stage_notes ON public.event_stage_notes AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('schedule')) OR recipient_vendor_profile_id IN (SELECT public.current_vendor_profile_ids()));
DROP POLICY IF EXISTS pt_ins_event_stage_notes ON public.event_stage_notes;
CREATE POLICY pt_ins_event_stage_notes ON public.event_stage_notes AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));

-- Who a guest's message on the day is told to: the event's coordinators, not a supplier's seat.
CREATE OR REPLACE FUNCTION public.day_message_coordinator_ids(p_event_id uuid)
 RETURNS TABLE(user_id uuid, booked_shop boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH shop AS (
    SELECT vp.user_id AS uid
      FROM public.event_vendors ev
      JOIN public.vendor_profiles vp ON vp.vendor_profile_id = ev.marketplace_vendor_id
     WHERE ev.event_id = p_event_id
       AND ev.status::TEXT = ANY (public.booked_event_vendor_statuses())
       AND public.booking_is_a_coordinators(ev.vendor_id)
       AND vp.user_id IS NOT NULL
    UNION
    SELECT tm.user_id
      FROM public.event_vendors ev
      JOIN public.vendor_profiles vp ON vp.vendor_profile_id = ev.marketplace_vendor_id
      JOIN public.vendor_team_members tm ON tm.vendor_profile_id = vp.vendor_profile_id
     WHERE ev.event_id = p_event_id
       AND ev.status::TEXT = ANY (public.booked_event_vendor_statuses())
       AND public.booking_is_a_coordinators(ev.vendor_id)
       AND tm.user_id IS NOT NULL
       AND tm.deactivated_at IS NULL
  ),
  seat AS (
    SELECT em.user_id AS uid
      FROM public.event_members em
     WHERE em.event_id = p_event_id
       AND em.member_type = 'coordinator'
       AND em.user_id IS NOT NULL
       AND NOT public.seat_is_a_suppliers(em.event_id, em.user_id)
  )
  SELECT u.uid, bool_or(u.booked_shop)
    FROM (SELECT uid, TRUE AS booked_shop FROM shop UNION ALL SELECT uid, FALSE FROM seat) u
   GROUP BY u.uid;
$function$;

-- The team's channel (who is here now): the hosts, their coordinator and helpers.
CREATE OR REPLACE FUNCTION public.event_team_presence_can_access(p_topic text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_event UUID;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RETURN FALSE;
  END IF;
  IF p_topic IS NULL OR p_topic NOT LIKE 'event-team:%' THEN
    RETURN FALSE;
  END IF;
  BEGIN
    -- 'event-team:' is 11 characters, so the event id starts at 12.
    v_event := substring(p_topic FROM 12)::uuid;
  EXCEPTION WHEN others THEN
    RETURN FALSE; -- a malformed topic — never throw inside an RLS predicate
  END;
  IF v_event IS NULL THEN
    RETURN FALSE;
  END IF;
  RETURN v_event IN (SELECT public.current_couple_event_ids())
      OR (v_event IN (SELECT public.current_moderator_event_ids())
          AND v_event NOT IN (SELECT public.seat_closed_event_ids(NULL)));
END $function$;

-- The control room's two channels.
CREATE OR REPLACE FUNCTION public.panood_rtc_can_access(p_topic text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid   UUID := auth.uid();
  v_event UUID;
BEGIN
  -- Anonymous-but-signed-in is fine (camera operators are native-anon); NO session is not.
  IF v_uid IS NULL THEN
    RETURN FALSE;
  END IF;

  IF p_topic IS NULL OR p_topic NOT LIKE 'panood-rtc:%' THEN
    RETURN FALSE;
  END IF;

  -- 'panood-rtc:' is 11 chars, so the event id starts at 12.
  BEGIN
    v_event := substring(p_topic FROM 12)::uuid;
  EXCEPTION WHEN others THEN
    RETURN FALSE; -- malformed topic — never throw inside an RLS predicate
  END;

  IF v_event IS NULL THEN
    RETURN FALSE;
  END IF;

  -- (a) Control-room member — moderator (accepted, not removed).
  IF EXISTS (
    SELECT 1 FROM public.event_moderators m
    WHERE m.event_id = v_event
      AND m.user_id = v_uid
      AND m.accepted_at IS NOT NULL
      AND m.removed_at IS NULL
      AND m.event_id NOT IN (SELECT public.seat_closed_event_ids(NULL))
  ) THEN
    RETURN TRUE;
  END IF;

  -- (a2) Legacy couple membership.
  IF EXISTS (
    SELECT 1 FROM public.event_members em
    WHERE em.event_id = v_event
      AND em.user_id = v_uid
      AND em.member_type = 'couple'
  ) THEN
    RETURN TRUE;
  END IF;

  -- (b) A camera operator who has claimed a LIVE camera on this event. A revoked/reissued
  -- token drops the operator immediately — same rule the claim RPC enforces.
  IF EXISTS (
    SELECT 1 FROM public.panood_camera_operators c
    WHERE c.event_id = v_event
      AND c.claimer_user_id = v_uid
      AND c.revoked_at IS NULL
  ) THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END $function$;

CREATE OR REPLACE FUNCTION public.live_studio_guest_rtc_can_access(p_topic text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid   UUID := auth.uid();
  v_event UUID;
BEGIN
  -- Anonymous-but-signed-in is fine (guests mint a native-anon session on first tap,
  -- exactly as camera operators do at claim time); NO session is not.
  IF v_uid IS NULL THEN
    RETURN FALSE;
  END IF;

  IF p_topic IS NULL OR p_topic NOT LIKE 'panood-guest:%' THEN
    RETURN FALSE;
  END IF;

  -- 'panood-guest:' is 13 chars, so the event id starts at 14.
  BEGIN
    v_event := substring(p_topic FROM 14)::uuid;
  EXCEPTION WHEN others THEN
    RETURN FALSE; -- malformed topic — never throw inside an RLS predicate
  END;

  IF v_event IS NULL THEN
    RETURN FALSE;
  END IF;

  -- (a) Control-room member — moderator (accepted, not removed).
  IF EXISTS (
    SELECT 1 FROM public.event_moderators m
    WHERE m.event_id = v_event
      AND m.user_id = v_uid
      AND m.accepted_at IS NOT NULL
      AND m.removed_at IS NULL
      AND m.event_id NOT IN (SELECT public.seat_closed_event_ids(NULL))
  ) THEN
    RETURN TRUE;
  END IF;

  -- (a2) Legacy couple membership.
  IF EXISTS (
    SELECT 1 FROM public.event_members em
    WHERE em.event_id = v_event
      AND em.user_id = v_uid
      AND em.member_type = 'couple'
  ) THEN
    RETURN TRUE;
  END IF;

  -- (b) A camera operator who has claimed a live camera on this event — the publisher.
  IF EXISTS (
    SELECT 1 FROM public.panood_camera_operators c
    WHERE c.event_id = v_event
      AND c.claimer_user_id = v_uid
      AND c.revoked_at IS NULL
  ) THEN
    RETURN TRUE;
  END IF;

  -- (c) A watching guest — only on an event that has guest-pick ON and a camera
  -- that is ACTUALLY BEATING RIGHT NOW.
  --
  -- The switch is the host's explicit consent to being watchable. The camera test is
  -- no longer "a row once said live": the zone must be live AND its bound seat must
  -- have stamped a heartbeat inside the window. A dormant, finished or reissued
  -- event fails that and has no joinable topic — which is what this predicate
  -- claimed to do before, and now does.
  --
  -- WHO may publish there is still the roster's question, not this one:
  -- `fetchGuestPickCameras` drops an unclaimed or revoked seat, and a guest is never
  -- told a camera exists that it dropped. See the migration header.
  IF EXISTS (
    SELECT 1
    FROM public.events e
    JOIN public.live_studio_roam_zones z
      ON z.event_id = e.event_id
    JOIN public.panood_camera_operators c
      ON c.id = z.camera_operator_id
     AND c.event_id = z.event_id
    WHERE e.event_id = v_event
      AND e.live_studio_guest_pick_enabled IS TRUE
      AND z.status = 'live'
      AND c.last_seen_at IS NOT NULL
      AND c.last_seen_at > NOW() - INTERVAL '60 seconds'
  ) THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END $function$;
