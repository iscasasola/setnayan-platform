-- who_sent_the_counter
-- A counter or a payment plan says who sent it, from the saved ask: the hosts read the sender's first name and, when it
-- was not a host, the seat they hold. A sender with no saved name is named by their seat, never as a host they are not.

-- The seat somebody holds, or last held, on the hosts' side of an event. 'host' is said of a host or a co-host only
-- (their membership, or a seat seat_is_full_cohost names). Any seat not named here is 'other', never a host.
CREATE OR REPLACE FUNCTION public.hosts_side_seat(p_event_id uuid, p_user_id uuid)
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.event_members em
                  WHERE em.event_id = p_event_id AND em.user_id = p_user_id AND em.member_type = 'couple') THEN 'host'
    ELSE COALESCE((SELECT CASE
                            WHEN public.seat_is_full_cohost(m.role_subtype) THEN 'host'
                            WHEN m.role_subtype = 'wedding_planner_external' THEN 'coordinator'
                            WHEN m.role_subtype = 'viewer' THEN 'helper'
                            WHEN m.role_subtype = 'family_helper' THEN 'family_helper'
                            ELSE 'other'
                          END
                     FROM public.event_moderators m
                    WHERE m.event_id = p_event_id AND m.user_id = p_user_id), 'other')
  END;
$function$;
REVOKE ALL ON FUNCTION public.hosts_side_seat(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hosts_side_seat(uuid, uuid) TO service_role;

DROP FUNCTION IF EXISTS public.change_asks_read(uuid);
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
          OR a.vendor_profile_id IN (SELECT public.current_vendor_ids())
          OR a.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
          OR a.thread_id IN (SELECT public.admin_disputed_thread_ids()))
   ORDER BY a.asked_at DESC
   LIMIT 40;
