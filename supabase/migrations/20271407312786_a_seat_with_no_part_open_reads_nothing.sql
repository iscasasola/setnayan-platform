-- a_seat_with_no_part_open_reads_nothing
-- A helper's seat with every part switched Off reads none of what belongs to no part either: the to-do list, the papers,
-- the special dates, the wish list. How a gift is sent stays, as every guest sees it. The live studio is part of Memories.

-- NULL = every part. The same question for one part is as it was.
CREATE OR REPLACE FUNCTION public.helper_off_event_ids(p_area text)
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
     AND m.role_subtype IN ('viewer', 'family_helper')
     AND NOT EXISTS (
       SELECT 1
         FROM unnest(CASE WHEN p_area IS NULL
                          THEN ARRAY['guest_list', 'seat_plan', 'schedule', 'vendors', 'invitations', 'mood_board', 'budget', 'payments', 'photos']
                          ELSE ARRAY[p_area] END) AS p(area)
        WHERE NOT COALESCE((m.permissions_json -> 'hosts_off') ? p.area, FALSE)
           OR COALESCE(m.permissions_json -> 'areas' ->> p.area, '') <> '')
     AND NOT EXISTS (
       SELECT 1 FROM public.event_members c
        WHERE c.event_id = m.event_id AND c.user_id = m.user_id AND c.member_type = 'couple');
$function$;

-- What such a seat keeps: how a gift is sent, the song brief's drafts (nothing records who wrote one), a suggestion of
-- their own, and the camera they claimed.
DROP POLICY IF EXISTS pt_read_event_egift_methods ON public.event_egift_methods;
CREATE POLICY pt_read_event_egift_methods ON public.event_egift_methods AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)) OR event_id IN (SELECT public.helper_off_event_ids(NULL)));

DROP POLICY IF EXISTS pt_read_pakanta_intake_drafts ON public.pakanta_intake_drafts;
CREATE POLICY pt_read_pakanta_intake_drafts ON public.pakanta_intake_drafts AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)) OR event_id IN (SELECT public.helper_off_event_ids(NULL)));

DROP POLICY IF EXISTS pt_read_coordinator_feature_recommendations ON public.coordinator_feature_recommendations;
CREATE POLICY pt_read_coordinator_feature_recommendations ON public.coordinator_feature_recommendations AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL))
         OR (recommended_by_user_id = (SELECT auth.uid()) AND event_id IN (SELECT public.helper_off_event_ids(NULL))));

DROP POLICY IF EXISTS pt_read_panood_camera_operators ON public.panood_camera_operators;
CREATE POLICY pt_read_panood_camera_operators ON public.panood_camera_operators AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL))
         OR (claimer_user_id = (SELECT auth.uid()) AND event_id IN (SELECT public.helper_off_event_ids(NULL))));

DO $do$
DECLARE
  v_tbl text;
BEGIN
  FOREACH v_tbl IN ARRAY ARRAY['live_studio_highlights', 'live_studio_overlay_settings', 'live_studio_roam_zones', 'live_watch_venue_checks',
                               'panood_camera_operators', 'panood_control_state', 'panood_moments', 'panood_screens'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'off_read_' || v_tbl, v_tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING (event_id NOT IN (SELECT public.helper_off_event_ids(''photos''))%s)',
      'off_read_' || v_tbl, v_tbl,
      -- The camera somebody claimed stays theirs to run.
      CASE v_tbl WHEN 'panood_camera_operators' THEN ' OR claimer_user_id = (SELECT auth.uid())' ELSE '' END);
  END LOOP;
END
$do$;

-- The live studio's feeds ask the same.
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
      AND m.event_id NOT IN (SELECT public.helper_off_event_ids('photos'))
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
      AND m.event_id NOT IN (SELECT public.helper_off_event_ids('photos'))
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
