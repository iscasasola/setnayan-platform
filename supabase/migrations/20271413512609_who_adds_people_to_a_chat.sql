-- 💬 WHO ADDS PEOPLE TO A CHAT: the hosts, and the coordinator who works for them.
-- specs DECISION_LOG 2026-11-12 "EVENT GROUP CHATS APPROVED AS DRAWN": hosts + the coordinator add, a supplier never does.
-- A helper with a seat of their own reads and writes where they were put; whom else a chat holds is not theirs to set.
-- The shipped body, one condition. Everybody else's answer is unchanged. Safe to run again.

CREATE OR REPLACE FUNCTION public.chat_group_add(p_thread_id UUID, p_people UUID[])
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid   UUID := auth.uid();
  v_event UUID;
  v_gkind TEXT;
  v_me    TEXT;
  v_who   UUID;
  v_kind  TEXT;
  v_self  BOOLEAN;
  v_new   TEXT[] := '{}';
BEGIN
  IF v_uid IS NULL THEN
    RETURN 'unauthenticated';
  END IF;
  SELECT t.event_id, t.group_kind INTO v_event, v_gkind
    FROM public.chat_threads t WHERE t.thread_id = p_thread_id AND t.kind = 'group';
  IF v_event IS NULL THEN
    RETURN 'not_found';
  END IF;
  v_me := public.chat_group_person_kind(v_event, v_uid);

  -- A host who left, coming back by themselves.
  v_self := COALESCE(p_people, '{}'::uuid[]) = ARRAY[v_uid]
        AND v_me = 'host'
        AND EXISTS (SELECT 1 FROM public.chat_thread_members m
                     WHERE m.thread_id = p_thread_id AND m.user_id = v_uid AND m.left_at IS NOT NULL);
  IF v_self THEN
    UPDATE public.chat_thread_members
       SET left_at = NULL, left_note = NULL, joined_at = NOW()
     WHERE thread_id = p_thread_id AND user_id = v_uid;
    PERFORM public.chat_group_post_line(p_thread_id, public.chat_member_first_name(v_uid) || ' joined');
    RETURN 'rejoined';
  END IF;

  IF COALESCE(v_me, '') NOT IN ('host', 'coordinator')
     OR (v_me <> 'host' AND public.is_limited_helper(v_event))
     OR NOT public.chat_group_is_member(p_thread_id, v_uid) THEN
    RETURN 'not_allowed';
  END IF;

  FOREACH v_who IN ARRAY COALESCE(p_people, '{}'::uuid[]) LOOP
    v_kind := public.chat_group_person_kind(v_event, v_who);
    IF v_kind IS NULL THEN
      RETURN 'not_a_person_here';
    END IF;
    IF v_gkind = 'general' AND v_kind = 'supplier' THEN
      RETURN 'no_suppliers_in_general';
    END IF;
  END LOOP;

  FOREACH v_who IN ARRAY COALESCE(p_people, '{}'::uuid[]) LOOP
    CONTINUE WHEN v_who IS NULL OR public.chat_group_is_member(p_thread_id, v_who);
    INSERT INTO public.chat_thread_members (thread_id, user_id, added_by_user_id)
    VALUES (p_thread_id, v_who, v_uid)
    ON CONFLICT (thread_id, user_id) DO UPDATE
      SET left_at = NULL, left_note = NULL, joined_at = NOW(), added_by_user_id = v_uid;
    v_new := v_new || public.chat_member_first_name(v_who);
  END LOOP;
  IF cardinality(v_new) = 0 THEN
    RETURN 'already';
  END IF;
  PERFORM public.chat_group_post_line(p_thread_id,
    public.chat_member_first_name(v_uid) || ' added ' || array_to_string(v_new, ', '));
  RETURN 'added';
END;
$$;
