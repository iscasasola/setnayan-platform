-- who_writes_in_a_supplier_chat
-- In a supplier's chat the hosts and their coordinator write (9 and 20 Nov 2026), and the coordinator's place in it is
-- closed only by the hosts' one off switch (21 Nov 2026). A helper reads, and writes when the hosts set Suppliers to Edit
-- for them. The shop writes in its own chat, whatever its seat on the event, and a supplier's seat counts nowhere else.
-- A group chat is its members' to write in.
-- The server is not asked.
CREATE OR REPLACE FUNCTION public.chat_may_write(p_thread_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT auth.uid() IS NULL OR COALESCE((
    SELECT t.kind IS DISTINCT FROM 'supplier'
        OR t.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
        OR t.vendor_profile_id IN (SELECT public.current_vendor_ids())
        OR (NOT public.seat_is_a_suppliers(t.event_id, auth.uid())
            AND (public.helper_may_change(t.event_id, 'vendors')
                 OR (t.event_id NOT IN (SELECT public.switched_off_event_ids())
                     AND EXISTS (SELECT 1 FROM public.event_moderators m
                                  WHERE m.event_id = t.event_id AND m.user_id = auth.uid()
                                    AND m.accepted_at IS NOT NULL AND m.removed_at IS NULL
                                    AND m.role_subtype = 'wedding_planner_external'))))
      FROM public.chat_threads t
     WHERE t.thread_id = p_thread_id
  ), FALSE);
$function$;
REVOKE ALL ON FUNCTION public.chat_may_write(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_may_write(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS chat_messages_a_reader_writes_nothing ON public.chat_messages;
CREATE POLICY chat_messages_a_reader_writes_nothing ON public.chat_messages AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.chat_may_write(thread_id));

DROP POLICY IF EXISTS chat_message_hearts_a_reader_writes_nothing ON public.chat_message_hearts;
CREATE POLICY chat_message_hearts_a_reader_writes_nothing ON public.chat_message_hearts AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.chat_messages m WHERE m.message_id = chat_message_hearts.message_id AND public.chat_may_write(m.thread_id)));
DROP POLICY IF EXISTS chat_message_hearts_a_reader_changes_nothing ON public.chat_message_hearts;
CREATE POLICY chat_message_hearts_a_reader_changes_nothing ON public.chat_message_hearts AS RESTRICTIVE FOR UPDATE TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.chat_messages m WHERE m.message_id = chat_message_hearts.message_id AND public.chat_may_write(m.thread_id)));

-- Edits, polls, decisions, asked changes and who is in the chat are written through functions, so their tables ask the
-- same question. Taking back your own line or file stays yours. A chat that is itself going away takes its rows with it.
CREATE OR REPLACE FUNCTION public.tg_chat_a_reader_writes_nothing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF NOT public.chat_may_write(OLD.thread_id)
       AND EXISTS (SELECT 1 FROM public.chat_threads t WHERE t.thread_id = OLD.thread_id) THEN
      RAISE EXCEPTION 'CHAT_IS_READ_ONLY' USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;
  IF NOT public.chat_may_write(NEW.thread_id) THEN
    RAISE EXCEPTION 'CHAT_IS_READ_ONLY' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.tg_chat_a_reader_writes_nothing() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_reader_edits_nothing ON public.chat_messages;
CREATE TRIGGER a_reader_edits_nothing BEFORE UPDATE ON public.chat_messages
  FOR EACH ROW WHEN (NEW.edited_at IS DISTINCT FROM OLD.edited_at)
  EXECUTE FUNCTION public.tg_chat_a_reader_writes_nothing();
DROP TRIGGER IF EXISTS a_reader_writes_nothing ON public.chat_polls;
CREATE TRIGGER a_reader_writes_nothing BEFORE INSERT OR UPDATE ON public.chat_polls
  FOR EACH ROW EXECUTE FUNCTION public.tg_chat_a_reader_writes_nothing();