$function$;
REVOKE ALL ON FUNCTION public.change_asks_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.change_asks_read(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.ask_for_a_change(p_thread_id uuid, p_subject text, p_note text, p_proposal_id uuid DEFAULT NULL::uuid, p_form_id uuid DEFAULT NULL::uuid, p_amount_centavos bigint DEFAULT NULL::bigint, p_scope_label text DEFAULT NULL::text, p_proposed_plan jsonb DEFAULT NULL::jsonb, p_good_until date DEFAULT NULL::date, p_counters uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid      UUID := auth.uid();
  v_thread   public.chat_threads%ROWTYPE;
  v_live     public.vendor_proposals%ROWTYPE;
  v_prior    public.booking_change_asks%ROWTYPE;
  v_locked   BOOLEAN := FALSE;
  v_supplier BOOLEAN;
  v_counter  BOOLEAN := p_amount_centavos IS NOT NULL;
  v_plan     BOOLEAN := p_proposed_plan IS NOT NULL;
  v_scope    TEXT := NULLIF(btrim(COALESCE(p_scope_label, '')), '');
  v_today    DATE := (NOW() AT TIME ZONE 'Asia/Manila')::DATE;
  v_line_amt BIGINT;
  v_new_tot  BIGINT;
  v_floor    BIGINT;
  v_refusal  TEXT;
  v_id       UUID;
  v_name     TEXT;
  v_what     TEXT;
  v_note     TEXT := btrim(COALESCE(p_note, ''));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'ask_for_a_change: NOT_SIGNED_IN' USING ERRCODE = '42501';
  END IF;
  IF p_subject NOT IN ('quote', 'plan', 'form')
     OR char_length(v_note) > 1000
     OR (v_counter AND v_plan)
     OR (v_counter AND (p_subject <> 'quote' OR p_amount_centavos <= 0))
     OR (v_plan AND p_subject <> 'plan')
     OR (v_scope IS NOT NULL AND NOT v_counter)
     OR (NOT v_counter AND NOT v_plan AND char_length(v_note) < 1) THEN
    RAISE EXCEPTION 'ask_for_a_change: BAD_ASK — say what should change (1–1000 characters)' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_thread FROM public.chat_threads WHERE thread_id = p_thread_id;
  IF v_thread.thread_id IS NULL THEN
    RAISE EXCEPTION 'ask_for_a_change: NOT_IN_THIS_CHAT' USING ERRCODE = '42501';
  END IF;
  v_supplier := v_thread.vendor_profile_id IN (SELECT public.current_vendor_ids())
             OR v_thread.vendor_profile_id IN (SELECT public.current_vendor_profile_ids());
  -- The shop never ASKS (it writes); it may counter a counter or propose a plan, both answered by the hosts.
  IF v_supplier AND NOT (v_counter OR v_plan) THEN
    RAISE EXCEPTION 'ask_for_a_change: NOT_THE_HOSTS_SIDE' USING ERRCODE = '42501';
  END IF;
  IF NOT v_supplier AND NOT (p_thread_id IN (SELECT public.current_thread_ids())) THEN
    RAISE EXCEPTION 'ask_for_a_change: NOT_IN_THIS_CHAT' USING ERRCODE = '42501';
  END IF;

  IF (v_counter OR v_plan) AND public.chat_money_hidden(v_thread.event_id, v_thread.vendor_profile_id) THEN
    RAISE EXCEPTION 'ask_for_a_change: AMOUNTS_ARE_THE_HOSTS' USING ERRCODE = '42501';
  END IF;
  IF (v_counter OR v_plan) AND NOT v_supplier
     AND NOT public.may_propose_price(v_thread.event_id, v_thread.vendor_profile_id) THEN
    RAISE EXCEPTION 'ask_for_a_change: PRICE_IS_THE_HOSTS' USING ERRCODE = '42501';
  END IF;

  IF p_subject IN ('quote', 'plan') THEN
    IF p_proposal_id IS NULL THEN
      RAISE EXCEPTION 'ask_for_a_change: NO_QUOTE' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO v_live
      FROM public.vendor_proposals vp
     WHERE vp.proposal_id = p_proposal_id
       AND vp.event_id = v_thread.event_id
       AND vp.vendor_profile_id = v_thread.vendor_profile_id;
    IF v_live.proposal_id IS NULL THEN
      RAISE EXCEPTION 'ask_for_a_change: NO_QUOTE' USING ERRCODE = '22023';
    END IF;
    v_locked := CASE WHEN p_subject = 'quote' THEN v_live.changes_locked ELSE v_live.plan_locked END;
  ELSE
    IF p_form_id IS NOT NULL THEN
      SELECT fs.locked INTO v_locked FROM public.event_form_sends fs
       WHERE fs.event_id = v_thread.event_id AND fs.form_id = p_form_id
         AND fs.vendor_profile_id = v_thread.vendor_profile_id;
    ELSE
      SELECT qr.locked INTO v_locked FROM public.event_question_requests qr
       WHERE qr.event_id = v_thread.event_id AND qr.vendor_profile_id = v_thread.vendor_profile_id;
    END IF;
    IF v_locked IS NULL THEN
      RAISE EXCEPTION 'ask_for_a_change: NO_FORM' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_locked THEN
    RAISE EXCEPTION 'ask_for_a_change: ITEM_LOCKED — the supplier made this final' USING ERRCODE = 'P0001';
  END IF;

  IF v_counter OR v_plan THEN
    -- Only on the LIVE quote, never on a booked deal (booked deals keep the change-order path), never already lapsed.
    IF v_live.status NOT IN ('sent', 'viewed', 'accepted') OR EXISTS (
         SELECT 1 FROM public.vendor_proposals o
          WHERE o.event_id = v_live.event_id AND o.vendor_profile_id = v_live.vendor_profile_id
            AND o.status IN ('sent', 'viewed', 'accepted') AND o.created_at > v_live.created_at) THEN
      RAISE EXCEPTION 'ask_for_a_change: QUOTE_MOVED — the quote changed since; look at the new one' USING ERRCODE = '22023';
    END IF;
    IF public.vendor_requote_blocker(v_live.event_id, v_live.vendor_profile_id) IS NOT NULL THEN
      RAISE EXCEPTION 'ask_for_a_change: DEAL_LOCKED — this booking is confirmed; use a change order' USING ERRCODE = 'P0001';
    END IF;
    IF p_good_until IS NOT NULL AND p_good_until < v_today THEN
      RAISE EXCEPTION 'ask_for_a_change: GOOD_UNTIL_PAST' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_counter THEN
    v_new_tot := p_amount_centavos;
    IF v_scope IS NOT NULL THEN
      SELECT (e ->> 'amount_centavos')::BIGINT INTO v_line_amt
        FROM jsonb_array_elements(COALESCE(v_live.line_items, '[]'::jsonb)) e
       WHERE lower(btrim(e ->> 'label')) = lower(v_scope) AND (e ->> 'amount_centavos') IS NOT NULL
       LIMIT 1;
      IF v_line_amt IS NULL THEN
        RAISE EXCEPTION 'ask_for_a_change: NO_SUCH_LINE' USING ERRCODE = '22023';
      END IF;
      v_new_tot := v_live.total_centavos - v_line_amt + p_amount_centavos;
    END IF;
    v_floor := public.quote_floor_of(v_live.event_id, v_live.vendor_profile_id);
    IF v_floor IS NOT NULL AND v_new_tot < v_floor THEN
      RAISE EXCEPTION 'ask_for_a_change: BELOW_PAID_FLOOR — a counter may not go below the paid quotation' USING ERRCODE = '23514';
    END IF;
  END IF;

  IF v_plan THEN
    v_refusal := public.change_ask_plan_refusal(p_proposed_plan, v_live.payment_schedule, v_live.total_centavos,
                                                public.change_ask_paid_seqs(v_live.event_id, v_live.vendor_profile_id));
    IF v_refusal IS NOT NULL THEN
      RAISE EXCEPTION 'ask_for_a_change: %', v_refusal USING ERRCODE = '23514';
    END IF;
  END IF;

  -- Countering an open counter (or plan) from the OTHER side: it becomes 'countered', this one is the live answer.
  IF p_counters IS NOT NULL THEN
    SELECT * INTO v_prior FROM public.booking_change_asks WHERE ask_id = p_counters FOR UPDATE;
    IF v_prior.ask_id IS NULL OR v_prior.thread_id <> p_thread_id OR v_prior.status <> 'open'
       OR v_prior.raised_by = (CASE WHEN v_supplier THEN 'supplier' ELSE 'host' END)
       OR (v_prior.amount_centavos IS NULL AND v_prior.proposed_plan IS NULL) THEN
      RAISE EXCEPTION 'ask_for_a_change: COUNTER_NOT_OPEN' USING ERRCODE = '22023';
    END IF;
    IF v_prior.good_until IS NOT NULL AND v_prior.good_until < v_today THEN
      RAISE EXCEPTION 'ask_for_a_change: COUNTER_EXPIRED — ask again' USING ERRCODE = '22023';
    END IF;
    UPDATE public.booking_change_asks
       SET status = 'countered', answered_by = v_uid, answered_at = NOW()
     WHERE ask_id = p_counters;
  END IF;

  INSERT INTO public.booking_change_asks
    (thread_id, event_id, vendor_profile_id, subject, proposal_id, form_id, note, asked_by,
     amount_centavos, scope_label, proposed_plan, good_until, raised_by)
  VALUES
    (p_thread_id, v_thread.event_id, v_thread.vendor_profile_id, p_subject,
     CASE WHEN p_subject = 'form' THEN NULL ELSE p_proposal_id END,
     CASE WHEN p_subject = 'form' THEN p_form_id ELSE NULL END,
     v_note, v_uid,
     p_amount_centavos, v_scope, p_proposed_plan,
     CASE WHEN v_counter OR v_plan THEN p_good_until ELSE NULL END,
     CASE WHEN v_supplier THEN 'supplier' ELSE 'host' END)
  RETURNING ask_id INTO v_id;

  IF v_supplier THEN
    SELECT NULLIF(btrim(vp.business_name), '') INTO v_name FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = v_thread.vendor_profile_id;
  ELSE
    SELECT NULLIF(btrim(u.first_name), '') INTO v_name FROM public.users u WHERE u.user_id = v_uid;
  END IF;
  v_name := COALESCE(v_name, CASE WHEN v_supplier THEN 'The supplier'
                                 ELSE CASE public.hosts_side_seat(v_thread.event_id, v_uid)
                                        WHEN 'host' THEN 'A host'
                                        WHEN 'coordinator' THEN 'The coordinator'
                                        WHEN 'helper' THEN 'A limited helper'
                                        WHEN 'family_helper' THEN 'A family helper'
                                        ELSE 'Somebody on the hosts’ side'
                                      END END);

  IF v_counter THEN
    -- "Counter · the total · ₱57,000 · Ana" — the stream draws its card (lib/chat-card-lines.ts changeAskFromLine).
    PERFORM public.chat_record_post_line(
      v_thread.event_id, v_thread.vendor_profile_id,
      'Counter · ' || COALESCE(v_scope, 'the total') || ' · ' || public.change_ask_peso(p_amount_centavos) || ' · ' || v_name,
      'Counter · ' || CASE WHEN v_scope IS NULL THEN 'the total' ELSE 'one line' END || ' · ' || v_name);
  ELSIF v_plan THEN
    PERFORM public.chat_record_post_line(v_thread.event_id, v_thread.vendor_profile_id, 'Plan proposed · ' || v_name, 'Plan proposed · ' || v_name);
  ELSE
    v_what := CASE p_subject WHEN 'quote' THEN 'Quotation' WHEN 'plan' THEN 'Payment plan' ELSE 'Form' END;
    PERFORM public.chat_record_post_line(
      v_thread.event_id, v_thread.vendor_profile_id,
      'Asked for a change · ' || v_what || ' · ' || v_name || ' — “' || left(v_note, 300) || '”',
      'Asked for a change · ' || v_what || ' · ' || v_name);
  END IF;
  RETURN v_id;
END;
$function$;
