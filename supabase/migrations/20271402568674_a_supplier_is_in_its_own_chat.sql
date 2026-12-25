-- A supplier is in its own chat and in the groups it was added to.
--
-- Every supplier chat of an event holds its hosts, the event's coordinator and that chat's own shop (9 Nov 2026). A
-- supplier the hosts open a part of the event to has a seat on the event too, and that seat opens that part (8 Nov): it
-- does not place them in another shop's chat. A coordination shop is in every chat once it is booked (21 Nov); a planner
-- the hosts invited themselves, a helper and a host whose own shop is booked are where they were.
--
-- `chat_coordinator_ids(event)` is the one list. Reading, writing, realtime, the unread counts, the notices, private
-- lines, whispers and who is shown in the chat all follow it. In a group such a person is a supplier.
-- Safe to run twice.

-- "Is this person's shop the booked coordinator?" — the same answer as before, asked from the person to their own shops.
-- It is now part of who sits in every supplier chat, so it no longer walks the event's whole supplier list.
CREATE OR REPLACE FUNCTION public.is_booked_coordinator_for(p_event_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT p_event_id IS NOT NULL
     AND p_user_id IS NOT NULL
     AND EXISTS (
       SELECT 1
         FROM (SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = p_user_id
               UNION ALL
               SELECT tm.vendor_profile_id FROM public.vendor_team_members tm WHERE tm.user_id = p_user_id) mine
         JOIN public.event_vendors ev
           ON ev.event_id = p_event_id AND ev.marketplace_vendor_id = mine.vendor_profile_id
        WHERE ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
          AND public.booking_is_a_coordinators(ev.vendor_id)
     );
$function$;

CREATE OR REPLACE FUNCTION public.seat_is_a_suppliers(p_event_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
      SELECT 1 FROM public.event_moderators m
       WHERE m.event_id = p_event_id AND m.user_id = p_user_id
         AND m.accepted_at IS NOT NULL AND m.removed_at IS NULL
         AND m.role_subtype = 'wedding_planner_external')
    -- Their shop is on this event: on the hosts' list, or in a chat with them. From the person to their shops, each by
    -- its own index, never through every shop.
    AND EXISTS (
      SELECT 1
        FROM (SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = p_user_id
              UNION ALL
              SELECT tm.vendor_profile_id FROM public.vendor_team_members tm
               WHERE tm.user_id = p_user_id AND tm.deactivated_at IS NULL) mine
       WHERE EXISTS (SELECT 1 FROM public.event_vendors ev
                      WHERE ev.event_id = p_event_id AND ev.marketplace_vendor_id = mine.vendor_profile_id)
          OR EXISTS (SELECT 1 FROM public.chat_threads t
                      WHERE t.event_id = p_event_id AND t.kind = 'supplier' AND t.vendor_profile_id = mine.vendor_profile_id))
    AND NOT public.is_booked_coordinator_for(p_event_id, p_user_id)
    AND NOT EXISTS (
      SELECT 1 FROM public.event_members em
       WHERE em.event_id = p_event_id AND em.user_id = p_user_id AND em.member_type = 'couple');
$function$;
COMMENT ON FUNCTION public.seat_is_a_suppliers(uuid, uuid) IS
  'This person''s seat on the event is a supplier''s who is not the booked coordinator: it opens the parts the hosts opened, nothing else.';
REVOKE ALL ON FUNCTION public.seat_is_a_suppliers(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seat_is_a_suppliers(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.chat_coordinator_ids(p_event_id uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT em.user_id FROM public.event_members em
   WHERE em.event_id = p_event_id AND em.member_type = 'coordinator' AND em.user_id IS NOT NULL
     AND NOT public.seat_is_a_suppliers(p_event_id, em.user_id);
$function$;
COMMENT ON FUNCTION public.chat_coordinator_ids(uuid) IS
  'Who sits in every supplier chat of the event beside its hosts.';
REVOKE ALL ON FUNCTION public.chat_coordinator_ids(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_coordinator_ids(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.current_thread_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- A live membership row: a host in a supplier chat, anyone put in a group —
  -- only while that seat is still held (a removed co-host reads nothing).
  SELECT m.thread_id
    FROM public.chat_thread_members m
   WHERE m.user_id = auth.uid()
     AND m.left_at IS NULL
     AND public.chat_seat_is_held(m.thread_id, m.user_id)
  UNION
  -- A coordinator: every SUPPLIER thread of their event (groups only when added).
  SELECT t.thread_id
    FROM public.chat_threads t
    JOIN public.event_members em ON em.event_id = t.event_id
   WHERE em.user_id = auth.uid()
     AND em.member_type = 'coordinator'
     AND t.kind = 'supplier'
     AND NOT public.seat_is_a_suppliers(em.event_id, em.user_id)
  UNION
  -- General and the role groups: derived from the hosts and the guest list.
  SELECT t.thread_id
    FROM public.chat_threads t
   WHERE t.kind = 'group'
     AND t.group_kind IN ('general', 'role')
     AND t.event_id IN (SELECT em.event_id FROM public.event_members em
                         WHERE em.user_id = auth.uid()
                           AND em.member_type IN ('couple', 'guest'))
     AND public.chat_group_is_member(t.thread_id, auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.thread_chat_hosts(p_thread_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH people AS (
    SELECT m.user_id, 'host'::TEXT AS kind, m.joined_at AS since, t.event_id
      FROM public.chat_thread_members m
      JOIN public.chat_threads t ON t.thread_id = m.thread_id
     WHERE m.thread_id = p_thread_id AND m.left_at IS NULL
    UNION ALL
    SELECT em.user_id, 'coordinator'::TEXT, em.joined_at, t.event_id
      FROM public.chat_threads t
      JOIN public.event_members em ON em.event_id = t.event_id AND em.member_type = 'coordinator'
     WHERE t.thread_id = p_thread_id AND em.user_id IN (SELECT public.chat_coordinator_ids(t.event_id))
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'user_id',    u.user_id,
           'first_name', COALESCE(NULLIF(btrim(u.first_name), ''),
                                  NULLIF(split_part(btrim(COALESCE(u.display_name, '')), ' ', 1), '')),
           'name',       COALESCE(NULLIF(btrim(u.display_name), ''),
                                  NULLIF(btrim(concat_ws(' ', u.first_name, u.last_name)), '')),
           'role',       mo.role_subtype,
           'label',      mo.display_label,
           'kind',       p.kind
         ) ORDER BY (p.kind = 'host') DESC, p.since NULLS LAST, u.user_id), '[]'::jsonb)
  FROM people p
  JOIN public.users u ON u.user_id = p.user_id
  LEFT JOIN public.event_moderators mo
         ON mo.event_id = p.event_id AND mo.user_id = p.user_id
        AND mo.removed_at IS NULL AND mo.accepted_at IS NOT NULL;
$function$;

CREATE OR REPLACE FUNCTION public.chat_message_recipient_ids(p_thread_id uuid, p_event_id uuid, p_vendor_profile_id uuid, p_sender uuid, p_recipient uuid)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- A private line: its one reader.
  SELECT p_recipient
   WHERE p_recipient IS NOT NULL
     AND p_recipient IS DISTINCT FROM p_sender
  UNION
  -- A shared line: everyone whose unread count it moves.
  SELECT r.user_id FROM (
    SELECT ctm.user_id
      FROM public.chat_thread_members ctm
     WHERE ctm.thread_id = p_thread_id
       AND ctm.left_at IS NULL
    UNION
    SELECT c FROM public.chat_coordinator_ids(p_event_id) AS c
    UNION
    SELECT vp.user_id
      FROM public.vendor_profiles vp
     WHERE vp.vendor_profile_id = p_vendor_profile_id
       AND vp.user_id IS NOT NULL
    UNION
    SELECT vtm.user_id
      FROM public.vendor_team_members vtm
     WHERE vtm.vendor_profile_id = p_vendor_profile_id
       AND vtm.role IN ('owner', 'admin')
  ) r
  WHERE p_recipient IS NULL
    AND r.user_id IS NOT NULL
    AND r.user_id IS DISTINCT FROM p_sender;
$function$;

CREATE OR REPLACE FUNCTION public.chat_whisper_side_of(p_thread_id uuid, p_user_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN p_user_id IS NULL OR t.thread_id IS NULL OR t.kind <> 'supplier' THEN NULL
    -- A host of the event acts on the hosts' side, whatever their shop role:
    -- seated here → 'hosts'; not seated here → no side (never the shop's team).
    WHEN EXISTS (SELECT 1 FROM public.event_members em
                  WHERE em.event_id = t.event_id
                    AND em.user_id = p_user_id
                    AND em.member_type = 'couple')
      THEN CASE
        WHEN EXISTS (SELECT 1 FROM public.chat_thread_members m
                      WHERE m.thread_id = t.thread_id
                        AND m.user_id = p_user_id
                        AND m.left_at IS NULL
                        AND public.chat_seat_is_held(m.thread_id, m.user_id))
          THEN 'hosts'
        ELSE NULL
      END
    WHEN public.chat_is_shop_team(t.vendor_profile_id, t.event_id, p_user_id) THEN 'team'
    WHEN p_user_id IN (SELECT public.chat_coordinator_ids(t.event_id))
      THEN 'hosts'
    ELSE NULL
  END
  FROM (SELECT p_thread_id AS want) w
  LEFT JOIN public.chat_threads t ON t.thread_id = w.want;
$function$;

CREATE OR REPLACE FUNCTION public.tg_chat_messages_private_is_between_members()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_list UUID[];
  v_kind TEXT;
  v_who  UUID;
BEGIN
  -- Fold the single column and the list into one sorted, de-duplicated list.
  IF NEW.recipient_user_id IS NULL AND NEW.recipient_user_ids IS NULL THEN
    RETURN NEW;
  END IF;
  v_list := ARRAY(
    SELECT DISTINCT x
      FROM unnest(COALESCE(NEW.recipient_user_ids, '{}'::uuid[])
                  || CASE WHEN NEW.recipient_user_id IS NULL THEN '{}'::uuid[]
                          ELSE ARRAY[NEW.recipient_user_id] END) AS x
     WHERE x IS NOT NULL
     ORDER BY x);
  IF cardinality(v_list) = 0 THEN
    -- An empty list is a line to everyone (the column's documented NULL).
    NEW.recipient_user_id  := NULL;
    NEW.recipient_user_ids := NULL;
    RETURN NEW;
  END IF;
  IF cardinality(v_list) > 50 THEN
    RAISE EXCEPTION 'chat_messages: PRIVATE_TOO_MANY — a private message goes to at most 50 people'
      USING ERRCODE = '23514';
  END IF;
  IF NEW.sender_user_id IS NULL THEN
    RAISE EXCEPTION 'chat_messages: PRIVATE_NEEDS_A_SENDER — a private message is from a person'
      USING ERRCODE = '23514';
  END IF;
  IF NEW.sender_user_id = ANY (v_list) THEN
    RAISE EXCEPTION 'chat_messages: PRIVATE_NOT_TO_SELF — a private message goes to someone else'
      USING ERRCODE = '23514';
  END IF;

  v_kind := (SELECT t.kind FROM public.chat_threads t WHERE t.thread_id = NEW.thread_id);
  FOREACH v_who IN ARRAY v_list LOOP
    IF v_kind = 'group' THEN
      IF NOT public.chat_group_is_member(NEW.thread_id, v_who) THEN
        RAISE EXCEPTION 'chat_messages: PRIVATE_NOT_A_MEMBER — a private message goes to someone in this conversation'
          USING ERRCODE = '42501';
      END IF;
    ELSIF NOT (
         EXISTS (SELECT 1 FROM public.chat_thread_members m
                  WHERE m.thread_id = NEW.thread_id
                    AND m.user_id = v_who
                    AND m.left_at IS NULL)
      OR v_who IN (SELECT public.chat_coordinator_ids(NEW.event_id))
      OR EXISTS (SELECT 1 FROM public.vendor_profiles vp
                  WHERE vp.vendor_profile_id = NEW.vendor_profile_id
                    AND vp.user_id = v_who)
      OR EXISTS (SELECT 1 FROM public.vendor_team_members tm
                  WHERE tm.vendor_profile_id = NEW.vendor_profile_id
                    AND tm.user_id = v_who
                    AND tm.deactivated_at IS NULL)
    ) THEN
      RAISE EXCEPTION 'chat_messages: PRIVATE_NOT_A_MEMBER — a private message goes to someone in this conversation'
        USING ERRCODE = '42501';
    END IF;
  END LOOP;

  NEW.recipient_user_ids := v_list;
  NEW.recipient_user_id  := v_list[1];
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_group_person_kind(p_event_id uuid, p_user_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN p_user_id IS NULL OR p_event_id IS NULL THEN NULL
    WHEN EXISTS (SELECT 1 FROM public.event_members em
                  WHERE em.event_id = p_event_id AND em.user_id = p_user_id
                    AND em.member_type = 'couple') THEN 'host'
    WHEN EXISTS (SELECT 1 FROM public.event_members em
                  WHERE em.event_id = p_event_id AND em.user_id = p_user_id
                    AND em.member_type = 'coordinator')
      THEN CASE WHEN public.seat_is_a_suppliers(p_event_id, p_user_id) THEN 'supplier' ELSE 'coordinator' END
    WHEN EXISTS (SELECT 1 FROM public.chat_threads t
                   JOIN public.vendor_profiles vp ON vp.vendor_profile_id = t.vendor_profile_id
                  WHERE t.event_id = p_event_id AND t.kind = 'supplier'
                    AND vp.user_id = p_user_id)
      OR EXISTS (SELECT 1 FROM public.chat_threads t
                   JOIN public.vendor_team_members tm ON tm.vendor_profile_id = t.vendor_profile_id
                  WHERE t.event_id = p_event_id AND t.kind = 'supplier'
                    AND tm.user_id = p_user_id AND tm.deactivated_at IS NULL) THEN 'supplier'
    WHEN EXISTS (SELECT 1 FROM public.event_members em
                   JOIN public.guests g ON g.guest_id = em.guest_id
                  WHERE em.event_id = p_event_id AND em.user_id = p_user_id
                    AND em.member_type = 'guest'
                    AND g.event_id = p_event_id AND g.deleted_at IS NULL) THEN 'guest'
    ELSE NULL
  END;
$function$;