DROP TRIGGER IF EXISTS a_reader_writes_nothing ON public.chat_poll_votes;
CREATE TRIGGER a_reader_writes_nothing BEFORE INSERT OR UPDATE OR DELETE ON public.chat_poll_votes
  FOR EACH ROW EXECUTE FUNCTION public.tg_chat_a_reader_writes_nothing();
DROP TRIGGER IF EXISTS a_reader_writes_nothing ON public.chat_decision_topics;
CREATE TRIGGER a_reader_writes_nothing BEFORE INSERT OR UPDATE ON public.chat_decision_topics
  FOR EACH ROW EXECUTE FUNCTION public.tg_chat_a_reader_writes_nothing();
DROP TRIGGER IF EXISTS a_reader_writes_nothing ON public.chat_decision_messages;
CREATE TRIGGER a_reader_writes_nothing BEFORE INSERT OR UPDATE OR DELETE ON public.chat_decision_messages
  FOR EACH ROW EXECUTE FUNCTION public.tg_chat_a_reader_writes_nothing();
DROP TRIGGER IF EXISTS a_reader_writes_nothing ON public.booking_change_asks;
CREATE TRIGGER a_reader_writes_nothing BEFORE INSERT OR UPDATE ON public.booking_change_asks
  FOR EACH ROW EXECUTE FUNCTION public.tg_chat_a_reader_writes_nothing();
DROP TRIGGER IF EXISTS a_reader_writes_nothing ON public.chat_thread_members;
CREATE TRIGGER a_reader_writes_nothing BEFORE INSERT ON public.chat_thread_members
  FOR EACH ROW EXECUTE FUNCTION public.tg_chat_a_reader_writes_nothing();

-- A shop with a seat on the event reads its own name on its own chat, as it does on its shop's side.
CREATE OR REPLACE FUNCTION public.couple_thread_supplier_names(p_event_id uuid)
RETURNS TABLE (
  thread_id         uuid,
  vendor_profile_id uuid,
  name_revealed     boolean,
  business_name     text,
  logo_url          text,
  screen_name       text,
  primary_service   text,
  location_city     text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
  WITH x AS (
    SELECT
      t.thread_id,
      t.vendor_profile_id,
      p.vendor_profile_id IS NOT NULL AS shop_exists,
      (
        COALESCE(p.services::text[] && ARRAY['religious_venue', 'venue']::text[], false)
        OR p.verification_state::text = 'verified'
        OR p.tier_state::text IN ('verified', 'solo', 'pro', 'enterprise', 'custom')
        OR p.name_revealed_at IS NOT NULL
      ) AS revealed,
      p.business_name::text   AS business_name,
      p.logo_url::text        AS logo_url,
      p.screen_name::text     AS screen_name,
      (p.services::text[])[1] AS primary_service,
      p.location_city::text   AS location_city
    FROM public.chat_threads t
    LEFT JOIN public.vendor_profiles p ON p.vendor_profile_id = t.vendor_profile_id
    WHERE t.event_id = p_event_id
      AND (
        t.event_id IN (SELECT public.current_couple_event_ids())
        OR (t.kind = 'supplier' AND t.thread_id IN (SELECT public.current_thread_ids()))
        OR (t.kind = 'supplier' AND t.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
            AND EXISTS (SELECT 1 FROM public.event_members em WHERE em.event_id = t.event_id AND em.user_id = auth.uid()))
      )
  )
  SELECT
    x.thread_id,
    x.vendor_profile_id,
    x.shop_exists AND COALESCE(x.revealed, false),
    x.business_name,
    x.logo_url,
    x.screen_name,
    x.primary_service,
    x.location_city
  FROM x;
$fn$;

REVOKE EXECUTE ON FUNCTION public.couple_thread_supplier_names(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.couple_thread_supplier_names(uuid) TO authenticated;

COMMENT ON FUNCTION public.couple_thread_supplier_names(uuid) IS
  'The supplier names of one event''s chats: every thread for the couple, and for anybody else the supplier chats they are in (current_thread_ids) and their own shop''s.';
