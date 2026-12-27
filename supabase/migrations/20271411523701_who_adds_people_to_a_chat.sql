-- 💬 WHO ADDS PEOPLE TO A CHAT: the hosts, and the coordinator who works for them.
-- specs DECISION_LOG 2026-11-12 "EVENT GROUP CHATS APPROVED AS DRAWN": hosts + the coordinator add, a supplier never does.
-- A helper with a seat of their own reads and writes where they were put; whom else a chat holds is not theirs to set.
-- The shipped bodies, one condition each. Everybody else's answer is unchanged. Safe to run again.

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

-- The people one may add, told to whoever may add them.
CREATE OR REPLACE FUNCTION public.chat_group_people(p_event_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH ok AS (
    SELECT 1
     WHERE public.chat_group_person_kind(p_event_id, auth.uid()) = 'host'
        OR (public.chat_group_person_kind(p_event_id, auth.uid()) = 'coordinator' AND NOT public.is_limited_helper(p_event_id))
  ),
  ids AS (
    SELECT em.user_id FROM public.event_members em, ok
     WHERE em.event_id = p_event_id AND em.member_type IN ('couple', 'coordinator', 'guest')
       AND (em.member_type <> 'guest' OR p_event_id NOT IN (SELECT public.helper_off_event_ids('guest_list')))
    UNION
    SELECT vp.user_id FROM public.chat_threads t
      JOIN public.vendor_profiles vp ON vp.vendor_profile_id = t.vendor_profile_id, ok
     WHERE t.event_id = p_event_id AND t.kind = 'supplier' AND vp.user_id IS NOT NULL
       AND p_event_id NOT IN (SELECT public.helper_off_event_ids('vendors'))
    UNION
    SELECT tm.user_id FROM public.chat_threads t
      JOIN public.vendor_team_members tm ON tm.vendor_profile_id = t.vendor_profile_id, ok
     WHERE t.event_id = p_event_id AND t.kind = 'supplier' AND tm.deactivated_at IS NULL
       AND p_event_id NOT IN (SELECT public.helper_off_event_ids('vendors'))
  ),
  people AS (
    SELECT i.user_id, public.chat_group_person_kind(p_event_id, i.user_id) AS kind FROM ids i
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'user_id',    u.user_id,
           'first_name', COALESCE(NULLIF(btrim(u.first_name), ''),
                                  NULLIF(split_part(btrim(COALESCE(u.display_name, '')), ' ', 1), '')),
           'name',       COALESCE(NULLIF(btrim(u.display_name), ''),
                                  NULLIF(btrim(concat_ws(' ', u.first_name, u.last_name)), '')),
           'kind',       p.kind
         ) ORDER BY CASE p.kind WHEN 'host' THEN 0 WHEN 'coordinator' THEN 1 WHEN 'supplier' THEN 2 ELSE 3 END,
                    u.first_name NULLS LAST, u.user_id), '[]'::jsonb)
    FROM people p
    JOIN public.users u ON u.user_id = p.user_id
   WHERE p.kind IS NOT NULL;
$function$;

-- A supplier's chat: which of the hosts are in it. A host who left still comes back by themselves.
CREATE OR REPLACE FUNCTION public.chat_thread_add_host(p_thread_id uuid, p_user_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid    UUID := auth.uid();
  v_event  UUID;
  v_shop   UUID;
  v_left   TIMESTAMPTZ;
  v_found  BOOLEAN;
  v_self   BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RETURN 'unauthenticated';
  END IF;
  SELECT t.event_id, t.vendor_profile_id INTO v_event, v_shop
    FROM public.chat_threads t WHERE t.thread_id = p_thread_id AND t.kind = 'supplier';  -- a group has its own door (chat_group_add · chat_group_leave)
  IF v_event IS NULL THEN
    RETURN 'not_found';
  END IF;
  SELECT TRUE, m.left_at INTO v_found, v_left
    FROM public.chat_thread_members m
   WHERE m.thread_id = p_thread_id AND m.user_id = p_user_id
   FOR UPDATE;

  -- Rejoining yourself: only a host who was in this thread and left.
  v_self := (p_user_id = v_uid) AND COALESCE(v_found, FALSE) AND v_left IS NOT NULL;

  -- Anyone else: only someone IN the thread on the hosts' side (a live host
  -- or the event's coordinator). The supplier is never in current_thread_ids().
  IF NOT v_self AND (p_thread_id NOT IN (SELECT public.current_thread_ids())
       OR (public.chat_group_person_kind(v_event, v_uid) IS DISTINCT FROM 'host' AND public.is_limited_helper(v_event))) THEN
    RETURN 'not_allowed';
  END IF;
  IF p_user_id IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.event_members em
         JOIN public.users u ON u.user_id = em.user_id
        WHERE em.event_id = v_event AND em.user_id = p_user_id AND em.member_type = 'couple') THEN
    RETURN 'not_a_host';
  END IF;
  IF v_found AND v_left IS NULL THEN
    RETURN 'already';
  END IF;

  IF v_found THEN
    UPDATE public.chat_thread_members
       SET left_at = NULL, left_note = NULL, joined_at = NOW(),
           added_by_user_id = CASE WHEN v_self THEN added_by_user_id ELSE v_uid END
     WHERE thread_id = p_thread_id AND user_id = p_user_id;
  ELSE
    INSERT INTO public.chat_thread_members (thread_id, user_id, added_by_user_id)
    VALUES (p_thread_id, p_user_id, v_uid);
  END IF;

  IF v_self THEN
    PERFORM public.chat_record_post_line(v_event, v_shop,
      public.chat_member_first_name(v_uid) || ' joined',
      'A host joined');
    RETURN 'rejoined';
  END IF;
  PERFORM public.chat_record_post_line(v_event, v_shop,
    public.chat_member_first_name(p_user_id) || ' was added to this chat by '
      || public.chat_member_first_name(v_uid),
    'A host was added to this chat');
  RETURN 'added';
END;
$function$;
