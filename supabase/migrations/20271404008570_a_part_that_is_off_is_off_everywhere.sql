-- a_part_that_is_off_is_off_everywhere
-- A part the hosts switch Off for a helper is Off for its pages, its rows and its lists alike. In the supplier chats:
--   a helper: a part a host pressed Off (`hosts_off`) is Off. A part nobody set closes nothing here.
--   a coordinator: only the hosts' one switch, Off as a whole, closes them (21 Nov 2026).
-- A person's own shop's chat always stays theirs, by their shop and not by their seat.

-- One seat's answer to the coordinator switch; `switched_off_event_ids` gives the caller's.
CREATE OR REPLACE FUNCTION public.seat_is_switched_off(p_event_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.event_moderators m
     WHERE m.event_id = p_event_id AND m.user_id = p_user_id
       AND m.accepted_at IS NOT NULL
       AND m.removed_at IS NULL
       AND m.role_subtype = 'wedding_planner_external'
       AND jsonb_typeof(m.permissions_json -> 'areas') = 'object'
       AND NOT EXISTS (
         SELECT 1
           FROM jsonb_each_text(CASE WHEN jsonb_typeof(m.permissions_json -> 'areas') = 'object' THEN m.permissions_json -> 'areas' ELSE '{}'::jsonb END) a
          WHERE COALESCE(a.value, '') <> ''
            AND (a.key NOT IN ('invitations', 'mood_board')
                 OR (a.value = 'edit'
                     -- The switch has no line for the Hub: with every planning part saved Off, a saved Hub Edit waits too.
                     AND NOT (a.key = 'invitations' AND (m.permissions_json -> 'areas') ?& ARRAY['guest_list', 'seat_plan', 'schedule', 'vendors'])))
       )
       AND NOT EXISTS (
         SELECT 1 FROM public.event_members c
          WHERE c.event_id = m.event_id AND c.user_id = m.user_id AND c.member_type = 'couple'
       )
  );
