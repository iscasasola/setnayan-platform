-- the_control_rooms_have_a_channel
-- The hosts and their team, on several screens of one event, settle which of them runs the show on a channel of their
-- own: 'panood-rtc:{event}:screens'. The same people as on the event's channel, without the camera phones. Everything
-- else is as it was; the two policies on realtime.messages already cover the name and ask this function.
CREATE OR REPLACE FUNCTION public.panood_rtc_can_access(p_topic text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid   UUID := auth.uid();
  v_event UUID;
  v_screens BOOLEAN := FALSE;
BEGIN
  -- Anonymous-but-signed-in is fine (camera operators are native-anon); NO session is not.
  IF v_uid IS NULL THEN
    RETURN FALSE;
  END IF;

  IF p_topic IS NULL OR p_topic NOT LIKE 'panood-rtc:%' THEN
    RETURN FALSE;
  END IF;

  -- 'panood-rtc:' is 11 chars, so the event id starts at 12. The control rooms' own channel ends in ':screens'.
  v_screens := p_topic LIKE '%:screens';
  BEGIN
    v_event := (CASE WHEN v_screens THEN substring(p_topic FROM 12 FOR length(p_topic) - 19) ELSE substring(p_topic FROM 12) END)::uuid;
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
  -- token drops the operator immediately — same rule the claim RPC enforces. Not on the control rooms' own channel.
  IF NOT v_screens AND EXISTS (
    SELECT 1 FROM public.panood_camera_operators c
    WHERE c.event_id = v_event
      AND c.claimer_user_id = v_uid
      AND c.revoked_at IS NULL
  ) THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END $function$;
