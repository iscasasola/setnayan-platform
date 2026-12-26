-- the_chat_rules_ask_about_the_reader_once
-- The same people read the same lines. Two questions are asked once per query instead of once per message: which shops
-- the reader's seat was removed from, and what the last line of each chat is.

-- The shops where the caller's only seat was removed: every shop `chat_shop_seat_is_lost` says TRUE for.
CREATE OR REPLACE FUNCTION public.chat_lost_shop_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT DISTINCT tm.vendor_profile_id
    FROM public.vendor_team_members tm
   WHERE tm.user_id = auth.uid()
     AND tm.deactivated_at IS NOT NULL
     AND public.chat_shop_seat_is_lost(tm.vendor_profile_id);
$function$;
REVOKE ALL ON FUNCTION public.chat_lost_shop_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_lost_shop_ids() TO authenticated, service_role;

DROP POLICY IF EXISTS chat_messages_a_removed_member_reads_nothing ON public.chat_messages;
CREATE POLICY chat_messages_a_removed_member_reads_nothing ON public.chat_messages AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    vendor_profile_id IS NULL
    OR vendor_profile_id NOT IN (SELECT public.chat_lost_shop_ids())
    OR thread_id IN (SELECT public.current_thread_ids())
    OR ((SELECT public.is_admin()) AND public.chat_private_in_dispute(event_id, vendor_profile_id))
  );
DROP POLICY IF EXISTS chat_threads_a_removed_member_reads_nothing ON public.chat_threads;
CREATE POLICY chat_threads_a_removed_member_reads_nothing ON public.chat_threads AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    vendor_profile_id IS NULL
    OR vendor_profile_id NOT IN (SELECT public.chat_lost_shop_ids())
    OR thread_id IN (SELECT public.current_thread_ids())
    OR ((SELECT public.is_admin()) AND public.chat_private_in_dispute(event_id, vendor_profile_id))
  );
COMMENT ON POLICY chat_messages_a_removed_member_reads_nothing ON public.chat_messages IS
  'RESTRICTIVE: a shop team member whose only seat is deactivated reads none of the shop''s chat lines, unless they hold a seat on the people''s side or are an admin inside an open dispute. Migration 20271354552883; asked once per query since this one.';
COMMENT ON POLICY chat_threads_a_removed_member_reads_nothing ON public.chat_threads IS
  'RESTRICTIVE: the same person does not see the shop''s chat threads either. Migration 20271354552883.';

-- The newest line of each of these chats that the caller may read. Runs as the caller, so every chat rule applies.
CREATE OR REPLACE FUNCTION public.chat_last_lines(p_thread_ids uuid[])
RETURNS TABLE(thread_id uuid, sender_role text, sender_user_id uuid, body text, created_at timestamptz)
LANGUAGE sql
STABLE SECURITY INVOKER
SET search_path TO 'public'
AS $function$
  SELECT l.*
    FROM (SELECT DISTINCT unnest(p_thread_ids) AS id) t
   CROSS JOIN LATERAL (
     SELECT m.thread_id, m.sender_role::text, m.sender_user_id, m.body, m.created_at
       FROM public.chat_messages m
      WHERE m.thread_id = t.id
      ORDER BY m.created_at DESC
      LIMIT 1) l
   ORDER BY l.created_at DESC;
$function$;
REVOKE ALL ON FUNCTION public.chat_last_lines(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_last_lines(uuid[]) TO authenticated, service_role;