$function$;
REVOKE ALL ON FUNCTION public.seat_is_switched_off(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seat_is_switched_off(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.switched_off_event_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT m.event_id FROM public.event_moderators m
   WHERE m.user_id = auth.uid() AND m.accepted_at IS NOT NULL AND m.removed_at IS NULL
     AND public.seat_is_switched_off(m.event_id, m.user_id);
$function$;

CREATE OR REPLACE FUNCTION public.seat_is_out_of_the_chats(p_event_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT public.seat_is_switched_off(p_event_id, p_user_id)
      OR EXISTS (
        SELECT 1 FROM public.event_moderators m
         WHERE m.event_id = p_event_id AND m.user_id = p_user_id
           AND m.accepted_at IS NOT NULL AND m.removed_at IS NULL
           AND m.role_subtype IN ('viewer', 'family_helper')
           AND (m.permissions_json -> 'hosts_off') ? 'vendors'
           AND COALESCE(m.permissions_json -> 'areas' ->> 'vendors', '') = ''
           AND NOT EXISTS (
             SELECT 1 FROM public.event_members c
              WHERE c.event_id = m.event_id AND c.user_id = m.user_id AND c.member_type = 'couple'));
$function$;
REVOKE ALL ON FUNCTION public.seat_is_out_of_the_chats(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seat_is_out_of_the_chats(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.chat_coordinator_ids(p_event_id uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT em.user_id FROM public.event_members em
   WHERE em.event_id = p_event_id AND em.member_type = 'coordinator' AND em.user_id IS NOT NULL
     AND NOT public.seat_is_a_suppliers(p_event_id, em.user_id)
     AND NOT public.seat_is_out_of_the_chats(p_event_id, em.user_id);
$function$;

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
     AND NOT public.seat_is_out_of_the_chats(em.event_id, em.user_id)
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

-- The event's group chats: the coordinator's place in them follows the same one switch.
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
     -- Switched off as a whole: a coordinator who is also a booked shop, or a guest, is that and no more.
     AND NOT public.seat_is_switched_off(p_event_id, p_user_id)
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

-- The events where a host pressed this part Off for the caller, a helper (`hosts_off`, written by the hosts' switch).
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
     AND (m.permissions_json -> 'hosts_off') ? p_area
     AND COALESCE(m.permissions_json -> 'areas' ->> p_area, '') = ''
     AND NOT EXISTS (
       SELECT 1 FROM public.event_members c
        WHERE c.event_id = m.event_id AND c.user_id = m.user_id AND c.member_type = 'couple');
$function$;
REVOKE ALL ON FUNCTION public.helper_off_event_ids(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.helper_off_event_ids(text) TO authenticated, service_role;

-- The parts closed to the caller: every part, where it was the Hub and the Mood Board.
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
     AND (public.seat_is_a_suppliers(m.event_id, m.user_id)
          OR m.event_id IN (SELECT public.switched_off_event_ids()))
     AND (p_area IS NULL OR public.moderator_area_level(m.event_id, p_area) IS NULL)
  UNION ALL
  SELECT public.helper_off_event_ids(p_area);
$function$;

-- Rows that belong to a part and did not ask for it yet. Helpers only: everybody else reads what they read before.
DO $do$
DECLARE
  v_row record;
BEGIN
  FOR v_row IN
    SELECT * FROM (VALUES
      ('patiktok_source_clips', 'photos'),
      ('patiktok_render_jobs', 'photos'),
      ('render_jobs', 'photos'),
      ('supplier_scan_claims', 'guest_list'),
      ('event_vendor_working_notes', 'vendors'),
      ('event_gift_records', 'budget'),
      ('event_colour_changes', 'mood_board')
    ) AS x(tbl, area)
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'off_read_' || v_row.tbl, v_row.tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING (event_id NOT IN (SELECT public.helper_off_event_ids(%L)))',
      'off_read_' || v_row.tbl, v_row.tbl, v_row.area);
  END LOOP;
END
$do$;

-- The log of changes says which part each line is about.
DROP POLICY IF EXISTS off_read_event_action_log ON public.event_action_log;
CREATE POLICY off_read_event_action_log ON public.event_action_log AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    (payload_json ->> 'area' IS DISTINCT FROM 'guest_list' OR event_id NOT IN (SELECT public.helper_off_event_ids('guest_list')))
    AND (payload_json ->> 'area' IS DISTINCT FROM 'seat_plan' OR event_id NOT IN (SELECT public.helper_off_event_ids('seat_plan')))
    AND (payload_json ->> 'area' IS DISTINCT FROM 'schedule' OR event_id NOT IN (SELECT public.helper_off_event_ids('schedule')))
    AND (payload_json ->> 'area' IS DISTINCT FROM 'vendors' OR event_id NOT IN (SELECT public.helper_off_event_ids('vendors'))));

-- The people a group chat can be made of: no guests while Guests is Off, no suppliers while Suppliers is.
CREATE OR REPLACE FUNCTION public.chat_group_people(p_event_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH ok AS (
    SELECT 1 WHERE COALESCE(public.chat_group_person_kind(p_event_id, auth.uid()), '') IN ('host', 'coordinator')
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

-- An Off a host pressed before the mark was written: saved as an empty level, and shown as Off on the hosts' screen. It
-- gets the mark, once, for a helper's seat, waiting or accepted. A part the seat never named stays without one; the Hub
-- and the Mood Board had no Off before. No level changes, and this is not a change the hosts made (no stamp, no notice).
DO $do$
BEGIN
  PERFORM set_config('setnayan.accepting_invitation', 'on', true);
  UPDATE public.event_moderators m
     SET permissions_json = jsonb_set(m.permissions_json, '{hosts_off}', o.marked, true)
    FROM (
      SELECT s.moderator_id, s.had || jsonb_agg(p.area ORDER BY p.ord) AS marked
        FROM (
          SELECT x.moderator_id, x.permissions_json -> 'areas' AS areas,
                 CASE WHEN jsonb_typeof(x.permissions_json -> 'hosts_off') = 'array' THEN x.permissions_json -> 'hosts_off' ELSE '[]'::jsonb END AS had
            FROM public.event_moderators x
           WHERE x.role_subtype IN ('viewer', 'family_helper')
             AND x.removed_at IS NULL
             AND jsonb_typeof(x.permissions_json -> 'areas') = 'object'
             AND NOT EXISTS (
               SELECT 1 FROM public.event_members c
                WHERE c.event_id = x.event_id AND c.user_id = x.user_id AND c.member_type = 'couple')
        ) s
        CROSS JOIN unnest(ARRAY['guest_list', 'seat_plan', 'schedule', 'vendors', 'budget', 'payments', 'photos']) WITH ORDINALITY AS p(area, ord)
       WHERE s.areas ? p.area
         AND COALESCE(s.areas ->> p.area, '') = ''
         AND NOT s.had ? p.area
       GROUP BY s.moderator_id, s.had
    ) o
   WHERE o.moderator_id = m.moderator_id;
  PERFORM set_config('setnayan.accepting_invitation', '', true);
END
$do$;
