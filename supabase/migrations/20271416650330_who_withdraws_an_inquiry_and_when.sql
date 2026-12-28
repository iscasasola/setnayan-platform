-- Who withdraws an inquiry, and when.
--
-- 1 · tg_chat_threads_guard_sides, additions only:
--     · a conversation opens neither withdrawn nor answered;
--     · the time of the first reply is written by Setnayan (the trigger on the first message, or the server);
--     · archived_at is the hosts' to set and to empty; its first time stays while it is set, and it is about now;
--     · where an inquiry came from, how well it fits and when it was announced are written by Setnayan;
--     · the guest count an inquiry was sent with is the hosts'.
-- 2 · vendor_inquiry_missed, one line: an inquiry withdrawn before the shop's time to answer was over was not missed;
--     one withdrawn after that time, unanswered, was missed and stays so. The time is the function's own: p_sla_hours
--     from the moment it was sent (48 hours unless asked otherwise). The waiting is measured to the withdrawal when
--     there is one: COALESCE(ct.archived_at, now()). An inquiry the hosts brought back counts from the moment it was
--     sent, as before.

BEGIN;

CREATE OR REPLACE FUNCTION public.tg_chat_threads_guard_sides()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_couple   BOOLEAN;
  v_supplier BOOLEAN;
  v_what     TEXT;
