-- A quote is accepted or declined by the hosts.
--
-- Two questions, asked by the three functions that settle a price on the hosts' side:
--   may_answer_quotes(event)         the hosts, nobody else
--       respond_vendor_proposal      Accept / Decline a quote
--       answer_change_ask            Accept / Decline the shop's counter or payment plan (words are answered as before)
--   may_propose_price(event, shop)   the hosts, or a seat with Suppliers on Edit and the amounts shown
--       ask_for_a_change             send a counter or a payment plan (asking in words is unchanged)
-- Their bodies are the live ones, with that one check added. The shop's own side is untouched.
-- The app asks the same questions before it draws the buttons; until this is applied it draws them as before.
--
-- Safe to run twice.

CREATE OR REPLACE FUNCTION public.may_answer_quotes(p_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(p_event_id IN (SELECT public.current_couple_event_ids()), FALSE);
$$;

COMMENT ON FUNCTION public.may_answer_quotes(UUID) IS
  'May the caller accept or decline a quote, a counter or a payment plan on this event? The hosts only.';

CREATE OR REPLACE FUNCTION public.may_propose_price(p_event_id UUID, p_vendor_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    public.may_answer_quotes(p_event_id)
    OR (
      public.moderator_area_level(p_event_id, 'vendors') = 'edit'
      AND NOT public.chat_money_hidden(p_event_id, p_vendor_profile_id)
      -- A coordinator whose own shop wrote the quote does not bargain over it for the hosts.
      AND p_vendor_profile_id NOT IN (SELECT public.current_vendor_profile_ids())
      AND p_vendor_profile_id NOT IN (SELECT public.current_vendor_ids())
    ), FALSE);
$$;

COMMENT ON FUNCTION public.may_propose_price(UUID, UUID) IS
  'May the caller send this shop a counter or a payment plan for the hosts? The hosts; or a seat with Suppliers on Edit and the amounts shown, never for its own shop.';

REVOKE ALL ON FUNCTION public.may_answer_quotes(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.may_propose_price(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.may_answer_quotes(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.may_propose_price(UUID, UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.respond_vendor_proposal(p_proposal_id uuid, p_response text, p_coarse_category text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event_id          UUID;
  v_status            TEXT;
  v_vendor_profile_id UUID;
  v_total_centavos    BIGINT;
  v_confirmed_guests  INT;
  v_rows              INTEGER;
  v_existing_id       UUID;
  v_existing_status   public.vendor_status;
  v_vendor_name       TEXT;
  v_category          public.vendor_category;
BEGIN
  IF p_response NOT IN ('accepted', 'declined') THEN
    RAISE EXCEPTION 'bad_response' USING ERRCODE = '22023';
  END IF;

  SELECT event_id, status, vendor_profile_id, total_centavos,
         NULLIF(merge_snapshot->>'confirmed_guests', '')::int
    INTO v_event_id, v_status, v_vendor_profile_id, v_total_centavos, v_confirmed_guests
  FROM public.vendor_proposals WHERE proposal_id = p_proposal_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'proposal_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_event_id NOT IN (SELECT public.current_couple_event_ids())
     AND v_event_id NOT IN (SELECT public.current_moderator_event_ids()) THEN
    RAISE EXCEPTION 'not_your_event' USING ERRCODE = '42501';
  END IF;

  -- A seat on the event is not enough: the hosts answer.
  IF NOT public.may_answer_quotes(v_event_id) THEN
    RAISE EXCEPTION 'quote_is_the_hosts_to_answer' USING ERRCODE = '42501';
  END IF;

  IF v_status NOT IN ('sent', 'viewed') THEN
    RAISE EXCEPTION 'already_resolved' USING ERRCODE = '22023';
  END IF;

  UPDATE public.vendor_proposals
  SET status = p_response,
      resolved_at = NOW(),
      resolved_by_user_id = auth.uid(),
      updated_at = NOW()
  WHERE proposal_id = p_proposal_id
    AND status IN ('sent', 'viewed');
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RAISE EXCEPTION 'already_resolved' USING ERRCODE = '22023';
  END IF;

  IF p_response = 'accepted' THEN
    SELECT vendor_id, status
      INTO v_existing_id, v_existing_status
    FROM public.event_vendors
    WHERE event_id = v_event_id
      AND marketplace_vendor_id = v_vendor_profile_id
    LIMIT 1
    FOR UPDATE;

    IF FOUND THEN
      UPDATE public.event_vendors
      SET total_cost_php = v_total_centavos::numeric / 100.0,
          status = CASE WHEN v_existing_status = 'considering'
                        THEN 'shortlisted'::public.vendor_status
                        ELSE status END,
          -- #6: the accepted total re-baselines the pax surcharge to the
          -- proposal's pax so the stale surcharge doesn't apply to the new base.
          pax_surcharge_php = 0,
          pax_quote_base = COALESCE(NULLIF(v_confirmed_guests, 0), pax_quote_base),
          cost_basis_pax = NULL,
          updated_at = NOW()
      WHERE vendor_id = v_existing_id;
    ELSE
      SELECT NULLIF(TRIM(business_name), '')
        INTO v_vendor_name
      FROM public.vendor_profiles
      WHERE vendor_profile_id = v_vendor_profile_id;

      v_category := COALESCE(
        NULLIF(p_coarse_category, '')::public.vendor_category,
        'misc'::public.vendor_category
      );

      INSERT INTO public.event_vendors (
        event_id,
        marketplace_vendor_id,
        linked_vendor_profile_id,
        category,
        vendor_name,
        status,
        total_cost_php,
        pax_quote_base,
        source
      ) VALUES (
        v_event_id,
        v_vendor_profile_id,
        v_vendor_profile_id,
        v_category,
        COALESCE(v_vendor_name, 'Vendor'),
        'shortlisted'::public.vendor_status,
        v_total_centavos::numeric / 100.0,
        NULLIF(v_confirmed_guests, 0),
        'proposal_accept'
      );
    END IF;
  END IF;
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
  v_name := COALESCE(v_name, CASE WHEN v_supplier THEN 'The supplier' ELSE 'A host' END);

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
