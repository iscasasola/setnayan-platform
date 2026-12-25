-- a_flash_reaches_memory_lane
-- A guest's Flash goes to Memory lane by itself after a few seconds, while the event's switch is on. The app's server
-- makes that post, so the function answers the server for that one case; people are asked exactly as before.
CREATE OR REPLACE FUNCTION public.wall_approve_caption(p_message_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_msg public.photo_messages%ROWTYPE;
  v_server BOOLEAN := auth.uid() IS NULL AND COALESCE(auth.role(), '') = 'service_role';
BEGIN
  SELECT * INTO v_msg FROM public.photo_messages WHERE message_id = p_message_id;
  IF v_msg.id IS NULL THEN RETURN FALSE; END IF;

  -- The server posts a guest's Flash by itself, and only that: still waiting, clean, not hidden or taken back, and
  -- only while the event's Flash switch is on. Anything else waits in the list for a person.
  IF v_server THEN
    IF v_msg.voice_depth IS DISTINCT FROM 'flash' OR v_msg.status <> 'pending' OR v_msg.moderation_state <> 'clean'
       OR COALESCE(v_msg.hide_from_wall, FALSE) OR v_msg.user_deleted_at IS NOT NULL
       OR NOT EXISTS (SELECT 1 FROM public.events e WHERE e.event_id = v_msg.event_id AND e.kwento_flash_auto_wall IS NOT FALSE) THEN
      RETURN FALSE;
    END IF;
  ELSIF NOT (public.is_admin() OR EXISTS (
    SELECT 1 FROM public.event_members em
    WHERE em.event_id = v_msg.event_id AND em.user_id = auth.uid()
      AND em.member_type IN ('couple','coordinator')
  )) THEN
    RAISE EXCEPTION 'not authorized to moderate kwento';
  END IF;

  -- A limited helper: only where the hosts set this area to Edit.
  IF NOT public.helper_may_change(v_msg.event_id, 'photos') THEN
    RAISE EXCEPTION 'not authorized to moderate kwento' USING ERRCODE = '42501';
  END IF;

  IF v_msg.moderation_state <> 'clean' THEN
    RAISE EXCEPTION 'kwento:not_clean';  -- flagged is NEVER wall-eligible
  END IF;

  UPDATE public.photo_messages SET
    status = CASE WHEN status = 'pending' THEN 'approved' ELSE status END,
    wall_eligible = TRUE,
    hide_from_wall = FALSE,
    -- Nobody reviewed what the server posted.
    reviewed_by_couple_at = CASE WHEN v_server THEN NULL ELSE NOW() END,
    reviewed_by_user_id = auth.uid(),
    updated_at = NOW()
  WHERE id = v_msg.id;

  UPDATE public.wall_feed wf SET
    caption_text = v_msg.body_text,
    caption_message_id = v_msg.message_id
  WHERE wf.source_table = v_msg.source_table AND wf.source_id = v_msg.source_id;

  RETURN TRUE;
END;
$function$;
REVOKE ALL ON FUNCTION public.wall_approve_caption(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.wall_approve_caption(uuid) TO authenticated, service_role;
