-- The team role decides which parts of a client the database returns.
--
-- A shop seat of rank `viewer` (Helper, Event Crew, Marketing) reads a client's schedule and, for a Helper, what people
-- typed in the chat. Lines are told by their KIND (the columns that link a line to what it is about), never by words in
-- them. The owner and a Shop Manager read what they read before, an Account or Branch Manager the asks of the clients
-- given to them, and whoever is on the event itself (`current_thread_ids`) keeps what that seat gives. Nothing written is
-- changed or removed.

-- 1 · The shops where the person holds ONLY a reading seat. One row per shop, asked once per query.
CREATE OR REPLACE FUNCTION public.my_reader_shop_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT public.current_vendor_ids('viewer')
  EXCEPT SELECT public.current_vendor_ids('agent')
  EXCEPT SELECT public.current_vendor_profile_ids();
$$;

-- Of those, the shops whose role has no clients at all (Marketing, Event Crew).
CREATE OR REPLACE FUNCTION public.my_shops_without_clients_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT tm.vendor_profile_id
    FROM public.vendor_team_members tm
   WHERE tm.user_id = auth.uid()
     AND tm.deactivated_at IS NULL
     AND tm.duty IN ('marketing', 'event_crew')
     AND tm.vendor_profile_id IN (SELECT public.my_reader_shop_ids());
$$;

-- The supplier chats of those shops. Its own rights: a rule that says NOT IN must know every one, also one the reader's
-- own row rules leave out.
CREATE OR REPLACE FUNCTION public.my_threads_without_clients_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT t.thread_id
    FROM public.chat_threads t
   WHERE t.vendor_profile_id IN (SELECT public.my_shops_without_clients_ids());
$$;

REVOKE ALL ON FUNCTION public.my_reader_shop_ids() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_shops_without_clients_ids() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_threads_without_clients_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_reader_shop_ids() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_shops_without_clients_ids() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_threads_without_clients_ids() TO authenticated, service_role;

-- 2 · Chat lines. A reading seat gets what people typed (with their files) and meeting cards. Closed: every line the app
--     wrote (`sender_role = 'system'`), an automatic reply, and a line linked to a quote, a change, an amendment, an offer
--     or an offered service. Restrictive, so it only ever narrows.
DROP POLICY IF EXISTS chat_messages_a_reading_seat_reads_talk ON public.chat_messages;
CREATE POLICY chat_messages_a_reading_seat_reads_talk ON public.chat_messages
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    vendor_profile_id IS NULL
    OR NOT (vendor_profile_id IN (SELECT public.my_reader_shop_ids()))
    OR thread_id IN (SELECT public.current_thread_ids())
    OR (
      sender_role IS DISTINCT FROM 'system'::public.chat_sender_role
      AND is_bot IS NOT TRUE
      AND proposal_id IS NULL
      AND change_order_id IS NULL
      AND amendment_id IS NULL
      AND vendor_offer_id IS NULL
      AND offered_service_id IS NULL
      AND NOT (vendor_profile_id IN (SELECT public.my_shops_without_clients_ids()))
    )
  );

-- …and it doesn't write as the shop.
DROP POLICY IF EXISTS chat_messages_a_reading_seat_writes_nothing ON public.chat_messages;
CREATE POLICY chat_messages_a_reading_seat_writes_nothing ON public.chat_messages
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    vendor_profile_id IS NULL
    OR NOT (vendor_profile_id IN (SELECT public.my_reader_shop_ids()))
    OR (thread_id IN (SELECT public.current_thread_ids())
        AND sender_role IS DISTINCT FROM 'vendor'::public.chat_sender_role)
  );

