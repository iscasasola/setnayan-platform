-- One question for whoever answers for a shop: may this person change this client? The owner and a manager, for every
-- client; the rank 'agent' (Account Manager, Branch Manager), for the clients given to them. The answers and offers below
-- asked only for a seat in the shop. The hosts' side reads and answers as before, and what was already answered stays.
-- Bodies as they were, only that question changed. Safe to run twice.

CREATE OR REPLACE FUNCTION public.may_change_client(p_vendor_profile_id uuid, p_event_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(
    p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
    OR EXISTS (
      SELECT 1 FROM public.vendor_team_members tm
       WHERE tm.vendor_profile_id = p_vendor_profile_id
         AND tm.user_id = auth.uid()
         AND tm.role = 'agent'
         AND tm.deactivated_at IS NULL
         AND p_event_id = ANY (public.clients_given_to_me(p_vendor_profile_id))),
    false);
$function$;
REVOKE ALL ON FUNCTION public.may_change_client(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.may_change_client(uuid, uuid) TO authenticated, service_role;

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
  -- A counter and a plan come from whoever has this client.
  IF v_supplier AND NOT public.may_change_client(v_thread.vendor_profile_id, v_thread.event_id) THEN
    RAISE EXCEPTION 'ask_for_a_change: CLIENT_NOT_YOURS' USING ERRCODE = '42501';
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

CREATE OR REPLACE FUNCTION public.answer_change_ask(p_ask_id uuid, p_answer text, p_note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid      UUID := auth.uid();
  v_ask      public.booking_change_asks%ROWTYPE;
  v_supplier BOOLEAN;
  v_priced   BOOLEAN;
  v_new      UUID;
  v_total    BIGINT;
  v_what     TEXT;
  v_line     TEXT;
  v_note     TEXT := NULLIF(btrim(COALESCE(p_note, '')), '');
BEGIN
  IF v_uid IS NULL OR p_answer NOT IN ('revised', 'declined', 'accepted') THEN
    RAISE EXCEPTION 'answer_change_ask: BAD_ANSWER' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_ask FROM public.booking_change_asks WHERE ask_id = p_ask_id FOR UPDATE;
  IF v_ask.ask_id IS NULL THEN
    RAISE EXCEPTION 'answer_change_ask: NOT_THE_SUPPLIER' USING ERRCODE = '42501';
  END IF;
  v_supplier := v_ask.vendor_profile_id IN (SELECT public.current_vendor_ids())
             OR v_ask.vendor_profile_id IN (SELECT public.current_vendor_profile_ids());
  -- The OTHER side answers: the shop answers the hosts; the hosts' side (in this chat) answers the shop.
  IF v_ask.raised_by = 'host' AND NOT v_supplier THEN
    RAISE EXCEPTION 'answer_change_ask: NOT_THE_SUPPLIER' USING ERRCODE = '42501';
  END IF;
  -- ...and in the shop, whoever has this client.
  IF v_ask.raised_by = 'host' AND NOT public.may_change_client(v_ask.vendor_profile_id, v_ask.event_id) THEN
    RAISE EXCEPTION 'answer_change_ask: CLIENT_NOT_YOURS' USING ERRCODE = '42501';
  END IF;
  IF v_ask.raised_by = 'supplier' AND (v_supplier OR NOT (v_ask.thread_id IN (SELECT public.current_thread_ids()))) THEN
    RAISE EXCEPTION 'answer_change_ask: NOT_THE_HOSTS_SIDE' USING ERRCODE = '42501';
  END IF;
  IF v_ask.status <> 'open' THEN
    RETURN 'already';
  END IF;
  v_priced := v_ask.amount_centavos IS NOT NULL OR v_ask.proposed_plan IS NOT NULL;
  IF v_priced AND public.chat_money_hidden(v_ask.event_id, v_ask.vendor_profile_id) THEN
    RAISE EXCEPTION 'answer_change_ask: AMOUNTS_ARE_THE_HOSTS' USING ERRCODE = '42501';
  END IF;
  IF v_priced AND v_ask.raised_by = 'supplier' AND NOT public.may_answer_quotes(v_ask.event_id) THEN
    RAISE EXCEPTION 'answer_change_ask: QUOTE_IS_THE_HOSTS' USING ERRCODE = '42501';
  END IF;
  IF (p_answer = 'revised' AND v_priced) OR (p_answer = 'accepted' AND NOT v_priced) THEN
    RAISE EXCEPTION 'answer_change_ask: BAD_ANSWER' USING ERRCODE = '22023';
  END IF;
  IF p_answer = 'accepted' THEN
    -- "Expired · ask again" — a counter whose Good until has passed can never be accepted.
    IF v_ask.good_until IS NOT NULL AND v_ask.good_until < (NOW() AT TIME ZONE 'Asia/Manila')::DATE THEN
      RAISE EXCEPTION 'answer_change_ask: COUNTER_EXPIRED — ask again' USING ERRCODE = '22023';
    END IF;
    v_new := public.change_ask_write_version(p_ask_id, CASE WHEN v_ask.raised_by = 'host' THEN v_ask.asked_by ELSE v_uid END);
  END IF;

  UPDATE public.booking_change_asks
     SET status = p_answer, answer_note = left(v_note, 500), answered_by = v_uid, answered_at = NOW(),
         answer_proposal_id = v_new
   WHERE ask_id = p_ask_id;

  IF v_priced THEN
    v_what := CASE WHEN v_ask.amount_centavos IS NOT NULL THEN 'Counter' ELSE 'Plan' END;
    IF p_answer = 'accepted' THEN
      SELECT total_centavos INTO v_total FROM public.vendor_proposals WHERE proposal_id = v_new;
      v_line := v_what || ' accepted · ' || public.change_ask_peso(v_total) || ' is the quote now';
    ELSE
      v_line := v_what || ' declined';
    END IF;
    PERFORM public.chat_record_post_line(v_ask.event_id, v_ask.vendor_profile_id, v_line, v_line);
    RETURN p_answer;
  END IF;

  v_what := CASE v_ask.subject WHEN 'quote' THEN 'Quotation' WHEN 'plan' THEN 'Payment plan' ELSE 'Form' END;
  PERFORM public.chat_record_post_line(
    v_ask.event_id, v_ask.vendor_profile_id,
    CASE p_answer
      WHEN 'revised' THEN 'Change asked · ' || v_what || ' · the supplier is sending a new version'
      ELSE 'Change asked · ' || v_what || ' · declined by the supplier' || COALESCE(' — “' || left(v_note, 300) || '”', '')
    END,
    CASE p_answer
      WHEN 'revised' THEN 'Change asked · ' || v_what || ' · the supplier is sending a new version'
      ELSE 'Change asked · ' || v_what || ' · declined by the supplier'
    END);
  RETURN p_answer;
END;
$function$;

CREATE OR REPLACE FUNCTION public.tg_chat_messages_offer_is_this_suppliers()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_shop  UUID;
  v_today DATE := (NOW() AT TIME ZONE 'Asia/Manila')::DATE;
BEGIN
  IF NEW.vendor_offer_id IS NULL THEN
    RETURN NEW;
  END IF;
  -- An UPDATE that leaves the offer and its day alone (ON DELETE SET NULL, an
  -- unrelated column) is not a new claim.
  IF TG_OP = 'UPDATE'
     AND NEW.vendor_offer_id IS NOT DISTINCT FROM OLD.vendor_offer_id
     AND NEW.offer_good_until IS NOT DISTINCT FROM OLD.offer_good_until THEN
    RETURN NEW;
  END IF;

  SELECT o.vendor_profile_id INTO v_shop FROM public.vendor_offers o WHERE o.id = NEW.vendor_offer_id;
  IF NOT FOUND OR v_shop IS DISTINCT FROM NEW.vendor_profile_id THEN
    RAISE EXCEPTION 'chat_messages: CARD_NOT_THIS_CONVERSATION — the offer is not this conversation''s supplier''s'
      USING ERRCODE = '42501';
  END IF;

  IF auth.uid() IS NOT NULL
     AND NOT public.may_change_client(NEW.vendor_profile_id, NEW.event_id) THEN
    RAISE EXCEPTION 'chat_messages: OFFER_NOT_YOURS — only the supplier drops their own offer'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.offer_good_until IS NULL OR NEW.offer_good_until < v_today THEN
    RAISE EXCEPTION 'chat_messages: OFFER_NEEDS_GOOD_UNTIL — a dropped offer needs a Good until day, today or later'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.recipient_user_id IS NOT NULL THEN
    RAISE EXCEPTION 'chat_messages: PRIVATE_IS_WORDS_ONLY — an offer is never a private message'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.vendor_agree_to_lock(p_event_vendor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_state       TEXT;
  v_expires_at  TIMESTAMPTZ;
  v_agreed_at   TIMESTAMPTZ;
  v_event_id    UUID;
  v_group       TEXT;
  v_status      TEXT;
  v_mvid        UUID;
  v_slot        UUID;
  v_rows        INTEGER;
  v_msg         TEXT;
  v_date        DATE;
  v_prec        TEXT;
  v_event_ids   UUID[];
  v_capacity    INT;
  v_used        INT;
  v_competing   INT;
  v_pkg_id      UUID;
  v_covered     INT;
  v_service     UUID;
  v_daily_cap   INT;
  v_own_qty     INT;
  v_own_style   TEXT;
BEGIN
  -- ── OWNERSHIP ──────────────────────────────────────────────────────────────
  -- NARROWED from the shipped gate, deliberately. current_vendor_event_vendor_ids()
  -- has a second arm matching on event_vendors.service_id via
  -- agent_assigned_service_ids() — and service_id is a column the COUPLE can
  -- write (authenticated holds UPDATE on it; no constraint ties it to
  -- marketplace_vendor_id). That was harmless while this RPC wrote an inert
  -- marker nobody read. It is NOT harmless now that this RPC is the only thing
  -- that creates a booking.
  -- 🔑 RULE: when an RPC becomes the sole authority for a booking, its ownership
  -- predicate may not key on a column the counterparty controls.
  -- So the question is asked of the shop that was actually ASKED (`marketplace_vendor_id`) and of this event.
  IF NOT EXISTS (
    SELECT 1
      FROM public.event_vendors ev
     WHERE ev.vendor_id = p_event_vendor_id
       AND public.may_change_client(ev.marketplace_vendor_id, ev.event_id)
  ) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;

  SELECT lock_request_state, lock_request_expires_at, lock_agreed_at,
         event_id, hard_single_group, status::TEXT, marketplace_vendor_id,
         service_time_slot_id, event_vendor_package_id
    INTO v_state, v_expires_at, v_agreed_at,
         v_event_id, v_group, v_status, v_mvid, v_slot, v_pkg_id
    FROM public.event_vendors
   WHERE vendor_id = p_event_vendor_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_state IS NULL THEN
    RETURN jsonb_build_object('status', 'not_requested', 'event_id', v_event_id);
  END IF;

  IF v_state = 'agreed' THEN
    RETURN jsonb_build_object(
      'status', 'already', 'agreed_at', v_agreed_at, 'event_id', v_event_id);
  END IF;

  IF v_state IN ('declined', 'cancelled', 'expired') THEN
    RETURN jsonb_build_object(
      'status', 'not_pending', 'current', v_state, 'event_id', v_event_id);
  END IF;

  -- LAZY EXPIRY. Kept even though a sweep now exists: the sweep fires on request
  -- traffic, so a vendor can still open a lapsed request between two passes.
  -- Flipping (rather than merely refusing) releases both pending indexes so the
  -- couple can ask again.
  IF v_expires_at IS NOT NULL AND v_expires_at <= NOW() THEN
    UPDATE public.event_vendors
       SET lock_request_state = 'expired',
           updated_at         = NOW()
     WHERE vendor_id = p_event_vendor_id
       AND lock_request_state = 'pending';
    RETURN jsonb_build_object(
      'status', 'expired', 'expired_at', v_expires_at, 'event_id', v_event_id);
  END IF;

  -- ── A CONFIRMED RIVAL IN THE COUPLE'S OWN CATEGORY ─────────────────────────
  -- The couple booked someone else for this hard-single category while the ask
  -- was outstanding. Close the request rather than leaving it to rot in the
  -- pending index. 'cancelled' is the honest value — every path that can confirm
  -- a hard-single sibling is couple-initiated, so the couple did withdraw it, by
  -- booking elsewhere — but the ACTOR IS STAMPED so the record does not lose the
  -- fact that the vendor was here and answered.
  IF v_group IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.event_vendors ev
     WHERE ev.event_id = v_event_id
       AND ev.hard_single_group = v_group
       AND ev.vendor_id <> p_event_vendor_id
       AND ev.archived_at IS NULL
       AND ev.package_role IS DISTINCT FROM 'covered'
       AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
  ) THEN
    UPDATE public.event_vendors
       SET lock_request_state        = 'cancelled',
           lock_request_cancelled_at = NOW(),
           lock_answered_by_user_id  = auth.uid(),
           updated_at                = NOW()
     WHERE vendor_id = p_event_vendor_id
       AND lock_request_state = 'pending';
    RETURN jsonb_build_object(
      'status', 'group_taken', 'event_id', v_event_id);
  END IF;

  -- ── OWNER DECISION 3 · DECLINE THE OTHERS FIRST ───────────────────────────
  -- Service_Schedule_and_Quotation_Flow_2026-06-02.md §T1.4. A vendor may not
  -- take one couple while other couples are still waiting on them for the same
  -- date: they must answer the others first, so nobody loses silently.
  -- Capacity is the owner's documented default of 1 (daily_booking_capacity was
  -- never built — see the header). A vendor with no date on the event has no
  -- date to compete on, so the rule does not apply.
  SELECT e.event_date, e.event_date_precision
    INTO v_date, v_prec
    FROM public.events e
   WHERE e.event_id = v_event_id;

  IF v_mvid IS NOT NULL AND v_date IS NOT NULL AND v_prec = 'day' THEN
    SELECT count(*) INTO v_competing
      FROM public.event_vendors ev
      JOIN public.events e2 ON e2.event_id = ev.event_id
     WHERE ev.marketplace_vendor_id = v_mvid
       AND ev.lock_request_state = 'pending'
       AND ev.archived_at IS NULL
       AND ev.vendor_id <> p_event_vendor_id
       AND e2.event_date = v_date
       AND e2.event_date_precision = 'day';

    IF COALESCE(v_competing, 0) > 0 THEN
      RETURN jsonb_build_object(
        'status', 'resolve_others_first',
        'competing', v_competing,
        'event_date', v_date,
        'event_id', v_event_id);
    END IF;
  END IF;

  -- ── TIME-SLOT CAPACITY ────────────────────────────────────────────────────
  -- Capacity is consumed HERE, not at the couple's ask, because the ask no
  -- longer books anything. The predicate mirrors acquire_service_time_slot's
  -- occupancy count (read from the live function, not retyped from memory).
  IF v_slot IS NOT NULL AND v_date IS NOT NULL AND v_prec = 'day' THEN
    SELECT slot_capacity INTO v_capacity
      FROM public.vendor_service_time_slots
     WHERE slot_id = v_slot
       AND is_active
     FOR UPDATE;

    IF v_capacity IS NOT NULL THEN
      SELECT array_agg(event_id) INTO v_event_ids
        FROM public.events
       WHERE event_date = v_date
         AND event_date_precision = 'day';

      SELECT count(*) INTO v_used
        FROM public.event_vendors
       WHERE service_time_slot_id = v_slot
         AND status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
         AND archived_at IS NULL
         AND event_id = ANY (v_event_ids)
         AND vendor_id <> p_event_vendor_id;

      IF v_used >= v_capacity THEN
        RETURN jsonb_build_object(
          'status', 'slot_full', 'event_id', v_event_id);
      END IF;
    END IF;
  END IF;

  -- ── PER-CARD DAILY LIMIT (LOCK-PATH 2 · 20271223386305) ────────────────────
  -- The couple's ASK is checked against the card's "Bookings per day"
  -- (vendors/actions.ts #2), but it is THIS yes that books — and it did not
  -- check the limit at all. Whatever grew the count between the ask and the
  -- yes (a Locked-QR claim, a booking made while the handshake was off, a limit
  -- the supplier lowered) let the yes go past it.
  -- Same rule as the ask and the bench search, and the SAME count — never a
  -- second one: a card with NO active time slot (a slotted card is judged by
  -- its slot, above), a daily_capacity above zero, a day-precise date, and
  -- service_card_bookings_on (booked statuses, not archived, day-precise
  -- events). A row that is already booked is not a new booking, so its yes is
  -- never refused here. The card row is locked first, so two yeses on one card
  -- cannot both read the last free place (NO KEY: bookings that merely
  -- reference the card are not blocked).
  IF v_date IS NOT NULL AND v_prec = 'day'
     AND v_status NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete') THEN
    SELECT ev.service_id INTO v_service
      FROM public.event_vendors ev
     WHERE ev.vendor_id = p_event_vendor_id;

    SELECT vs.availability_style INTO v_own_style FROM public.vendor_services vs WHERE vs.vendor_service_id = v_service;

    -- 🪑 A by-the-piece card is judged by its pieces WHETHER OR NOT it has time slots (review 2026-11-20): a slot
    -- counts bookings in the window, never pieces, so a slotted piece card checked only by its slot let a yes take
    -- more pieces than the card has. A card that is not by the piece and HAS an active slot is judged by the slot
    -- alone (above), exactly as before.
    IF v_service IS NOT NULL AND (v_own_style = 'piece' OR NOT EXISTS (
      SELECT 1 FROM public.vendor_service_time_slots t
       WHERE t.vendor_service_id = v_service
         AND t.is_active
    )) THEN
      PERFORM 1
        FROM public.vendor_services vs
       WHERE vs.vendor_service_id = v_service
       FOR NO KEY UPDATE;
      -- 🔒 STEP 4: the count spans every card that shares this one's stock (same shop, service, branch — or its halls),
      -- so locking this card's row alone let two yeses on two sharing cards both read the last free place. One lock
      -- per SHOP serializes every yes of the shop (and set_booked_quantity takes the same one, in the same order:
      -- booking row → card row → shop).
      PERFORM public.lock_shop_day_counts(v_service);
      -- 🪑 A by-the-piece card counts the booking's OWN pieces too: out + mine > have refuses. Every other card: mine = 1,
      -- so `out + 1 > cap` is exactly the old `out >= cap`. A piece booking with no number is refused — never "one".
      SELECT ev.booked_quantity INTO v_own_qty FROM public.event_vendors ev WHERE ev.vendor_id = p_event_vendor_id;
      IF v_own_style = 'piece' AND v_own_qty IS NULL THEN
        RETURN jsonb_build_object('status', 'pieces_needed', 'event_id', v_event_id);
      END IF;
      v_own_qty := CASE WHEN v_own_style = 'piece' THEN v_own_qty ELSE 1 END;
      -- 2026-11-06: the card's own number INSIDE its plan's bookings per date per card (Solo 1 · Pro 3 · Ultra 5 +
      -- bought). The only changed line of this function — `service_card_daily_limit` (§5 above).
      v_daily_cap := public.service_card_daily_limit(v_service);

      IF v_daily_cap IS NOT NULL AND v_daily_cap > 0
         AND public.service_card_bookings_on(v_service, v_date, p_event_vendor_id) + v_own_qty > v_daily_cap THEN
        RETURN jsonb_build_object(
          'status', 'daily_limit_reached', 'daily_limit', v_daily_cap, 'event_id', v_event_id);
      END IF;
    END IF;
  END IF;

  -- ── THE FLIP ──────────────────────────────────────────────────────────────
  -- One statement. state='agreed' AND status='contracted' land together or not
  -- at all. The status half is MONOTONE (see the header): a row that is already
  -- further up the ladder keeps its status, so agreeing can never demote a paid
  -- booking or release the vendor's held date.
  BEGIN
    UPDATE public.event_vendors
       SET lock_request_state       = 'agreed',
           lock_agreed_at           = NOW(),
           lock_answered_by_user_id = auth.uid(),
           lock_declined_at         = NULL,
           lock_decline_reason      = NULL,
           -- ── THE STAMPS THIS FUNCTION HAS ALWAYS BEEN SAID TO WRITE ────────
           -- Added 2026-08-17. `vendors/actions.ts` has asserted since slice A
           -- that "the agree RPC stamps both alongside 'contracted', exactly as
           -- acquire_service_time_slot already does". Half of that was true:
           -- acquire_service_time_slot DOES stamp both (read out of prod, not
           -- retyped); this function stamped NEITHER.
           --
           -- 🔑 A SENTENCE IS NOT A MECHANISM. The comment was written on the
           -- couple's side, describing what a different object would do, and
           -- nothing ever checked. Read the function body, not the prose about
           -- it.
           --
           -- WHY IT MATTERS THE INSTANT THE FLAG GOES ON: this becomes the main
           -- booking path, and ~10 features key off linked_vendor_profile_id —
           -- the supplier doorway on /{slug}, editorial first-pick credit, Real
           -- Stories credit, Papic attribution, stage-note recipients, showcase
           -- credits, the verified median, fraud detection, the plausibility
           -- scanner, venue-room-size. Every handshake booking would have been
           -- a 'contracted' row with a NULL link, i.e. invisible to all of them.
           --
           -- SHAPE COPIED FROM acquire_service_time_slot, which is the only
           -- other RPC that books: rank 1, link taken from the row's OWN
           -- marketplace_vendor_id.
           --
           -- COALESCE is DEFENCE IN DEPTH, NOT A LIVE SAFEGUARD — and I only know
           -- that because writing the test disproved my own reasoning. I added it
           -- believing the `OR is_admin()` arm of the ownership gate could reach a
           -- row whose marketplace_vendor_id is NULL, where a bare assignment
           -- would blank an existing link. It cannot:
           --   event_vendors_lock_request_marketplace_chk
           --     CHECK (lock_request_state IS DISTINCT FROM 'pending'
           --            OR marketplace_vendor_id IS NOT NULL)
           -- and this UPDATE only ever matches lock_request_state='pending'. So
           -- the row it guards against cannot exist today. Kept because it costs
           -- nothing and the constraint is one migration away from being relaxed;
           -- the constraint itself is now pinned by a test, so whoever relaxes it
           -- is told.
           -- 🔑 VERIFY YOUR OWN CONCLUSIONS TOO. This comment was going to assert
           -- a live hazard that the schema already forbids.
           selection_match_rank     = 1,
           linked_vendor_profile_id =
             COALESCE(marketplace_vendor_id, linked_vendor_profile_id),
           status = CASE
                      WHEN status IN ('contracted', 'deposit_paid',
                                      'delivered', 'complete')
                        THEN status
                      ELSE 'contracted'::public.vendor_status
                    END,
           updated_at               = NOW()
     WHERE vendor_id = p_event_vendor_id
       AND lock_request_state = 'pending';
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION
    -- ⚠ THE VERIFIED-SHOP TRIGGER RAISES check_violation ON THIS TABLE AND THE
    -- FLIP MAKES IT NEWLY REACHABLE — it used to fire on the couple's write,
    -- where finalizeVendor handled it. (A second one, the free-tier booking cap,
    -- was dropped 2026-10-28 — owner: "Remove the limit." — and its
    -- "fully booked" answer went with it.) The shipped RPC had NO exception block at
    -- all, so a vendor pressing Agree would have met a raw Postgres string.
    -- Discriminate on the message; a blanket handler would tell a fully verified
    -- vendor to finish their verification, which is how a real defect gets
    -- triaged as a user error and never investigated.
    WHEN check_violation THEN
      GET STACKED DIAGNOSTICS v_msg = MESSAGE_TEXT;
      IF v_msg LIKE 'vendor_not_verified%' THEN
        RETURN jsonb_build_object('status', 'not_verified', 'event_id', v_event_id);
      END IF;
      RAISE;  -- anything else is a real defect and must fail loudly.
    WHEN unique_violation THEN
      -- Raced a rival into the confirmed hard-single index between the
      -- pre-check above and this statement. Defence in depth, not the design.
      RETURN jsonb_build_object('status', 'group_taken', 'event_id', v_event_id);
  END;

  IF v_rows = 0 THEN
    SELECT lock_request_state, lock_agreed_at INTO v_state, v_agreed_at
      FROM public.event_vendors WHERE vendor_id = p_event_vendor_id;
    RETURN jsonb_build_object(
      'status', 'already', 'current', v_state,
      'agreed_at', v_agreed_at, 'event_id', v_event_id);
  END IF;

  -- ── A PACKAGE IS ONE ANSWER, N ROWS (PR-H slice B) ──────────────────────
  -- The package lock path cascades one ANCHOR row plus a COVERED row per kept
  -- line, all pointing at one event_vendor_packages booking. Only the anchor
  -- carries the request — the pending index's own predicate says so
  -- (package_role IS DISTINCT FROM 'covered'), and a covered line is not a
  -- separate question anybody could answer.
  --
  -- 🔑 SO AGREEING TO THE ANCHOR MUST BOOK THE WHOLE PACKAGE. Without this the
  -- supplier's yes would confirm ONE line and leave every other line of the
  -- package they just agreed to sitting at 'considering' — a half-booked
  -- package, which is not a state the product has copy for, a price for, or a
  -- way out of.
  --
  -- Same MONOTONE shape as the anchor's own flip: a covered row already further
  -- up the ladder keeps its status, so this can never demote a paid line. The
  -- booking row moves 'considering' → 'locked' and takes its locked_at receipt
  -- at the moment the receipt becomes true, not seven days earlier.
  --
  -- Only while the package itself is booked or being asked for: a row of a released package is answered for by itself.
  IF v_pkg_id IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.event_vendor_packages b
        WHERE b.booking_id = v_pkg_id AND b.status IN ('considering', 'locked')) THEN
    UPDATE public.event_vendors
       SET status = CASE
                      WHEN status IN ('contracted', 'deposit_paid',
                                      'delivered', 'complete')
                        THEN status
                      ELSE 'contracted'::public.vendor_status
                    END,
           updated_at = NOW()
     WHERE event_vendor_package_id = v_pkg_id
       AND package_role = 'covered'
       AND archived_at IS NULL;
    GET DIAGNOSTICS v_covered = ROW_COUNT;

    UPDATE public.event_vendor_packages
       SET status    = 'locked',
           locked_at = COALESCE(locked_at, NOW())
     WHERE booking_id = v_pkg_id
       AND status = 'considering';
  END IF;

  RETURN jsonb_build_object(
    'status', 'ok', 'agreed_at', NOW(), 'event_id', v_event_id,
    'package_lines_booked', COALESCE(v_covered, 0));
END;
$function$;

CREATE OR REPLACE FUNCTION public.vendor_decline_lock(p_event_vendor_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_state       TEXT;
  v_expires_at  TIMESTAMPTZ;
  v_declined_at TIMESTAMPTZ;
  v_reason      TEXT;
  v_event_id    UUID;
  v_rows        INTEGER;
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM public.event_vendors ev
     WHERE ev.vendor_id = p_event_vendor_id
       AND public.may_change_client(ev.marketplace_vendor_id, ev.event_id)
  ) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;

  v_reason := NULLIF(btrim(COALESCE(p_reason, '')), '');
  IF v_reason IS NOT NULL THEN
    v_reason := left(v_reason, 240);
  END IF;

  SELECT lock_request_state, lock_request_expires_at, lock_declined_at, event_id
    INTO v_state, v_expires_at, v_declined_at, v_event_id
    FROM public.event_vendors
   WHERE vendor_id = p_event_vendor_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_state IS NULL THEN
    RETURN jsonb_build_object('status', 'not_requested', 'event_id', v_event_id);
  END IF;

  IF v_state = 'declined' THEN
    RETURN jsonb_build_object(
      'status', 'already', 'declined_at', v_declined_at, 'event_id', v_event_id);
  END IF;

  -- An agreement already given is final on this rung. Under this migration that
  -- reasoning is STRONGER, not weaker, than when it shipped: agreeing now
  -- creates a real booking, so walking it back is cancelling a live booking —
  -- the couple's revert path, deliberately not the vendor's.
  IF v_state = 'agreed' THEN
    RETURN jsonb_build_object('status', 'already_agreed', 'event_id', v_event_id);
  END IF;

  IF v_state IN ('cancelled', 'expired') THEN
    RETURN jsonb_build_object(
      'status', 'not_pending', 'current', v_state, 'event_id', v_event_id);
  END IF;

  IF v_expires_at IS NOT NULL AND v_expires_at <= NOW() THEN
    UPDATE public.event_vendors
       SET lock_request_state = 'expired',
           updated_at         = NOW()
     WHERE vendor_id = p_event_vendor_id
       AND lock_request_state = 'pending';
    RETURN jsonb_build_object(
      'status', 'expired', 'expired_at', v_expires_at, 'event_id', v_event_id);
  END IF;

  UPDATE public.event_vendors
     SET lock_request_state       = 'declined',
         lock_declined_at         = NOW(),
         lock_decline_reason      = v_reason,
         lock_answered_by_user_id = auth.uid(),
         updated_at               = NOW()
   WHERE vendor_id = p_event_vendor_id
     AND lock_request_state = 'pending';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RETURN jsonb_build_object('status', 'already', 'event_id', v_event_id);
  END IF;

  RETURN jsonb_build_object(
    'status', 'ok', 'declined_at', NOW(), 'event_id', v_event_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.vendor_day_check(p_event_vendor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_state      TEXT;
  v_event_id   UUID;
  v_status     TEXT;
  v_mvid       UUID;
  v_slot       UUID;
  v_service    UUID;
  v_date       DATE;
  v_prec       TEXT;
  v_competing  INT := 0;
  v_slot_cap   INT;
  v_slot_used  INT;
  v_daily_cap  INT;
  v_slot_full  BOOLEAN := FALSE;
  v_daily_full BOOLEAN := FALSE;
  v_verdict    TEXT;
  v_services   JSONB;
  v_booked     JSONB;
  v_outside    JSONB;
  v_asking     JSONB;
  v_saved      JSONB;
BEGIN
  -- ── OWNERSHIP — vendor_agree_to_lock's gate, unchanged ────────────────────
  IF NOT EXISTS (
    SELECT 1
      FROM public.event_vendors ev
     WHERE ev.vendor_id = p_event_vendor_id
       AND public.may_change_client(ev.marketplace_vendor_id, ev.event_id)
  ) AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;

  SELECT lock_request_state, event_id, status::TEXT, marketplace_vendor_id,
         service_time_slot_id, service_id
    INTO v_state, v_event_id, v_status, v_mvid, v_slot, v_service
    FROM public.event_vendors
   WHERE vendor_id = p_event_vendor_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT e.event_date, e.event_date_precision
    INTO v_date, v_prec
    FROM public.events e
   WHERE e.event_id = v_event_id;

  -- No day to check: every capacity gate of the RPC is skipped for these too.
  IF v_mvid IS NULL OR v_date IS NULL OR v_prec IS DISTINCT FROM 'day' THEN
    RETURN jsonb_build_object('status', 'no_date', 'event_id', v_event_id, 'ask', v_state);
  END IF;

  -- ── 1 · OTHERS ASKING (the RPC's resolve_others_first count) ──────────────
  SELECT count(*) INTO v_competing
    FROM public.event_vendors ev
    JOIN public.events e2 ON e2.event_id = ev.event_id
   WHERE ev.marketplace_vendor_id = v_mvid
     AND ev.lock_request_state = 'pending'
     AND ev.archived_at IS NULL
     AND ev.vendor_id <> p_event_vendor_id
     AND e2.event_date = v_date
     AND e2.event_date_precision = 'day';

  -- ── 2 · THE ASK'S TIME SLOT (the RPC's slot occupancy predicate) ──────────
  IF v_slot IS NOT NULL THEN
    SELECT slot_capacity INTO v_slot_cap
      FROM public.vendor_service_time_slots
     WHERE slot_id = v_slot
       AND is_active;
    IF v_slot_cap IS NOT NULL THEN
      SELECT count(*) INTO v_slot_used
        FROM public.event_vendors ev
        JOIN public.events e3 ON e3.event_id = ev.event_id
       WHERE ev.service_time_slot_id = v_slot
         AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
         AND ev.archived_at IS NULL
         AND e3.event_date = v_date
         AND e3.event_date_precision = 'day'
         AND ev.vendor_id <> p_event_vendor_id;
      v_slot_full := v_slot_used >= v_slot_cap;
    END IF;
  END IF;

  -- ── 3 · THE CARD'S "BOOKINGS PER DAY" (the RPC's daily gate, same count) ──
  IF v_status NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete')
     AND v_service IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.vendor_service_time_slots t
        WHERE t.vendor_service_id = v_service
          AND t.is_active
     ) THEN
    -- 2026-11-06: the SAME limit the yes refuses on (`service_card_daily_limit`, §5).
    v_daily_cap := public.service_card_daily_limit(v_service);
    v_daily_full := v_daily_cap IS NOT NULL AND v_daily_cap > 0
      AND public.service_card_bookings_on(v_service, v_date, p_event_vendor_id) >= v_daily_cap;
  END IF;

  -- The RPC's order: others first, then the slot, then the card's day.
  v_verdict := CASE
                 WHEN COALESCE(v_competing, 0) > 0 THEN 'resolve_others_first'
                 WHEN v_slot_full THEN 'slot_full'
                 WHEN v_daily_full THEN 'daily_limit_reached'
                 ELSE 'open'
               END;

  -- ── THE CARDS THIS COUPLE HAS FROM THIS SHOP, EACH WITH ITS DAY ────────────
  SELECT COALESCE(jsonb_agg(c ORDER BY c->>'name'), '[]'::jsonb) INTO v_services
    FROM (
      SELECT jsonb_build_object(
               'service_id', vs.vendor_service_id,
               'name', COALESCE(NULLIF(trim(vs.title), ''), vs.category),
               'category', vs.category,
               'mode', CASE WHEN sl.n > 0 THEN 'slot' ELSE 'day' END,
               'daily_limit', CASE WHEN sl.n > 0 THEN NULL ELSE public.service_card_daily_limit(vs.vendor_service_id) END,
               'slots', sl.n,
               'per_slot', sl.per_slot,
               'slot_limit', sl.cap,
               'booked', CASE
                           WHEN sl.n > 0 THEN (
                             SELECT count(*)::int
                               FROM public.event_vendors b
                               JOIN public.events eb ON eb.event_id = b.event_id
                              WHERE b.service_time_slot_id IN (
                                      SELECT t.slot_id FROM public.vendor_service_time_slots t
                                       WHERE t.vendor_service_id = vs.vendor_service_id AND t.is_active)
                                AND b.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
                                AND b.archived_at IS NULL
                                AND eb.event_date = v_date
                                AND eb.event_date_precision = 'day'
                                AND b.event_id <> v_event_id)
                           ELSE public.service_card_bookings_on(vs.vendor_service_id, v_date, p_event_vendor_id)
                         END,
               'is_this_ask', vs.vendor_service_id = v_service
             ) AS c
        FROM public.vendor_services vs
        CROSS JOIN LATERAL (
          SELECT count(*)::int AS n,
                 COALESCE(sum(t.slot_capacity), 0)::int AS cap,
                 max(t.slot_capacity)::int AS per_slot
            FROM public.vendor_service_time_slots t
           WHERE t.vendor_service_id = vs.vendor_service_id
             AND t.is_active
        ) sl
       WHERE vs.vendor_profile_id = v_mvid
         AND vs.vendor_service_id IN (
               SELECT ev.service_id FROM public.event_vendors ev
                WHERE ev.event_id = v_event_id
                  AND ev.marketplace_vendor_id = v_mvid
                  AND ev.service_id IS NOT NULL
                  AND ev.archived_at IS NULL)
    ) s;

  -- ── WHO IS BOOKED THAT DAY ON SETNAYAN (one row per couple) ────────────────
  SELECT COALESCE(jsonb_agg(b ORDER BY b->>'name'), '[]'::jsonb) INTO v_booked
    FROM (
      SELECT DISTINCT ON (ev.event_id) jsonb_build_object(
               'event_id', ev.event_id,
               'name', COALESCE(NULLIF(trim(e.display_name), ''), 'A couple'),
               'event_type', COALESCE(etv.label_en, e.event_type),
               'service', COALESCE(NULLIF(trim(vs.title), ''), vs.category, ev.category::text),
               'service_id', ev.service_id,
               'source', 'setnayan'
             ) AS b
        FROM public.event_vendors ev
        JOIN public.events e ON e.event_id = ev.event_id
        LEFT JOIN public.event_type_vocab etv ON etv.event_type = e.event_type
        LEFT JOIN public.vendor_services vs ON vs.vendor_service_id = ev.service_id
       WHERE ev.marketplace_vendor_id = v_mvid
         AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
         AND ev.archived_at IS NULL
         AND ev.event_id <> v_event_id
         AND e.event_date = v_date
         AND e.event_date_precision = 'day'
       ORDER BY ev.event_id, (ev.package_role IS DISTINCT FROM 'covered') DESC
       LIMIT 40
    ) x;

  -- ── …AND OUTSIDE (the shop's own record of a client it sold elsewhere) ─────
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'name', COALESCE(NULLIF(trim(b.client_name), ''), 'Outside client'),
           'source', 'outside') ORDER BY b.blocked_at), '[]'::jsonb)
    INTO v_outside
    FROM (
      SELECT blk.client_name, blk.blocked_at
        FROM public.vendor_calendar_blocks blk
       WHERE blk.vendor_profile_id = v_mvid
         AND blk.block_source = 'external_client'
         AND (blk.blocked_at    AT TIME ZONE 'Asia/Manila')::date <= v_date
         AND (blk.blocked_until AT TIME ZONE 'Asia/Manila')::date >= v_date
       ORDER BY blk.blocked_at
       LIMIT 20
    ) b;

  -- ── OTHERS ASKING FOR THAT DAY (the rows resolve_others_first counts) ──────
  SELECT COALESCE(jsonb_agg(a ORDER BY a->>'asked_at'), '[]'::jsonb) INTO v_asking
    FROM (
      SELECT jsonb_build_object(
               'event_id', ev.event_id,
               'name', COALESCE(NULLIF(trim(e.display_name), ''), 'A couple'),
               'event_type', COALESCE(etv.label_en, e.event_type),
               'asked_at', ev.lock_requested_at,
               'thread_id', (
                 SELECT t.thread_id FROM public.chat_threads t
                  WHERE t.event_id = ev.event_id
                    AND t.vendor_profile_id = v_mvid
                  ORDER BY t.created_at DESC
                  LIMIT 1)
             ) AS a
        FROM public.event_vendors ev
        JOIN public.events e ON e.event_id = ev.event_id
        LEFT JOIN public.event_type_vocab etv ON etv.event_type = e.event_type
       WHERE ev.marketplace_vendor_id = v_mvid
         AND ev.lock_request_state = 'pending'
         AND ev.archived_at IS NULL
         AND ev.vendor_id <> p_event_vendor_id
         AND e.event_date = v_date
         AND e.event_date_precision = 'day'
       LIMIT 40
    ) y;

  -- ── SHORTLISTED YOU FOR THAT DAY, NOT ASKED ───────────────────────────────
  SELECT COALESCE(jsonb_agg(sv ORDER BY sv->>'name'), '[]'::jsonb) INTO v_saved
    FROM (
      SELECT DISTINCT ON (ev.event_id) jsonb_build_object(
               'event_id', ev.event_id,
               'name', COALESCE(NULLIF(trim(e.display_name), ''), 'A couple'),
               'event_type', COALESCE(etv.label_en, e.event_type),
               'saved_at', ev.created_at
             ) AS sv
        FROM public.event_vendors ev
        JOIN public.events e ON e.event_id = ev.event_id
        LEFT JOIN public.event_type_vocab etv ON etv.event_type = e.event_type
       WHERE ev.marketplace_vendor_id = v_mvid
         AND ev.status IN ('considering', 'shortlisted')
         AND ev.lock_request_state IS NULL
         AND ev.archived_at IS NULL
         AND ev.event_id <> v_event_id
         AND e.event_date = v_date
         AND e.event_date_precision = 'day'
         AND NOT EXISTS (
           SELECT 1 FROM public.event_vendors ask
            WHERE ask.event_id = ev.event_id
              AND ask.marketplace_vendor_id = v_mvid
              AND ask.lock_request_state = 'pending'
              AND ask.archived_at IS NULL)
       ORDER BY ev.event_id, ev.created_at
       LIMIT 40
    ) z;

  RETURN jsonb_build_object(
    'status', 'ok',
    'event_id', v_event_id,
    'ask', v_state,
    'date', v_date,
    'verdict', v_verdict,
    'competing', COALESCE(v_competing, 0),
    'slot_full', v_slot_full,
    'daily_full', v_daily_full,
    'services', v_services,
    'booked', v_booked || v_outside,
    'asking', v_asking,
    'shortlisted', v_saved
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.vendor_card_halls_on(p_event_vendor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_service UUID;
  v_vpid    UUID;
  v_date    DATE;
  v_prec    TEXT;
  v_taken   JSONB;
  v_free    JSONB;
BEGIN
  SELECT ev.service_id, ev.marketplace_vendor_id, e.event_date, e.event_date_precision
    INTO v_service, v_vpid, v_date, v_prec
    FROM public.event_vendors ev
    JOIN public.events e ON e.event_id = ev.event_id
   WHERE ev.vendor_id = p_event_vendor_id;
  -- Only who may answer this ask (the rule of vendor_agree_to_lock) may read its own halls' day.
  IF v_vpid IS NULL OR NOT (
       public.may_change_client(v_vpid, (SELECT ev.event_id FROM public.event_vendors ev WHERE ev.vendor_id = p_event_vendor_id))
       OR public.is_admin()
     ) THEN
    RETURN jsonb_build_object('status', 'not_authorized');
  END IF;
  IF v_service IS NULL OR v_date IS NULL OR v_prec IS DISTINCT FROM 'day'
     OR NOT EXISTS (SELECT 1 FROM public.vendor_service_halls h WHERE h.vendor_service_id = v_service) THEN
    RETURN jsonb_build_object('status', 'no_halls');
  END IF;

  WITH hall AS (
    SELECT p.pool_id, COALESCE(NULLIF(trim(p.calendar_name), ''), p.pool_label) AS name, p.daily_booking_capacity AS cap,
           EXISTS (SELECT 1 FROM public.vendor_service_halls h WHERE h.vendor_service_id = v_service AND h.pool_id = p.pool_id) AS mine
      FROM public.vendor_schedule_pools p
     WHERE p.vendor_profile_id = v_vpid AND p.is_hall AND p.is_active
  ), state AS (
    SELECT hall.*,
           (EXISTS (
              SELECT 1 FROM public.vendor_calendar_blocks b
               WHERE b.vendor_profile_id = v_vpid
                 AND b.block_source IN ('manual', 'synced_calendar')
                 AND (b.pool_id = hall.pool_id OR b.pool_id IS NULL)
                 AND b.day_part = 'all_day'
                 AND public.calendar_block_on_day(b.blocked_at, b.blocked_until, b.repeat_rule, b.repeat_until, v_date))
            OR (
              (SELECT count(*) FROM public.vendor_schedule_pool_bookings pb
                WHERE pb.pool_id = hall.pool_id AND pb.booked_date = v_date
                  AND pb.released_at IS NULL AND pb.event_vendor_id <> p_event_vendor_id)
            + (SELECT count(*) FROM public.vendor_calendar_blocks b
                WHERE b.pool_id = hall.pool_id AND b.block_source = 'external_client'
                  AND public.calendar_block_on_day(b.blocked_at, b.blocked_until, b.repeat_rule, b.repeat_until, v_date))
              ) >= hall.cap) AS taken
      FROM hall
  )
  SELECT COALESCE(jsonb_agg(name ORDER BY name) FILTER (WHERE mine AND taken), '[]'::jsonb),
         COALESCE(jsonb_agg(name ORDER BY name) FILTER (WHERE NOT taken), '[]'::jsonb)
    INTO v_taken, v_free
    FROM state;

  RETURN jsonb_build_object('status', CASE WHEN jsonb_array_length(v_taken) > 0 THEN 'hall_taken' ELSE 'ok' END,
                            'taken', v_taken, 'free', v_free, 'date', v_date);
END;
$function$;

CREATE OR REPLACE FUNCTION public.vendor_card_schedules_on(p_event_vendor_id uuid, p_pool_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_vpid    UUID;
  v_service UUID;
  v_status  TEXT;
  v_style   TEXT;
  v_date    DATE;
  v_prec    TEXT;
  v_full    JSONB;
BEGIN
  SELECT ev.marketplace_vendor_id, ev.service_id, ev.status, vs.availability_style, e.event_date, e.event_date_precision
    INTO v_vpid, v_service, v_status, v_style, v_date, v_prec
    FROM public.event_vendors ev
    JOIN public.events e ON e.event_id = ev.event_id
    LEFT JOIN public.vendor_services vs ON vs.vendor_service_id = ev.service_id
   WHERE ev.vendor_id = p_event_vendor_id;

  -- Only who may answer this ask (the rule of vendor_agree_to_lock) may read its own schedules' day.
  IF v_vpid IS NULL OR NOT (
       public.may_change_client(v_vpid, (SELECT ev.event_id FROM public.event_vendors ev WHERE ev.vendor_id = p_event_vendor_id))
       OR public.is_admin()
     ) THEN
    RETURN jsonb_build_object('status', 'not_authorized');
  END IF;

  -- Nothing to refuse:
  --   · no day-precise date: the deposit gate degrades open the same way (`no_date`);
  --   · already booked: a booked row is not a new booking (the same rule as the yes's own daily limit);
  --   · Always available ('none'): it takes no seat (owner ruling 4);
  --   · by the piece: judged by its card's own number at the yes, never by the schedule (header 3 of 20271352068061).
  IF v_date IS NULL OR v_prec IS DISTINCT FROM 'day'
     OR v_status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
     OR v_style IN ('none', 'piece')
     OR p_pool_ids IS NULL OR cardinality(p_pool_ids) = 0 THEN
    RETURN jsonb_build_object('status', 'ok', 'full', '[]'::jsonb);
  END IF;
  IF cardinality(p_pool_ids) > 20 THEN
    RAISE EXCEPTION 'too_many_pools' USING ERRCODE = '22023', HINT = 'at most 20 schedules per booking';
  END IF;

  -- The asked shop's own active TEAM schedules among those passed. Halls are answered by vendor_card_halls_on (it
  -- names the free halls to offer), so they are left out here. A pool of another shop is never read.
  SELECT COALESCE(jsonb_agg(COALESCE(NULLIF(trim(p.calendar_name), ''), p.pool_label) ORDER BY p.pool_label), '[]'::jsonb)
    INTO v_full
    FROM public.vendor_schedule_pools p
   WHERE p.pool_id = ANY (p_pool_ids)
     AND p.vendor_profile_id = v_vpid
     AND p.is_active
     AND NOT COALESCE(p.is_hall, FALSE)
     AND public.schedule_pool_taken_on(p.pool_id, v_date, p_event_vendor_id) + 1 > p.daily_booking_capacity;

  RETURN jsonb_build_object(
    'status', CASE WHEN jsonb_array_length(v_full) > 0 THEN 'schedule_full' ELSE 'ok' END,
    'full', v_full,
    'date', v_date);
END;
$function$;

CREATE OR REPLACE FUNCTION public.current_vendor_event_vendor_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- owner/admin: every booking of a shop the person owns or manages.
  SELECT ev.vendor_id
    FROM public.event_vendors ev
   WHERE ev.marketplace_vendor_id IN (SELECT public.current_vendor_profile_ids())
  UNION
  -- agent: the bookings of the clients given to them, on the shop that gave them.
  SELECT ev.vendor_id
    FROM public.vendor_team_members tm
   CROSS JOIN LATERAL unnest(public.clients_given_to_me(tm.vendor_profile_id)) AS g(event_id)
    JOIN public.event_vendors ev ON ev.event_id = g.event_id AND ev.marketplace_vendor_id = tm.vendor_profile_id
   WHERE tm.user_id = auth.uid()
     AND tm.role = 'agent'
     AND tm.deactivated_at IS NULL;
$function$;

-- A card and its price are the shop page's: the seat a card is given to reads it, the owner and a manager change it.
DROP POLICY IF EXISTS vendor_services_manage ON public.vendor_services;
CREATE POLICY vendor_services_manage ON public.vendor_services FOR ALL TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()))
  WITH CHECK (vendor_profile_id IN (SELECT public.current_vendor_profile_ids()));
DROP POLICY IF EXISTS vendor_services_given_read ON public.vendor_services;
CREATE POLICY vendor_services_given_read ON public.vendor_services FOR SELECT TO authenticated
  USING (vendor_service_id IN (SELECT public.agent_assigned_service_ids()));