BEGIN
  -- Privileged: the service role, a SECURITY DEFINER body (runs as its owner),
  -- a migration / direct connection, or an admin's own session.
  IF current_user NOT IN ('authenticated', 'anon') OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  -- ── INSERT: a new conversation opens as a plain inquiry ───────────────────
  IF TG_OP = 'INSERT' THEN
    -- 0 · …and it is opened by the event's own side (N5, 2026-09-11). A
    -- supplier's own shop arm is NOT an opener: no browser path of a supplier's
    -- opens a thread (every supplier-initiated thread — the claimed invite, the
    -- admin's demo inquiries — is written by the service role), and on its own
    -- that arm let any supplier follow their own shop and drop a conversation
    -- into ANY couple's inbox. The couple arm and the agent arm (a shop's agent
    -- on a customer event they were given) stay exactly as the insert policy
    -- has them.
    IF NOT (
         NEW.event_id IN (SELECT public.current_couple_event_ids())
         OR (NEW.vendor_profile_id IN (SELECT public.current_vendor_ids('viewer'))
             AND NEW.event_id IN (SELECT public.agent_customer_event_ids()))
       ) THEN
      RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: a conversation is opened from the event''s side — a supplier cannot start one on an event they are not part of'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.inquiry_status IS DISTINCT FROM 'pending'::public.chat_inquiry_status
       OR NEW.accepted_at IS NOT NULL
       OR NEW.declined_at IS NOT NULL
       OR NEW.decline_reason IS NOT NULL
       OR NEW.displaced_from_status IS NOT NULL
       OR NEW.locked_at IS NOT NULL
       OR NEW.agreed_price_centavos IS NOT NULL
       OR NEW.locked_by_user_id IS NOT NULL
       OR NEW.archived_at IS NOT NULL
       OR NEW.vendor_first_reply_at IS NOT NULL THEN
      RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: a new conversation opens as a pending inquiry — its answer and its lock are not the opener''s to write'
        USING ERRCODE = '42501';
    END IF;
    -- 0b · Where it came from, how well it fits and when it was announced are written by Setnayan afterwards.
    IF NEW.inquiry_source IS NOT NULL
       OR NEW.referring_chapter_id IS NOT NULL
       OR NEW.is_returning IS TRUE
       OR NEW.inquiry_via IS NOT NULL
       OR NEW.inquiry_utm IS NOT NULL
       OR NEW.compat_score_at_inquiry IS NOT NULL
       OR NEW.compat_reasons IS NOT NULL
       OR NEW.last_push_notified_at IS NOT NULL THEN
      RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: where an inquiry came from and how well it fits are recorded by Setnayan, not written from a browser'
        USING ERRCODE = '42501';
    END IF;
    IF (NEW.pax_current IS NOT NULL OR NEW.pax_at_inquiry IS NOT NULL)
       AND NEW.event_id NOT IN (SELECT public.current_couple_event_ids()) THEN
      RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: the guest count of an inquiry is the hosts'' to give'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- ── UPDATE ────────────────────────────────────────────────────────────────
  -- 1 · WHO the conversation is between never changes.
  IF NEW.thread_id IS DISTINCT FROM OLD.thread_id
     OR NEW.public_id IS DISTINCT FROM OLD.public_id
     OR NEW.event_id IS DISTINCT FROM OLD.event_id
     OR NEW.vendor_profile_id IS DISTINCT FROM OLD.vendor_profile_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: a conversation cannot be moved to another supplier or event'
      USING ERRCODE = '42501';
  END IF;

  -- 2 · The LOCK is stamped only by the server, after its own checks.
  IF NEW.locked_at IS DISTINCT FROM OLD.locked_at
     OR NEW.agreed_price_centavos IS DISTINCT FROM OLD.agreed_price_centavos
     OR NEW.locked_by_user_id IS DISTINCT FROM OLD.locked_by_user_id THEN
    RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: the lock and the agreed price are recorded by Setnayan, not written from a browser'
      USING ERRCODE = '42501';
  END IF;

  -- 2b · The first reply is stamped by Setnayan when the supplier's first message lands.
  IF NEW.vendor_first_reply_at IS DISTINCT FROM OLD.vendor_first_reply_at THEN
    RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: the time of the first reply is recorded by Setnayan, not written from a browser'
      USING ERRCODE = '42501';
  END IF;

  -- 2c · Where it came from, how well it fits and when it was announced are written by Setnayan. (The source, the
  --      chapter and "returning" are kept by guard_thread_provenance_columns.)
  IF NEW.inquiry_via IS DISTINCT FROM OLD.inquiry_via
     OR NEW.inquiry_utm IS DISTINCT FROM OLD.inquiry_utm
     OR NEW.compat_score_at_inquiry IS DISTINCT FROM OLD.compat_score_at_inquiry
     OR NEW.compat_reasons IS DISTINCT FROM OLD.compat_reasons
     OR NEW.last_push_notified_at IS DISTINCT FROM OLD.last_push_notified_at THEN
    RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: where an inquiry came from and how well it fits are recorded by Setnayan, not written from a browser'
      USING ERRCODE = '42501';
  END IF;

  -- Which side is asking — the same three arms chat_threads_member_update uses.
  v_couple := NEW.event_id IN (SELECT public.current_couple_event_ids());
  v_supplier := NEW.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
             OR (NEW.vendor_profile_id IN (SELECT public.current_vendor_ids('viewer'))
                 AND NEW.event_id IN (SELECT public.agent_customer_event_ids()));

  -- 3 · The supplier's ANSWER is the supplier's.
  IF (NEW.accepted_at IS DISTINCT FROM OLD.accepted_at
      OR NEW.declined_at IS DISTINCT FROM OLD.declined_at
      OR NEW.decline_reason IS DISTINCT FROM OLD.decline_reason)
     AND NOT v_supplier THEN
    RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: only the supplier answers an inquiry'
      USING ERRCODE = '42501';
  END IF;

  -- 3a · The guest count of an inquiry is the hosts'.
  IF (NEW.pax_current IS DISTINCT FROM OLD.pax_current OR NEW.pax_at_inquiry IS DISTINCT FROM OLD.pax_at_inquiry)
     AND NOT v_couple THEN
    RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: the guest count of an inquiry is the hosts'' to give'
      USING ERRCODE = '42501';
  END IF;

  -- 3b · The hosts withdraw an inquiry and bring it back. The first time stays while it is withdrawn, and a time that
  --      is not about now is the clock's own (the app stamps one removal with one time, so it is kept when it is).
  IF NEW.archived_at IS DISTINCT FROM OLD.archived_at THEN
    IF NOT v_couple THEN
      RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: only the hosts withdraw an inquiry or bring it back'
        USING ERRCODE = '42501';
    END IF;
    IF OLD.archived_at IS NOT NULL AND NEW.archived_at IS NOT NULL THEN
      NEW.archived_at := OLD.archived_at;
    ELSIF NEW.archived_at NOT BETWEEN now() - interval '5 minutes' AND now() + interval '5 minutes' THEN
      NEW.archived_at := now();
    END IF;
  END IF;

  -- 4 · The status moves only along the paths each side really has.
  IF NEW.inquiry_status IS DISTINCT FROM OLD.inquiry_status
     OR NEW.displaced_from_status IS DISTINCT FROM OLD.displaced_from_status THEN
    v_what := CASE
      -- supplier: answer a pending inquiry
      WHEN v_supplier
       AND OLD.inquiry_status = 'pending'
       AND NEW.inquiry_status IN ('accepted', 'declined')
       AND NEW.displaced_from_status IS NOT DISTINCT FROM OLD.displaced_from_status
        THEN 'answer'
      -- couple: set a rival aside when they lock someone else, remembering where it was
      WHEN v_couple
       AND OLD.inquiry_status IN ('pending', 'accepted')
       AND NEW.inquiry_status = 'displaced'
       AND NEW.displaced_from_status IS NOT DISTINCT FROM OLD.inquiry_status
        THEN 'displace'
      -- couple: bring it back to EXACTLY where it was, and clear the marker
      WHEN v_couple
       AND OLD.inquiry_status = 'displaced'
       AND OLD.displaced_from_status IS NOT NULL
       AND NEW.inquiry_status = OLD.displaced_from_status
       AND NEW.displaced_from_status IS NULL
        THEN 'revive'
      ELSE NULL
    END;
    IF v_what IS NULL THEN
      RAISE EXCEPTION 'CHAT_THREAD_SIDE_REFUSED: % → % is not a change this side of the conversation can make',
        OLD.inquiry_status, NEW.inquiry_status
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.vendor_inquiry_missed(p_vendor_profile_id uuid, p_sla_hours integer DEFAULT 48, p_since timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(declined integer, unanswered_over_sla integer, self_reported_no_response integer, waitlisted integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_sla INTEGER := GREATEST(1, LEAST(COALESCE(p_sla_hours, 48), 720)); -- 1h..30d
BEGIN
  IF NOT (
    p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
    OR public.is_console_admin()
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  RETURN QUERY
  SELECT
    (SELECT COUNT(*)::INTEGER
       FROM public.chat_threads ct
      WHERE ct.vendor_profile_id = p_vendor_profile_id
        AND ct.inquiry_status = 'declined'
        AND (p_since IS NULL OR ct.created_at >= p_since)),
    (SELECT COUNT(*)::INTEGER
       FROM public.chat_threads ct
      WHERE ct.vendor_profile_id = p_vendor_profile_id
        AND ct.inquiry_status = 'pending'
        AND ct.vendor_first_reply_at IS NULL
        AND ct.created_at < (COALESCE(ct.archived_at, now()) - make_interval(hours => v_sla))
        AND (p_since IS NULL OR ct.created_at >= p_since)),
    (SELECT COUNT(*)::INTEGER
       FROM public.inquiry_outcomes io
      WHERE io.vendor_profile_id = p_vendor_profile_id
        AND io.outcome = 'no_response'
        AND (p_since IS NULL OR io.recorded_at >= p_since)),
    (SELECT COUNT(*)::INTEGER
       FROM public.vendor_date_waitlist w
      WHERE w.vendor_profile_id = p_vendor_profile_id
        AND w.status IN ('pending', 'notified')
        AND (p_since IS NULL OR w.created_at >= p_since));
END;
$function$;

COMMIT;