-- 3 · Asks for a change (a counter, a payment plan): the shop's side is the owner, a Shop Manager, and whoever was given
--     the client. The table and the function that reads it for the card say the same.
ALTER POLICY booking_change_asks_members_read ON public.booking_change_asks
  USING (
    thread_id IN (SELECT public.current_thread_ids())
    OR (vendor_profile_id, event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
    OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
    OR thread_id IN (SELECT public.admin_disputed_thread_ids())
  );
-- (change_asks_read is replaced with that one line changed: any seat of the shop -> whoever was given the client.)
CREATE OR REPLACE FUNCTION public.change_asks_read(p_thread_id uuid)
 RETURNS TABLE(ask_id uuid, subject text, note text, asked_at timestamp with time zone, status text, proposal_id uuid, amount_centavos bigint, scope_label text, proposed_plan jsonb, good_until date, raised_by text, answer_proposal_id uuid, kind text, money_hidden boolean, sender_is_you boolean, sender_name text, sender_seat text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT a.ask_id, a.subject, a.note, a.asked_at, a.status, a.proposal_id,
         CASE WHEN h.hidden THEN NULL ELSE a.amount_centavos END,
         a.scope_label,
         CASE WHEN h.hidden THEN NULL ELSE a.proposed_plan END,
         a.good_until, a.raised_by, a.answer_proposal_id,
         CASE WHEN a.amount_centavos IS NOT NULL THEN 'counter' WHEN a.proposed_plan IS NOT NULL THEN 'plan' ELSE 'words' END,
         h.hidden,
         a.asked_by IS NOT DISTINCT FROM auth.uid() AND auth.uid() IS NOT NULL,
         w.name, w.seat
    FROM public.booking_change_asks a
    CROSS JOIN LATERAL (SELECT public.chat_thread_money_hidden(p_thread_id) AS hidden) h
    -- Who on the hosts' side sent it, for a reader on the hosts' side. The shop keeps reading "The hosts".
    LEFT JOIN LATERAL (
      SELECT COALESCE(NULLIF(btrim(u.first_name), ''), NULLIF(split_part(btrim(COALESCE(u.display_name, '')), ' ', 1), '')) AS name,
             public.hosts_side_seat(a.event_id, a.asked_by) AS seat
        FROM public.users u
       WHERE u.user_id = a.asked_by
         AND a.raised_by IS DISTINCT FROM 'supplier'
         AND a.thread_id IN (SELECT public.current_thread_ids())
         AND a.vendor_profile_id NOT IN (SELECT public.current_vendor_profile_ids())
    ) w ON TRUE
   WHERE a.thread_id = p_thread_id
     -- The SAME admission as booking_change_asks_members_read (hosts' side · the shop · an admin inside an open
     -- dispute) — never wider.
     AND (a.thread_id IN (SELECT public.current_thread_ids())
          OR (a.vendor_profile_id, a.event_id) IN (SELECT g.vendor_profile_id, g.event_id FROM public.my_given_clients() g)
          OR a.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
          OR a.thread_id IN (SELECT public.admin_disputed_thread_ids()))
   ORDER BY a.asked_at DESC
   LIMIT 40;
$function$;

-- 4 · A cake or gown design carries its estimate. An Account or Branch Manager reads it by `…_given_read`, unchanged.
ALTER POLICY cake_designs_member_read ON public.cake_designs
  USING (thread_id IN (
    SELECT t.thread_id FROM public.chat_threads t
     WHERE t.event_id IN (SELECT public.current_couple_event_ids())
        OR t.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
        OR (t.vendor_profile_id IN (SELECT public.current_vendor_ids('agent'))
            AND t.event_id IN (SELECT public.agent_customer_event_ids()))));

ALTER POLICY gown_designs_member_read ON public.gown_designs
  USING (vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
    OR thread_id IN (
    SELECT t.thread_id FROM public.chat_threads t
     WHERE t.event_id IN (SELECT public.current_couple_event_ids())
        OR t.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
        OR (t.vendor_profile_id IN (SELECT public.current_vendor_ids('agent'))
            AND t.event_id IN (SELECT public.agent_customer_event_ids()))));

-- 5 · A reading seat doesn't open, answer or close a poll or a decision, and gives no heart, as the shop. `chat_may_write` is
--     the one question behind all of those (`a_reader_writes_nothing`); it now asks for a seat that answers clients.
--     Whoever is in the chat by the event itself keeps what that seat gives.
CREATE OR REPLACE FUNCTION public.chat_may_write(p_thread_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT auth.uid() IS NULL OR COALESCE((
    SELECT t.kind IS DISTINCT FROM 'supplier'
        OR t.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
        OR t.vendor_profile_id IN (SELECT public.current_vendor_ids('agent'))
        OR ((t.vendor_profile_id NOT IN (SELECT public.my_reader_shop_ids()) OR t.thread_id IN (SELECT public.current_thread_ids()))
            AND NOT public.seat_is_a_suppliers(t.event_id, auth.uid())
            AND (public.helper_may_change(t.event_id, 'vendors')
                 OR (t.event_id NOT IN (SELECT public.switched_off_event_ids())
                     AND EXISTS (SELECT 1 FROM public.event_moderators m
                                  WHERE m.event_id = t.event_id AND m.user_id = auth.uid()
                                    AND m.accepted_at IS NOT NULL AND m.removed_at IS NULL
                                    AND m.role_subtype = 'wedding_planner_external'))))
      FROM public.chat_threads t
     WHERE t.thread_id = p_thread_id
  ), FALSE);
$$;

-- 6 · Polls and decisions follow the chat: closed to the roles without clients (Marketing, Event Crew). Each of the five
--     can be read by itself, so each has the rule. A heart follows its message (`…_follow_the_message`), unchanged.
DROP POLICY IF EXISTS chat_polls_not_for_a_role_without_clients ON public.chat_polls;
CREATE POLICY chat_polls_not_for_a_role_without_clients ON public.chat_polls
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (thread_id IN (SELECT public.current_thread_ids()) OR thread_id NOT IN (SELECT public.my_threads_without_clients_ids()));
DROP POLICY IF EXISTS chat_poll_choices_not_for_a_role_without_clients ON public.chat_poll_choices;
CREATE POLICY chat_poll_choices_not_for_a_role_without_clients ON public.chat_poll_choices
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (thread_id IN (SELECT public.current_thread_ids()) OR thread_id NOT IN (SELECT public.my_threads_without_clients_ids()));
DROP POLICY IF EXISTS chat_poll_votes_not_for_a_role_without_clients ON public.chat_poll_votes;
CREATE POLICY chat_poll_votes_not_for_a_role_without_clients ON public.chat_poll_votes
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (thread_id IN (SELECT public.current_thread_ids()) OR thread_id NOT IN (SELECT public.my_threads_without_clients_ids()));
DROP POLICY IF EXISTS chat_decision_topics_not_for_a_role_without_clients ON public.chat_decision_topics;
CREATE POLICY chat_decision_topics_not_for_a_role_without_clients ON public.chat_decision_topics
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (thread_id IN (SELECT public.current_thread_ids()) OR thread_id NOT IN (SELECT public.my_threads_without_clients_ids()));
DROP POLICY IF EXISTS chat_decision_messages_not_for_a_role_without_clients ON public.chat_decision_messages;
CREATE POLICY chat_decision_messages_not_for_a_role_without_clients ON public.chat_decision_messages
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (thread_id IN (SELECT public.current_thread_ids()) OR thread_id NOT IN (SELECT public.my_threads_without_clients_ids()));

-- 7 · Who a line is from. Somebody who helps in the shop and is also the event's coordinator or the hosts' helper spoke
--     for the shop; that is refused now (part 2), so they speak as what they are on the event. One arm is changed
--     ('viewer' -> 'agent'); the rest of the function is as it was (20271416650400).
CREATE OR REPLACE FUNCTION public.tg_chat_messages_derive_sender()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid    uuid;
  v_role   public.chat_sender_role;
  v_couple boolean;
  v_vendor boolean;
  v_kind   text;
BEGIN
  -- Service role, the table owner and migrations author 'system' rows, bot
  -- replies and demo seeds with an explicit sender. They are the server; there
  -- is nothing to derive them from and nothing to protect them against.
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION
      'chat_messages: no signed-in identity to attribute this message to'
      USING ERRCODE = '42501';
  END IF;

  -- 🆕 A GROUP (20271340374819): a member writes as who they are on the event.
  v_kind := public.chat_thread_kind(NEW.thread_id);
  IF v_kind = 'group' THEN
    IF NEW.sent_as IS NOT NULL THEN
      RAISE EXCEPTION 'chat_messages: a group line is written as yourself'
        USING ERRCODE = '42501';
    END IF;
    IF NOT public.chat_group_i_am_in(NEW.thread_id) THEN
      RAISE EXCEPTION
        'chat_messages: sender is not a party to this conversation'
        USING ERRCODE = '42501';
    END IF;
    v_role := CASE public.chat_group_my_kind(NEW.event_id)
                WHEN 'host'        THEN 'couple'::public.chat_sender_role
                WHEN 'coordinator' THEN 'coordinator'::public.chat_sender_role
                WHEN 'supplier'    THEN 'vendor'::public.chat_sender_role
                WHEN 'guest'       THEN 'guest'::public.chat_sender_role
                ELSE NULL
              END;
    IF v_role IS NULL THEN
      RAISE EXCEPTION
        'chat_messages: sender is not a party to this conversation'
        USING ERRCODE = '42501';
    END IF;
    NEW.sender_role    := v_role;
    NEW.sender_user_id := v_uid;
    RETURN NEW;
  END IF;

  -- A couple member of the event.
  v_couple := NEW.event_id IN (SELECT public.current_couple_event_ids());
  -- The vendor profile's owner, or an owner/admin team member; or an Account or Branch Manager, on an event their
  -- assigned service serves or a client given to them. A reading seat (Helper, Event Crew, Marketing) never speaks for
  -- the shop, so somebody who is also on the event itself speaks as what they are there.
  v_vendor := public.may_change_client(NEW.vendor_profile_id, NEW.event_id)
           OR (NEW.vendor_profile_id IN (SELECT public.current_vendor_ids('agent'))
               AND NEW.event_id IN (SELECT public.agent_customer_event_ids()));

  -- 🆕 THE SCREEN ASKED FOR A SIDE (owner 2026-11-11). Honoured only when held.
  IF NEW.sent_as = 'vendor' THEN
    IF NOT coalesce(v_vendor, false) THEN
      RAISE EXCEPTION
        'chat_messages: sender does not stand on the shop side of this conversation'
        USING ERRCODE = '42501';
    END IF;
    v_role := 'vendor';
  ELSIF NEW.sent_as = 'couple' THEN
    IF NOT coalesce(v_couple, false) THEN
      RAISE EXCEPTION
        'chat_messages: sender is not a host of this event'
        USING ERRCODE = '42501';
    END IF;
    v_role := 'couple';
  ELSIF NEW.sent_as IS NOT NULL THEN
    -- The CHECK constraint refuses this too; said here so the reason is legible.
    RAISE EXCEPTION
      'chat_messages: sent_as must be couple or vendor'
      USING ERRCODE = '42501';
  ELSE
    -- No side asked: the derivation as it was (couple first, matching lib/chat-send.ts).
    SELECT CASE
      WHEN coalesce(v_couple, false) THEN 'couple'::public.chat_sender_role
      WHEN coalesce(v_vendor, false) THEN 'vendor'::public.chat_sender_role
      -- A coordinator / planner of THIS event, in THIS thread (20271333348826).
      WHEN NEW.thread_id IN (SELECT public.current_thread_ids())
       AND EXISTS (SELECT 1 FROM public.event_members em
                    WHERE em.event_id = NEW.event_id
                      AND em.user_id = v_uid
                      AND em.member_type = 'coordinator')
        THEN 'coordinator'::public.chat_sender_role
      ELSE NULL
    END INTO v_role;
  END IF;

  IF v_role IS NULL THEN
    RAISE EXCEPTION
      'chat_messages: sender is not a party to this conversation'
      USING ERRCODE = '42501';
  END IF;

  NEW.sender_role    := v_role;
  NEW.sender_user_id := v_uid;
  RETURN NEW;
END;
$function$;
