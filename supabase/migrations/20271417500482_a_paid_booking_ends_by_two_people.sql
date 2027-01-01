-- ENDING A BOOKING THAT HAS A CONFIRMED PAYMENT.
-- One side asks with a reason, the other agrees; if they don't agree or stay silent for 3 days, an admin decides. Nothing
-- here moves money, and nothing says that money comes back. No automatic step ends a booking.
--
-- The shop's unpaid booking fee is held until an admin says that the booking is off (part F).

-- 1 · THE ASK ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE public.booking_end_asks (
  ask_id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id           UUID NOT NULL REFERENCES public.events(event_id) ON DELETE CASCADE,
  -- The line itself; for a package its main line. The ask goes with its event (h).
  event_vendor_id    UUID NOT NULL REFERENCES public.event_vendors(vendor_id) ON DELETE CASCADE,
  vendor_profile_id  UUID NOT NULL REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  asked_side         TEXT NOT NULL CHECK (asked_side IN ('couple', 'shop')),
  asked_by           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reason             TEXT NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 1000),
  asked_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- 3 days, as for a new date. After it only the desk changes, never the booking.
  answer_until       TIMESTAMPTZ NOT NULL DEFAULT now() + INTERVAL '3 days',
  -- open: waits for the other side, or for Setnayan once `with_setnayan_at` is set.
  state              TEXT NOT NULL DEFAULT 'open'
                     CHECK (state IN ('open', 'taken_back', 'agreed', 'ended_by_setnayan', 'stands', 'day_came', 'booking_gone')),
  refused_by         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  refused_reason     TEXT CHECK (refused_reason IS NULL OR char_length(btrim(refused_reason)) BETWEEN 3 AND 1000),
  refused_at         TIMESTAMPTZ,
  with_setnayan_at   TIMESTAMPTZ,
  closed_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  closed_at          TIMESTAMPTZ,
  -- Setnayan's reason; both sides read it.
  decision_reason    TEXT CHECK (decision_reason IS NULL OR char_length(btrim(decision_reason)) BETWEEN 3 AND 1000),
  -- Said only when true: "the day is free again".
  day_is_free        BOOLEAN,
  -- What stood when it ended (agreed price, confirmed payments, the day), so the ended booking can still be read. It holds
  -- amounts, so no session is granted this column: `booking_end_facts` gives it to whoever may read the money.
  ended_facts        JSONB,
  CHECK ((state = 'open') = (closed_at IS NULL)),
  CHECK (state NOT IN ('ended_by_setnayan', 'stands') OR decision_reason IS NOT NULL),
  CHECK ((refused_at IS NULL) = (refused_reason IS NULL))
);
-- One open ask per booking: the second of two at the same moment reads the first one's.
CREATE UNIQUE INDEX booking_end_asks_one_open ON public.booking_end_asks (event_vendor_id) WHERE state = 'open';
CREATE INDEX booking_end_asks_event_idx ON public.booking_end_asks (event_id);
CREATE INDEX booking_end_asks_shop_idx ON public.booking_end_asks (vendor_profile_id, state);

ALTER TABLE public.booking_end_asks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_end_asks FROM PUBLIC, anon, authenticated;
-- Written only through the functions below. Every column but `ended_facts` (amounts).
GRANT SELECT (ask_id, event_id, event_vendor_id, vendor_profile_id, asked_side, asked_by, reason, asked_at, answer_until, state,
  refused_by, refused_reason, refused_at, with_setnayan_at, closed_by, closed_at, decision_reason, day_is_free)
  ON public.booking_end_asks TO authenticated;
GRANT ALL ON public.booking_end_asks TO service_role;
-- The hosts and their coordinator; the owner, the Shop Managers and whoever has the client; an admin.
CREATE POLICY booking_end_asks_read ON public.booking_end_asks FOR SELECT TO authenticated USING (
  event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
  OR public.may_change_client(vendor_profile_id, event_id)
  OR (SELECT public.is_admin()));
-- A helper whose Suppliers part is closed reads none of it, as with the bookings themselves. A shop keeps its own.
CREATE POLICY pt_read_booking_end_asks ON public.booking_end_asks AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('vendors')) OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids()));

-- The amounts of an ended booking: a host or helper whose money is not hidden, the shop's owner, a Shop Manager, whoever has
-- the client, an admin. Everybody else gets NULL.
CREATE FUNCTION public.booking_end_facts(p_ask_id UUID)
RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT a.ended_facts FROM public.booking_end_asks a
   WHERE a.ask_id = p_ask_id
     AND ((a.event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
           AND a.event_id NOT IN (SELECT public.money_hidden_event_ids())
           AND a.event_id NOT IN (SELECT public.seat_closed_event_ids('vendors')))
          OR public.may_change_client(a.vendor_profile_id, a.event_id)
          OR (SELECT public.is_admin()));
$$;

-- "No, it stands" on the full-refund question (i), kept so it is asked once. Its own table: no column on event_vendors that
-- a host's own write could reach.
CREATE TABLE public.booking_refund_question_answers (
  event_vendor_id  UUID PRIMARY KEY REFERENCES public.event_vendors(vendor_id) ON DELETE CASCADE,
  vendor_profile_id UUID NOT NULL REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  answered_by      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  answered_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.booking_refund_question_answers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.booking_refund_question_answers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.booking_refund_question_answers TO authenticated;
GRANT ALL ON public.booking_refund_question_answers TO service_role;
CREATE POLICY booking_refund_question_answers_read ON public.booking_refund_question_answers FOR SELECT TO authenticated USING (
  vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR (SELECT public.is_admin()));

-- 2 · WHAT IS THE BOOKING, AND MAY IT BE ASKED ABOUT ──────────────────────────────────────────────────────────────────────
-- The main line and all lines of one booking. Internal.
CREATE FUNCTION public.booking_end_lines(p_event_vendor_id UUID)
RETURNS TABLE (main_line UUID, lines UUID[], event_id UUID, shop UUID, package_booking UUID)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT COALESCE((SELECT a.vendor_id FROM public.event_vendors a
                    WHERE a.event_vendor_package_id = ev.event_vendor_package_id AND a.package_role = 'anchor'), ev.vendor_id),
         CASE WHEN ev.event_vendor_package_id IS NULL THEN ARRAY[ev.vendor_id]
              ELSE (SELECT array_agg(l.vendor_id ORDER BY l.vendor_id) FROM public.event_vendors l
                     WHERE l.event_vendor_package_id = ev.event_vendor_package_id) END,
         ev.event_id, ev.marketplace_vendor_id, ev.event_vendor_package_id
    FROM public.event_vendors ev WHERE ev.vendor_id = p_event_vendor_id;
$$;

-- NULL = yes. Otherwise one word the app has a sentence for.
CREATE FUNCTION public.booking_end_refusal(p_main_line UUID, p_lines UUID[])
RETURNS TEXT
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_ev  public.event_vendors%ROWTYPE;
  v_day DATE;
BEGIN
  SELECT * INTO v_ev FROM public.event_vendors WHERE vendor_id = p_main_line;
  IF NOT FOUND OR v_ev.archived_at IS NOT NULL OR v_ev.status NOT IN ('contracted', 'deposit_paid') THEN RETURN 'not_booked'; END IF;
  IF v_ev.marketplace_vendor_id IS NULL THEN RETURN 'no_shop_here'; END IF;
  SELECT public.known_event_day(e.event_date, e.event_date_precision) INTO v_day FROM public.events e WHERE e.event_id = v_ev.event_id;
  -- From the event day on it is a report. No day chosen yet: it may be asked.
  IF v_day <= (now() AT TIME ZONE 'Asia/Manila')::date THEN RETURN 'day_came'; END IF;
  -- Without a confirmed payment the ways of today stay (undo; take the payment back first).
  IF NOT EXISTS (
       SELECT 1 FROM public.event_vendors ev
        WHERE ev.vendor_id = ANY (p_lines)
          AND ((ev.deposit_acknowledged_at IS NOT NULL AND ev.deposit_declined_at IS NULL)
               OR EXISTS (SELECT 1 FROM public.event_vendor_payments p
                           WHERE p.vendor_id = ev.vendor_id AND p.vendor_confirmed_at IS NOT NULL AND p.payment_refused_at IS NULL)))
  THEN RETURN 'no_confirmed_payment'; END IF;
  RETURN NULL;
END;
$$;

-- 3 · ASK ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
CREATE FUNCTION public.booking_end_ask(p_event_vendor_id UUID, p_reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  b      RECORD;
  v_side TEXT;
  v_no   TEXT;
  v_open public.booking_end_asks%ROWTYPE;
  v_ask  public.booking_end_asks%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501'; END IF;
  SELECT * INTO b FROM public.booking_end_lines(p_event_vendor_id);
  -- A coordinator reads it and has no button. The owner, a Shop Manager and whoever has the client may ask.
  v_side := CASE WHEN b.event_id IN (SELECT public.current_couple_event_ids()) THEN 'couple'
                 WHEN public.may_change_client(b.shop, b.event_id) THEN 'shop' END;
  -- The same answer for a booking that isn't there and one that isn't theirs.
  IF v_side IS NULL THEN RAISE EXCEPTION 'not your booking' USING ERRCODE = '42501'; END IF;
  IF p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 3 AND 1000 THEN RETURN jsonb_build_object('result', 'reason_needed'); END IF;

  -- One at a time: the lock is on the whole booking, so two asks at the same moment stand in a row, also when one came in on
  -- a covered line of a package. The ask itself is always kept on the main line.
  PERFORM 1 FROM public.event_vendors WHERE vendor_id = ANY (b.lines) ORDER BY vendor_id FOR UPDATE;
  SELECT * INTO v_open FROM public.booking_end_asks WHERE event_vendor_id = b.main_line AND state = 'open';
  IF FOUND THEN RETURN jsonb_build_object('result', 'already_asked', 'ask_id', v_open.ask_id, 'asked_side', v_open.asked_side); END IF;
  v_no := public.booking_end_refusal(b.main_line, b.lines);
  IF v_no IS NOT NULL THEN RETURN jsonb_build_object('result', v_no); END IF;
  -- Setnayan said it stands: the same words are not asked again.
  IF EXISTS (SELECT 1 FROM public.booking_end_asks a
              WHERE a.event_vendor_id = b.main_line AND a.state = 'stands' AND a.asked_side = v_side
                AND lower(regexp_replace(btrim(a.reason), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(p_reason), '\s+', ' ', 'g')))
  THEN RETURN jsonb_build_object('result', 'new_reason_needed'); END IF;

  INSERT INTO public.booking_end_asks (event_id, event_vendor_id, vendor_profile_id, asked_side, asked_by, reason)
  VALUES (b.event_id, b.main_line, b.shop, v_side, auth.uid(), btrim(p_reason)) RETURNING * INTO v_ask;
  RETURN jsonb_build_object('result', 'asked', 'ask_id', v_ask.ask_id, 'asked_side', v_side, 'answer_until', v_ask.answer_until);
END;
$$;

-- 4 · TAKE IT BACK (until it is closed, also while Setnayan looks) ──────────────────────────────────────────────────────────
-- The asking side: any host; for the shop the person who asked, the owner or a Shop Manager.
CREATE FUNCTION public.booking_end_take_back(p_ask_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE a public.booking_end_asks%ROWTYPE;
BEGIN
  SELECT * INTO a FROM public.booking_end_asks WHERE ask_id = p_ask_id FOR UPDATE;
  IF NOT FOUND OR NOT COALESCE(CASE a.asked_side
       WHEN 'couple' THEN a.event_id IN (SELECT public.current_couple_event_ids())
       ELSE a.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
            OR (a.asked_by = auth.uid() AND public.may_change_client(a.vendor_profile_id, a.event_id)) END, false)
  THEN RAISE EXCEPTION 'not your ask' USING ERRCODE = '42501'; END IF;
  IF a.state <> 'open' THEN RETURN jsonb_build_object('result', 'already_closed', 'state', a.state); END IF;
  UPDATE public.booking_end_asks SET state = 'taken_back', closed_at = now(), closed_by = auth.uid() WHERE ask_id = p_ask_id;
  RETURN jsonb_build_object('result', 'taken_back');
END;
$$;

-- 4b · NOTHING MAY WAIT FOR AN ANSWER ON AN ENDED BOOKING (internal, called by 5) ─────────────────────────────────────────
-- An open change (also a guest count)   → withdrawn: it would change a price nobody owes any more.
-- An open ask for payment               → withdrawn.
-- A question "can you move to this day?" → 'ended' (new word): the shop is no longer asked, and the couple's date change
--                                          goes on with the others; if this was the last one waited for, it is ready.
-- A contract sent for signature         → cancelled, "The booking ended." A signed one stays as it is.
-- A co-host's "let's book them"         → dismissed.
-- The quote, and an open ask to change it, belong to the shop on this event, not to one line. They close only when the shop
-- has no other booking there: accepted, sent and viewed → superseded (as with a cancelled booking today, so the old price
-- can never book again); the open ask → 'closed' (new word). A draft waits for nobody and stays.
ALTER TABLE public.event_date_change_answers DROP CONSTRAINT event_date_change_answers_answer_check;
ALTER TABLE public.event_date_change_answers ADD CONSTRAINT event_date_change_answers_answer_check
  CHECK (answer IN ('asked', 'moved', 'unlocked', 'dropped', 'ended'));
ALTER TABLE public.booking_change_asks DROP CONSTRAINT booking_change_asks_status_check;
ALTER TABLE public.booking_change_asks ADD CONSTRAINT booking_change_asks_status_check
  CHECK (status IN ('open', 'revised', 'declined', 'accepted', 'countered', 'closed'));

CREATE FUNCTION public.booking_end_close_questions(p_event_id UUID, p_shop UUID, p_lines UUID[])
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE public.vendor_change_orders SET status = 'withdrawn', updated_at = now()
   WHERE event_vendor_id = ANY (p_lines) AND status = 'proposed';
  UPDATE public.vendor_payment_asks SET status = 'withdrawn', withdrawn_at = now(), updated_at = now()
   WHERE event_vendor_id = ANY (p_lines) AND status = 'open';
  UPDATE public.event_date_change_answers SET answer = 'ended', answered_at = now()
   WHERE event_vendor_id = ANY (p_lines) AND answer = 'asked';
  UPDATE public.vendor_contracts
     SET status = 'cancelled', cancelled_at = now(), cancelled_reason = 'The booking ended.', updated_at = now()
   WHERE event_vendor_id = ANY (p_lines) AND status = 'sent_for_signature';
  UPDATE public.vendor_lock_proposals SET status = 'dismissed', resolved_at = now()
   WHERE event_vendor_id = ANY (p_lines) AND status = 'pending';
  IF EXISTS (SELECT 1 FROM public.event_vendors o
              WHERE o.event_id = p_event_id AND o.marketplace_vendor_id = p_shop AND o.vendor_id <> ALL (p_lines)
                AND o.archived_at IS NULL AND o.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')) THEN
    RETURN;
  END IF;
  UPDATE public.vendor_proposals SET status = 'superseded', updated_at = now()
   WHERE event_id = p_event_id AND vendor_profile_id = p_shop AND status IN ('accepted', 'sent', 'viewed');
  UPDATE public.booking_change_asks SET status = 'closed', answered_at = now()
   WHERE event_id = p_event_id AND vendor_profile_id = p_shop AND status = 'open';
  -- The price the accept wrote goes with its quote; `ended_facts` keeps it.
  UPDATE public.event_vendors SET total_cost_php = NULL WHERE vendor_id = ANY (p_lines);
END;
$$;

-- 5 · THE BOOKING ENDS (internal: only 6 and 7 call it, each for its own ask) ───────────────────────────────────────────────
-- `guard_event_vendor_stays_booked` stays as it is: it holds for everybody's own writes, and this function is the one place
-- that passes it, for the lines of this ask. No switch is set.
CREATE FUNCTION public.booking_end_release(p_ask_id UUID)
RETURNS BOOLEAN   -- is the day free again?
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  a       public.booking_end_asks%ROWTYPE;
  b       RECORD;
  v_ev    public.event_vendors%ROWTYPE;
  v_day   DATE;
  v_pools UUID[];
  v_paid  NUMERIC;
BEGIN
  SELECT * INTO a FROM public.booking_end_asks WHERE ask_id = p_ask_id;
  SELECT * INTO b FROM public.booking_end_lines(a.event_vendor_id);
  PERFORM 1 FROM public.event_vendors WHERE vendor_id = ANY (b.lines) ORDER BY vendor_id FOR UPDATE;
  SELECT * INTO v_ev FROM public.event_vendors WHERE vendor_id = b.main_line;
  SELECT public.known_event_day(e.event_date, e.event_date_precision) INTO v_day FROM public.events e WHERE e.event_id = a.event_id;
  SELECT COALESCE(sum(p.amount_php), 0) INTO v_paid FROM public.event_vendor_payments p
   WHERE p.vendor_id = ANY (b.lines) AND p.vendor_confirmed_at IS NOT NULL AND p.payment_refused_at IS NULL;
  UPDATE public.booking_end_asks
     SET ended_facts = jsonb_build_object('agreed_php', v_ev.total_cost_php, 'paid_php', v_paid, 'day', v_day, 'lines', to_jsonb(b.lines))
   WHERE ask_id = p_ask_id;

  -- THE UNPAID BOOKING FEE IS HELD (owner, 30 Dec 2026), not closed: marked with this ask before the status changes, so the
  -- trigger on the booking leaves it alone (part F). A paid fee waits for the admin as decided on 24 December.
  UPDATE public.booking_fee_charges
     SET booking_ended_at = now(), off_check_ask_id = p_ask_id, off_check_at = now(),
         off_check_answer = NULL, off_check_answered_at = NULL, updated_at = now()
   WHERE event_vendor_id = ANY (b.lines) AND status = 'pending';

  SELECT array_agg(DISTINCT pb.pool_id) INTO v_pools FROM public.vendor_schedule_pool_bookings pb
   WHERE pb.event_vendor_id = ANY (b.lines) AND pb.released_at IS NULL;
  -- As the release after a date change. Never a DELETE: payments, quote, chat and terms stay readable.
  UPDATE public.event_vendors
     SET status = 'considering', selection_match_rank = NULL, linked_vendor_profile_id = NULL,
         lock_request_state = CASE WHEN lock_request_state IS NULL THEN NULL ELSE 'cancelled' END,
         lock_request_cancelled_at = CASE WHEN lock_request_state IS NULL THEN lock_request_cancelled_at ELSE now() END,
         updated_at = now()
   WHERE vendor_id = ANY (b.lines);
  IF b.package_booking IS NOT NULL THEN
    -- The package ends as a whole, word for word as `release_package` does it today: the main line goes on as a supplier
    -- on their own, without a package and without an agreed total, and the booking keeps its own record.
    UPDATE public.event_vendor_packages
       SET main_line_before = COALESCE(main_line_before, '{}'::jsonb) || jsonb_build_object('changes_of_this_booking', c.lines)
      FROM (SELECT jsonb_agg(to_jsonb(li) ORDER BY li.created_at) AS lines
              FROM public.event_vendor_line_items li JOIN public.event_vendors ev ON ev.vendor_id = li.vendor_id
             WHERE li.vendor_id = ANY (b.lines) AND ev.package_role = 'anchor' AND li.is_change_delta) c
     WHERE booking_id = b.package_booking AND c.lines IS NOT NULL;
    DELETE FROM public.event_vendor_line_items li USING public.event_vendors ev
     WHERE ev.vendor_id = li.vendor_id AND li.vendor_id = ANY (b.lines) AND ev.package_role = 'anchor' AND li.is_change_delta;
    PERFORM set_config('setnayan.package_credit_rpc', 'on', true);
    UPDATE public.event_vendors
       SET package_role = NULL, event_vendor_package_id = NULL, package_item_id = NULL, total_cost_php = NULL
     WHERE vendor_id = ANY (b.lines) AND package_role = 'anchor';
    PERFORM set_config('setnayan.package_credit_rpc', 'off', true);
    UPDATE public.event_vendor_packages SET status = 'released', released_at = now()
     WHERE booking_id = b.package_booking AND status = 'locked';
  END IF;
  PERFORM public.booking_end_close_questions(a.event_id, b.shop, b.lines);
  -- A gift that was given with the first confirmed payment stays the couple's; no line here touches it or the shop's stock.
  -- One that was offered and never confirmed goes with it: the daily step (8), because only the platform's own key writes a gift.
  -- Only this booking's own places.
  UPDATE public.vendor_schedule_pool_bookings
     SET released_at = now(),
         release_reason = CASE WHEN a.with_setnayan_at IS NOT NULL AND a.state = 'open' AND public.is_admin() THEN 'admin'
                               WHEN a.asked_side = 'couple' THEN 'host_cancelled' ELSE 'vendor_cancelled' END
   WHERE event_vendor_id = ANY (b.lines) AND released_at IS NULL;
  IF v_day IS NULL THEN RETURN false; END IF;
  PERFORM public.vendor_unblock_booked_date(b.shop, v_day, b.main_line);
  -- Free only when nothing else holds it: no closed day, no other seat on the same calendars, no other booking.
  RETURN NOT EXISTS (
           SELECT 1 FROM public.vendor_calendar_blocks k
            WHERE k.vendor_profile_id = b.shop AND (k.pool_id IS NULL OR k.pool_id = ANY (COALESCE(v_pools, '{}')))
              AND v_day BETWEEN (k.blocked_at AT TIME ZONE 'Asia/Manila')::date AND (k.blocked_until AT TIME ZONE 'Asia/Manila')::date)
         AND NOT EXISTS (
           SELECT 1 FROM public.vendor_schedule_pool_bookings pb
            WHERE pb.pool_id = ANY (COALESCE(v_pools, '{}')) AND pb.booked_date = v_day AND pb.released_at IS NULL)
         AND NOT EXISTS (
           SELECT 1 FROM public.event_vendors o JOIN public.events e ON e.event_id = o.event_id
            WHERE o.marketplace_vendor_id = b.shop AND o.archived_at IS NULL AND o.vendor_id <> ALL (b.lines)
              AND o.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
              AND public.known_event_day(e.event_date, e.event_date_precision) = v_day);
END;
$$;

-- 6 · THE OTHER SIDE ANSWERS ────────────────────────────────────────────────────────────────────────────────────────────────
-- For the couple a host; for the shop the owner or a Shop Manager. Whoever has the client reads it: "<name> answers this."
-- "Don't agree" moves it to Setnayan's desk; a yes still ends it while Setnayan looks.
CREATE FUNCTION public.booking_end_answer(p_ask_id UUID, p_agree BOOLEAN, p_reason TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  a      public.booking_end_asks%ROWTYPE;
  b      RECORD;
  v_no   TEXT;
  v_free BOOLEAN;
BEGIN
  SELECT * INTO a FROM public.booking_end_asks WHERE ask_id = p_ask_id;
  IF NOT FOUND OR NOT COALESCE(CASE a.asked_side
       WHEN 'shop' THEN a.event_id IN (SELECT public.current_couple_event_ids())
       ELSE a.vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) END, false)
  THEN RAISE EXCEPTION 'not yours to answer' USING ERRCODE = '42501'; END IF;
  -- Two people end a booking. A host who also works for the shop can't answer their own ask.
  IF a.asked_by = auth.uid() THEN RETURN jsonb_build_object('result', 'you_asked'); END IF;
  -- The booking first, then the ask: the same order as an ask, so two presses never wait for each other.
  SELECT * INTO b FROM public.booking_end_lines(a.event_vendor_id);
  PERFORM 1 FROM public.event_vendors WHERE vendor_id = ANY (b.lines) ORDER BY vendor_id FOR UPDATE;
  SELECT * INTO a FROM public.booking_end_asks WHERE ask_id = p_ask_id FOR UPDATE;
  IF a.state <> 'open' THEN RETURN jsonb_build_object('result', 'already_closed', 'state', a.state); END IF;
  SELECT * INTO b FROM public.booking_end_lines(a.event_vendor_id);
  v_no := public.booking_end_refusal(b.main_line, b.lines);
  -- A payment taken back meanwhile does not undo the ask: only the day and a booking already gone do.
  IF v_no IN ('day_came', 'not_booked') THEN
    UPDATE public.booking_end_asks SET state = CASE v_no WHEN 'day_came' THEN 'day_came' ELSE 'booking_gone' END, closed_at = now()
     WHERE ask_id = p_ask_id;
    RETURN jsonb_build_object('result', v_no);
  END IF;

  IF NOT COALESCE(p_agree, false) THEN
    IF p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 3 AND 1000 THEN RETURN jsonb_build_object('result', 'reason_needed'); END IF;
    IF a.refused_at IS NOT NULL THEN RETURN jsonb_build_object('result', 'already_answered'); END IF;
    UPDATE public.booking_end_asks
       SET refused_at = now(), refused_by = auth.uid(), refused_reason = btrim(p_reason),
           with_setnayan_at = COALESCE(with_setnayan_at, now())
     WHERE ask_id = p_ask_id;
    RETURN jsonb_build_object('result', 'with_setnayan');
  END IF;

  v_free := public.booking_end_release(p_ask_id);
  UPDATE public.booking_end_asks
     SET state = 'agreed', closed_at = now(), closed_by = auth.uid(), day_is_free = v_free WHERE ask_id = p_ask_id;
  RETURN jsonb_build_object('result', 'ended', 'day_is_free', v_free);
END;
$$;

-- 7 · SETNAYAN DECIDES whether the booking is over, never about the money. The reason is required and both sides read it. ────
CREATE FUNCTION public.booking_end_decide(p_ask_id UUID, p_ended BOOLEAN, p_reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  a      public.booking_end_asks%ROWTYPE;
  b      RECORD;
  v_no   TEXT;
  v_free BOOLEAN;
BEGIN
  IF NOT COALESCE((SELECT public.is_admin()), false) THEN RAISE EXCEPTION 'admin only' USING ERRCODE = '42501'; END IF;
  IF p_ended IS NULL OR p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 3 AND 1000 THEN RETURN jsonb_build_object('result', 'reason_needed'); END IF;
  SELECT * INTO a FROM public.booking_end_asks WHERE ask_id = p_ask_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'not_found'); END IF;
  SELECT * INTO b FROM public.booking_end_lines(a.event_vendor_id);
  PERFORM 1 FROM public.event_vendors WHERE vendor_id = ANY (b.lines) ORDER BY vendor_id FOR UPDATE;
  SELECT * INTO a FROM public.booking_end_asks WHERE ask_id = p_ask_id FOR UPDATE;
  IF a.state <> 'open' THEN RETURN jsonb_build_object('result', 'already_closed', 'state', a.state); END IF;
  -- An admin who is a side of this booking doesn't decide it.
  IF auth.uid() IN (a.asked_by, a.refused_by) OR a.event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
     OR public.may_change_client(a.vendor_profile_id, a.event_id) THEN
    RETURN jsonb_build_object('result', 'your_own_booking');
  END IF;
  -- Not before the two sides had their 3 days, or one of them said no.
  IF a.with_setnayan_at IS NULL THEN RETURN jsonb_build_object('result', 'still_with_them'); END IF;
  SELECT * INTO b FROM public.booking_end_lines(a.event_vendor_id);
  v_no := public.booking_end_refusal(b.main_line, b.lines);
  IF v_no IN ('day_came', 'not_booked') THEN
    UPDATE public.booking_end_asks SET state = CASE v_no WHEN 'day_came' THEN 'day_came' ELSE 'booking_gone' END, closed_at = now()
     WHERE ask_id = p_ask_id;
    RETURN jsonb_build_object('result', v_no);
  END IF;
  IF p_ended THEN v_free := public.booking_end_release(p_ask_id); END IF;
  UPDATE public.booking_end_asks
     SET state = CASE WHEN p_ended THEN 'ended_by_setnayan' ELSE 'stands' END, closed_at = now(), closed_by = auth.uid(),
         decision_reason = btrim(p_reason), day_is_free = v_free
   WHERE ask_id = p_ask_id;
  RETURN jsonb_build_object('result', CASE WHEN p_ended THEN 'ended' ELSE 'stands' END, 'day_is_free', v_free);
END;
$$;

-- 8 · THE 3-DAY STEP, for the daily job. It moves an ask to Setnayan's desk, and closes one whose event day has come. It
--     changes no booking. The rows it returns are the ones the job tells people about; a second run returns none of them.
CREATE FUNCTION public.booking_end_asks_step()
RETURNS TABLE (ask_id UUID, moved TEXT)
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH came AS (
    UPDATE public.booking_end_asks a SET state = 'day_came', closed_at = now()
      FROM public.events e
     WHERE a.state = 'open' AND e.event_id = a.event_id
       AND public.known_event_day(e.event_date, e.event_date_precision) <= (now() AT TIME ZONE 'Asia/Manila')::date
    RETURNING a.ask_id
  ), gone AS (
    -- The booking ended another way (a new date, an undo): nobody waits for an answer any more.
    UPDATE public.booking_end_asks a SET state = 'booking_gone', closed_at = now()
      FROM public.event_vendors ev
     WHERE a.state = 'open' AND ev.vendor_id = a.event_vendor_id
       AND (ev.archived_at IS NOT NULL OR ev.status NOT IN ('contracted', 'deposit_paid'))
       AND NOT EXISTS (SELECT 1 FROM came c WHERE c.ask_id = a.ask_id)
       AND NOT EXISTS (SELECT 1 FROM public.events e WHERE e.event_id = a.event_id
                        AND public.known_event_day(e.event_date, e.event_date_precision) <= (now() AT TIME ZONE 'Asia/Manila')::date)
    RETURNING a.ask_id
  ), late AS (
    UPDATE public.booking_end_asks a SET with_setnayan_at = now()
     WHERE a.state = 'open' AND a.with_setnayan_at IS NULL AND a.answer_until <= now()
       AND EXISTS (SELECT 1 FROM public.event_vendors ev WHERE ev.vendor_id = a.event_vendor_id
                    AND ev.archived_at IS NULL AND ev.status IN ('contracted', 'deposit_paid'))
       AND NOT EXISTS (SELECT 1 FROM public.events e WHERE e.event_id = a.event_id
                        AND public.known_event_day(e.event_date, e.event_date_precision) <= (now() AT TIME ZONE 'Asia/Manila')::date)
    RETURNING a.ask_id
  ), gifts AS (
    -- A gift offered for a booking that ended here and never confirmed: cleared as `release_package` does it. Not on a line
    -- that is booked or asked again. A confirmed one is the couple's and stays.
    UPDATE public.event_vendors ev
       SET setnayan_gift_locked_at = NULL, setnayan_gift_offered_at_lock = NULL, setnayan_gift_credits_at_lock = NULL,
           setnayan_gift_centavos_at_lock = NULL, setnayan_gift_fee_basis_centavos = NULL
      FROM public.booking_end_asks a
     WHERE a.state IN ('agreed', 'ended_by_setnayan') AND a.ended_facts->'lines' ? ev.vendor_id::text
       AND ev.setnayan_gift_confirmed_at IS NULL AND ev.setnayan_gift_locked_at IS NOT NULL
       AND ev.status NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete')
       AND COALESCE(ev.lock_request_state, 'none') NOT IN ('pending', 'agreed')
    RETURNING ev.vendor_id
  )
  SELECT came.ask_id, 'day_came' FROM came UNION ALL SELECT gone.ask_id, 'booking_gone' FROM gone UNION ALL SELECT late.ask_id, 'with_setnayan' FROM late;
$$;

-- 9 · "No, it stands" after a full refund (i): owner and Shop Manager, once per booking. ───────────────────────────────────
CREATE FUNCTION public.booking_end_refund_stands(p_event_vendor_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE b RECORD;
BEGIN
  SELECT * INTO b FROM public.booking_end_lines(p_event_vendor_id);
  IF b.shop IS NULL OR b.shop NOT IN (SELECT public.current_vendor_profile_ids()) THEN RAISE EXCEPTION 'not your booking' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.booking_refund_question_answers (event_vendor_id, vendor_profile_id, answered_by)
  VALUES (b.main_line, b.shop, auth.uid()) ON CONFLICT (event_vendor_id) DO NOTHING;
  RETURN FOUND;
END;
$$;

-- 10 · WHO MAY CALL WHAT ─────────────────────────────────────────────────────────────────────────────────────────────────────
REVOKE ALL ON FUNCTION public.booking_end_lines(UUID), public.booking_end_refusal(UUID, UUID[]), public.booking_end_release(UUID),
  public.booking_end_close_questions(UUID, UUID, UUID[]),
  public.booking_end_asks_step() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.booking_end_facts(UUID), public.booking_end_ask(UUID, TEXT), public.booking_end_take_back(UUID), public.booking_end_answer(UUID, BOOLEAN, TEXT),
  public.booking_end_decide(UUID, BOOLEAN, TEXT), public.booking_end_refund_stands(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.booking_end_asks_step() TO service_role;
GRANT EXECUTE ON FUNCTION public.booking_end_facts(UUID), public.booking_end_ask(UUID, TEXT), public.booking_end_take_back(UUID), public.booking_end_answer(UUID, BOOLEAN, TEXT),
  public.booking_end_decide(UUID, BOOLEAN, TEXT), public.booking_end_refund_stands(UUID) TO authenticated;

-- 11 · "MARK PAYMENT CLEARED" COUNTS WHAT WAS GIVEN BACK ───────────────────────────────────────────────────────────────────
-- The function's last definition written out; one gate is added after the one on the instalments, "(c, 2)". A plan whose
-- steps are all paid is not cleared while refunds leave less than those steps on the booking. Without a refund: as today.
CREATE OR REPLACE FUNCTION public.clear_vendor_payment_plan(p_event_vendor_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event_id        UUID;
  v_marketplace_id  UUID;
  v_owns            BOOLEAN;
  v_already         TIMESTAMPTZ;
  v_unconfirmed     INTEGER;
BEGIN
  -- (a) Resolve the booking → its event + marketplace vendor.
  SELECT event_id, marketplace_vendor_id
    INTO v_event_id, v_marketplace_id
  FROM public.event_vendors
  WHERE vendor_id = p_event_vendor_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'booking_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_marketplace_id IS NULL THEN
    -- No marketplace vendor on this booking (off-platform / manual vendor):
    -- there is no vendor account that could clear it.
    RAISE EXCEPTION 'not_a_marketplace_booking' USING ERRCODE = '42501';
  END IF;

  -- (b) The shop's owner or a manager of it.
  v_owns := v_marketplace_id IN (SELECT public.current_vendor_profile_ids());
  IF NOT v_owns THEN
    RAISE EXCEPTION 'not_your_booking' USING ERRCODE = '42501';
  END IF;

  -- (a, cont.) Lock the plan row so a concurrent clear / unconfirmed check is a
  -- single-winner. The host-RLS read elsewhere is unaffected (definer write).
  SELECT cleared_at
    INTO v_already
  FROM public.event_vendor_payment_plan
  WHERE event_id = v_event_id
    AND event_vendor_id = p_event_vendor_id
  FOR UPDATE;
  IF NOT FOUND THEN
    -- No frozen plan at all (pre-PR-B booking / never locked). Nothing to clear.
    RAISE EXCEPTION 'no_payment_plan' USING ERRCODE = 'P0002';
  END IF;

  -- (d, early) Idempotent: a second clear (or a concurrent one waiting on the
  -- lock) no-ops once the first has stamped cleared_at.
  IF v_already IS NOT NULL THEN
    RETURN;
  END IF;

  -- (c) GATE: every instalment must be PAID by confirmed payments (public.plan_settlement), whether or not a payment
  -- names it. An empty plan yields no rows, so a no-schedule / direct-pay booking may be cleared at the shop's word.
  SELECT COUNT(*)
    INTO v_unconfirmed
  FROM public.plan_settlement(p_event_vendor_id) s
  WHERE s.state <> 'paid';
  IF v_unconfirmed > 0 THEN
    RAISE EXCEPTION
      'Cannot mark cleared — % installment(s) still need a confirmed payment.',
      v_unconfirmed
      USING ERRCODE = 'P0001';
  END IF;

  -- (c, 2) What the shop gave back is not paid any more.
  IF EXISTS (SELECT 1 FROM public.event_vendor_refunds r
              WHERE r.event_vendor_id = ANY (SELECT unnest(b.lines) FROM public.booking_end_lines(p_event_vendor_id) b) AND r.removed_at IS NULL)
     AND (SELECT COALESCE(sum(p.amount_php), 0) FROM public.event_vendor_payments p
           WHERE p.vendor_id = ANY (SELECT unnest(b.lines) FROM public.booking_end_lines(p_event_vendor_id) b)
             AND p.vendor_confirmed_at IS NOT NULL AND p.payment_refused_at IS NULL)
         - (SELECT COALESCE(sum(r.amount_php), 0) FROM public.event_vendor_refunds r
             WHERE r.event_vendor_id = ANY (SELECT unnest(b.lines) FROM public.booking_end_lines(p_event_vendor_id) b) AND r.removed_at IS NULL)
         < (SELECT COALESCE(sum(s.received_php), 0) FROM public.plan_settlement(p_event_vendor_id) s)
  THEN
    RAISE EXCEPTION 'Cannot mark cleared — a refund leaves part of the plan unpaid.' USING ERRCODE = 'P0001';
  END IF;

  -- (d) Stamp the plan cleared. Precondition (cleared_at IS NULL) keeps this a
  -- single-winner even without the lock.
  UPDATE public.event_vendor_payment_plan
  SET cleared_at = NOW(),
      cleared_by = auth.uid(),
      updated_at = NOW()
  WHERE event_id = v_event_id
    AND event_vendor_id = p_event_vendor_id
    AND cleared_at IS NULL;
END;
$function$;

-- 12 · DELETION AND EXPORT (app side, same PR) ─────────────────────────────────────────────────────────────────────────────
-- lib/erasure/coverage.ts: booking_end_asks.asked_by / refused_by / closed_by and booking_refund_question_answers.answered_by
--   go to NULL with the account (the FK); reason / refused_reason are words written by a person: they are replaced by
--   "Removed" where that person wrote them; decision_reason is Setnayan's and stays. The row goes with its event.
-- The person's export: the asks they wrote or answered, with their own words. No amounts of the other side.
-- tests/db/user-fk-behaviour.generated.txt: four SET NULL lines. The security list: two tables, eight functions.

-- ══ F · THE UNPAID BOOKING FEE IS HELD (owner, 30 Dec 2026: "Hold the unpaid fee") ═══════════════════════════════════════════
-- Only for a booking with a confirmed payment that ends by an agreed ask, or by Setnayan's answer to one. The unpaid bill is
-- not closed: it waits for an admin.  "Booking is off" → it closes.  "It isn't off" → due again, 7 days from that answer.
-- The amount never changes. Every other cancellation, a new date's release and a deleted event: as today.
--
-- HOW: a bill of an ended booking already has `booking_ended_at`. With it a pending bill is not overdue, stops no yes, takes
-- no credit and is not asked for on the client (booking_fee_shop_overdue, vendor_event_fee_gate_stage_for_shop,
-- booking_fee_bills_a_credit_may_pay, my_client_fee_state: read, not changed). New is only the mark that says whose answer it waits for.
ALTER TABLE public.booking_fee_charges
  ADD COLUMN off_check_ask_id      UUID REFERENCES public.booking_end_asks(ask_id) ON DELETE SET NULL,
  ADD COLUMN off_check_at          TIMESTAMPTZ,   -- on hold since
  ADD COLUMN off_check_answer      TEXT CHECK (off_check_answer IN ('off', 'not_off')),
  ADD COLUMN off_check_answered_at TIMESTAMPTZ,
  ADD CONSTRAINT booking_fee_charges_off_check_ck CHECK (off_check_at IS NOT NULL OR off_check_answer IS NULL),
  -- A bill that is due again after "it isn't off" stands also when its ended line leaves the event: last definition, one arm added.
  DROP CONSTRAINT booking_fee_charges_anchor_ck,
  ADD CONSTRAINT booking_fee_charges_anchor_ck CHECK (proposal_id IS NOT NULL OR event_vendor_id IS NOT NULL OR proposal_detached_at IS NOT NULL
    OR booking_ended_at IS NOT NULL OR work_credit_id IS NOT NULL OR off_check_answer IS NOT DISTINCT FROM 'not_off');
-- The admin's desk: who waits, the longest first.
CREATE INDEX booking_fee_charges_off_check_idx ON public.booking_fee_charges (off_check_at)
  WHERE off_check_at IS NOT NULL AND off_check_answer IS NULL AND status = 'pending';

-- 7 days from now, at noon in Manila: the same clock as `booking_fee_due_at`.
CREATE FUNCTION public.booking_fee_off_check_due() RETURNS TIMESTAMPTZ LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
  SELECT (((now() AT TIME ZONE 'Asia/Manila')::date + 7) + TIME '12:00') AT TIME ZONE 'Asia/Manila';
$$;
-- The unpaid bills on hold for the booking of this charge (its fee and its top-up).
CREATE FUNCTION public.booking_fee_waits_for_off(p_charge_id UUID) RETURNS TABLE (charge_id UUID, amount_centavos BIGINT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT c.charge_id, c.amount_charged_centavos
    FROM public.booking_fee_charges s JOIN public.booking_fee_charges c ON c.ledger_id = s.ledger_id
     AND (c.charge_id = s.charge_id OR c.event_vendor_id = s.event_vendor_id OR c.off_check_ask_id = s.off_check_ask_id)
   WHERE s.charge_id = p_charge_id AND c.status = 'pending' AND c.off_check_at IS NOT NULL AND c.off_check_answer IS NULL;
$$;
-- Was money sent for this bill that nobody has looked at yet? (the test `booking_fee_end_booking` makes, and Maya's queue)
CREATE FUNCTION public.booking_fee_money_was_sent(p_charge_id UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.orders o
     WHERE o.service_key = 'vendor_booking_fee__' || p_charge_id::text AND o.status NOT IN ('cancelled', 'refunded')
       AND (EXISTS (SELECT 1 FROM public.payments p WHERE p.order_id = o.order_id AND p.status <> 'rejected'
                       -- A payment that was received and given back again is over, also when the order is opened once more.
                       AND NOT (p.status = 'matched' AND EXISTS (SELECT 1 FROM public.order_refunds x WHERE x.order_id = o.order_id AND x.refunded_at >= p.created_at))
                       AND (btrim(COALESCE(p.reference_number, '')) <> '' OR btrim(COALESCE(p.screenshot_url, '')) <> ''))
            OR EXISTS (SELECT 1 FROM public.maya_checkouts m WHERE m.order_id = o.order_id AND m.status = 'queued')));
$$;

-- A bill whose order was refunded or cancelled can't be paid, and the one writer of bills leaves such an order as it is.
-- The old order keeps its payment and its refund under its own key, and the bill gets a new order and reference from that
-- writer. TRUE: the bill can be paid (or has nothing to pay). Reached only by the two functions that make a held bill due.
CREATE FUNCTION public.booking_fee_bill_can_be_paid(p_charge_id UUID, p_new_bill BOOLEAN) RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_key TEXT := 'vendor_booking_fee__' || p_charge_id::text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.orders WHERE service_key = v_key AND status IN ('refunded', 'cancelled')) THEN RETURN TRUE; END IF;
  -- Without somebody to send the bill to there is no new order: nothing moves.
  IF NOT p_new_bill OR NOT EXISTS (
    SELECT 1 FROM public.booking_fee_charges c JOIN public.vendor_profiles v USING (vendor_profile_id)
     WHERE c.charge_id = p_charge_id AND v.user_id IS NOT NULL) THEN RETURN FALSE; END IF;
  UPDATE public.orders SET service_key = 'vendor_booking_fee_returned__' || p_charge_id::text, updated_at = NOW()
   WHERE service_key = v_key AND status IN ('refunded', 'cancelled');
  PERFORM public.booking_fee_upsert_vendor_order(p_charge_id);
  RETURN TRUE;
END;
$$;

-- Whoever could read the order keeps reading it once it carries the "returned" key: the last definition, one line changed.
CREATE OR REPLACE FUNCTION public.my_shops_fee_order_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT o.order_id
    FROM public.booking_fee_charges c
    JOIN public.orders o
      ON o.service_key IN ('vendor_booking_fee__' || c.charge_id::text, 'vendor_booking_fee_returned__' || c.charge_id::text)   -- ⟵ HOLD
     AND o.vendor_profile_id = c.vendor_profile_id
   WHERE c.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
     AND NOT EXISTS (
       SELECT 1 FROM public.event_members m
        WHERE m.event_id = o.event_id AND m.user_id = auth.uid()
     );
$function$;

-- "It isn't off": due again, 7 days from this answer. The booking itself is not touched: the two sides book again if they go on.
-- 'order_closed' = a bill of it can't be paid as it stands; nothing changed, and the desk asks again with p_new_bill.
CREATE FUNCTION public.booking_fee_confirm_not_off(p_charge_id UUID, p_new_bill BOOLEAN DEFAULT FALSE) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_shop UUID;
  v_n    INTEGER;
  v_ids  UUID[];
  v_due  TIMESTAMPTZ := public.booking_fee_off_check_due();
BEGIN
  SELECT vendor_profile_id INTO v_shop FROM public.booking_fee_charges WHERE charge_id = p_charge_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'not_found'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_shop::text, 0));   -- as "Booking is off": the two answers stand in a row
  SELECT array_agg(w.charge_id) INTO v_ids FROM public.booking_fee_waits_for_off(p_charge_id) w;
  IF v_ids IS NULL THEN RETURN jsonb_build_object('result', 'not_waiting'); END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_ids) x WHERE public.booking_fee_money_was_sent(x)) THEN
    RETURN jsonb_build_object('result', 'payment_being_checked');
  END IF;
  -- Every bill is asked first, so that one that can't be paid leaves all of them as they are.
  IF EXISTS (SELECT 1 FROM public.orders o JOIN unnest(v_ids) x ON o.service_key = 'vendor_booking_fee__' || x::text
              WHERE o.status IN ('refunded', 'cancelled')) AND NOT (p_new_bill AND EXISTS (
       SELECT 1 FROM public.vendor_profiles v WHERE v.vendor_profile_id = v_shop AND v.user_id IS NOT NULL)) THEN
    RETURN jsonb_build_object('result', 'order_closed');
  END IF;
  PERFORM public.booking_fee_bill_can_be_paid(x, p_new_bill) FROM unnest(v_ids) x;
  UPDATE public.booking_fee_charges
     SET off_check_answer = 'not_off', off_check_answered_at = NOW(), booking_ended_at = NULL, expires_at = v_due, updated_at = NOW()
   WHERE charge_id = ANY (v_ids);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('result', 'due_again', 'due_at', v_due, 'bills', v_n);
END;
$$;

-- The seven functions below are their last definitions; every changed line says ⟵ HOLD.
CREATE OR REPLACE FUNCTION public.booking_fee_expires_when_booking_cancelled()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_date   DATE;
  v_before BOOLEAN;
  v_asked  BOOLEAN;   -- ⟵ HOLD: this booking is being ended by an agreed ask, or by Setnayan's answer to one
  v_was    BOOLEAN := OLD.archived_at IS NULL
                      AND OLD.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');
  v_is     BOOLEAN := NEW.archived_at IS NULL
                      AND NEW.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');
BEGIN
  IF v_was = v_is THEN
    RETURN NULL;  -- still booked (contracted → deposit_paid is not a cancel), or never was.
  END IF;

  BEGIN
    IF v_is THEN
      -- Booked again before its fee moved on: the same fee stands for it.
      -- ⟵ HOLD: a bill that waited goes with the new booking. It is not overdue the moment they book again.
      -- One that was paid while it waited and then given back gets a new order, or it could not be paid.
      PERFORM public.booking_fee_bill_can_be_paid(c.charge_id, TRUE) FROM public.booking_fee_charges c
       WHERE c.event_vendor_id = NEW.vendor_id AND c.status = 'pending' AND c.off_check_at IS NOT NULL AND c.off_check_answer IS NULL;
      UPDATE public.booking_fee_charges
         SET off_check_ask_id = NULL, off_check_at = NULL,
             expires_at = GREATEST(expires_at, public.booking_fee_off_check_due())
       WHERE event_vendor_id = NEW.vendor_id AND status IN ('pending', 'paid')
         AND off_check_at IS NOT NULL AND off_check_answer IS NULL;
      UPDATE public.booking_fee_charges SET booking_ended_at = NULL, updated_at = NOW()
       WHERE event_vendor_id = NEW.vendor_id AND status IN ('pending', 'paid')
         AND booking_ended_at IS NOT NULL AND carried_over_at IS NULL;
      RETURN NULL;
    END IF;

    SELECT event_date INTO v_date FROM public.events WHERE event_id = NEW.event_id;
    -- Once the day has come the bill stands and nothing moves by itself; an admin can still confirm it is off.
    v_before := v_date IS NULL OR v_date > (NOW() AT TIME ZONE 'Asia/Manila')::date;
    -- ⟵ HOLD: only while `booking_end_release` ends exactly this line. The unpaid bill was put on hold there, and a paid
    -- one waits for the admin. Every other way a booking ends reads as before.
    v_asked := EXISTS (SELECT 1 FROM public.booking_end_asks a
                        WHERE a.event_id = NEW.event_id AND a.state = 'open' AND a.ended_facts->'lines' ? NEW.vendor_id::text);
    PERFORM public.booking_fee_end_booking(
      NEW.vendor_id, v_before AND NOT v_asked, v_before, v_before,
      v_before AND NOT v_asked AND NOT public.booking_fee_couple_has_paid(OLD));
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'booking_fee_expires_when_booking_cancelled: booking %: %', NEW.vendor_id, SQLERRM;
  END;
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.booking_fee_confirm_booking_off(p_charge_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_charge RECORD;
  r        RECORD;
  v_shop   UUID;
  v_total  BIGINT := 0;
  v_booked BOOLEAN;
  v_from   UUID[] := '{}';
  v_bills  JSONB;
  v_closed BIGINT := 0;   -- ⟵ HOLD
BEGIN
  SELECT vendor_profile_id INTO v_shop FROM public.booking_fee_charges WHERE charge_id = p_charge_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'not_found'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_shop::text, 0));

  SELECT * INTO v_charge FROM public.booking_fee_charges WHERE charge_id = p_charge_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'not_found'); END IF;
  IF v_charge.carried_over_at IS NOT NULL THEN RETURN jsonb_build_object('result', 'already_carried'); END IF;

  -- ⟵ HOLD: the unpaid bills of this booking that wait for this answer. Nothing was paid on them, so they close and are
  -- never "carried over". Money already sent for one is looked at first: approved, it is a paid fee like any other.
  IF EXISTS (SELECT 1 FROM public.booking_fee_waits_for_off(p_charge_id) w WHERE public.booking_fee_money_was_sent(w.charge_id)) THEN
    RETURN jsonb_build_object('result', 'payment_being_checked');
  END IF;
  FOR r IN
    SELECT c.charge_id, c.amount_charged_centavos FROM public.booking_fee_charges c
     WHERE c.charge_id IN (SELECT w.charge_id FROM public.booking_fee_waits_for_off(p_charge_id) w)
     ORDER BY c.created_at
       FOR UPDATE
  LOOP
    UPDATE public.booking_fee_charges
       SET status = 'cancelled_unbilled', expires_at = NOW(), updated_at = NOW(),
           off_check_answer = 'off', off_check_answered_at = NOW()
     WHERE charge_id = r.charge_id;
    PERFORM public.booking_fee_upsert_vendor_order(r.charge_id);
    v_closed := v_closed + r.amount_charged_centavos;
  END LOOP;
  IF v_charge.status IN ('pending', 'cancelled_unbilled') AND v_charge.off_check_answer IS NOT NULL THEN
    RETURN jsonb_build_object('result', 'already_answered');
  END IF;

  IF v_charge.status <> 'paid' AND v_closed = 0 THEN RETURN jsonb_build_object('result', 'not_paid'); END IF;

  v_booked := EXISTS (
    SELECT 1 FROM public.event_vendors ev
     WHERE ev.vendor_id = v_charge.event_vendor_id AND ev.archived_at IS NULL AND ev.event_id IS NOT NULL
       AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete'));

  FOR r IN
    SELECT c.charge_id, c.amount_charged_centavos + c.carried_in_centavos AS paid
      FROM public.booking_fee_charges c
     WHERE c.charge_id IN (SELECT x.charge_id FROM public.booking_fee_paid_for_the_booking_of(p_charge_id) x)
       AND c.status = 'paid' AND c.carried_over_at IS NULL
     ORDER BY c.created_at
       FOR UPDATE
  LOOP
    IF v_booked THEN
      UPDATE public.booking_fee_charges
         SET carry_over_centavos = carry_over_centavos + r.paid, carried_over_at = NOW(), updated_at = NOW()
       WHERE charge_id = r.charge_id;
    ELSE
      UPDATE public.booking_fee_charges SET status = 'carried_over', updated_at = NOW()
       WHERE charge_id = r.charge_id;
    END IF;
    v_total := v_total + r.paid;
    v_from := v_from || r.charge_id;
  END LOOP;
  IF v_total = 0 AND v_closed > 0 THEN RETURN jsonb_build_object('result', 'closed', 'closed_centavos', v_closed); END IF;   -- ⟵ HOLD
  IF v_total = 0 THEN RETURN jsonb_build_object('result', 'nothing_paid'); END IF;

  v_bills := public.booking_fee_credit_open_bills(v_shop, v_from);
  -- ⟵ HOLD: says what closed only when something did.
  RETURN CASE WHEN v_closed > 0 THEN jsonb_build_object('closed_centavos', v_closed) ELSE '{}'::jsonb END || jsonb_build_object('result', 'carried', 'carried_centavos', v_total, 'bills', v_bills,
    'waiting_centavos', v_total - COALESCE((SELECT SUM((b->>'taken_off_centavos')::bigint)
                                              FROM jsonb_array_elements(v_bills) b), 0));
END;
$function$;

CREATE OR REPLACE FUNCTION public.booking_fee_booking_off_preview(p_charge_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_charge RECORD;
  r        RECORD;
  v_total  BIGINT;
  v_left   BIGINT;
  v_use    BIGINT;
  v_bills  JSONB := '[]'::jsonb;
  v_close  BIGINT;   -- ⟵ HOLD
BEGIN
  SELECT * INTO v_charge FROM public.booking_fee_charges WHERE charge_id = p_charge_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('result', 'not_found'); END IF;
  IF v_charge.carried_over_at IS NOT NULL THEN RETURN jsonb_build_object('result', 'already_carried'); END IF;
  -- ⟵ HOLD: what waits for this answer unpaid, and would close.
  SELECT COALESCE(SUM(w.amount_centavos), 0) INTO v_close FROM public.booking_fee_waits_for_off(p_charge_id) w;
  IF EXISTS (SELECT 1 FROM public.booking_fee_waits_for_off(p_charge_id) w WHERE public.booking_fee_money_was_sent(w.charge_id)) THEN
    RETURN jsonb_build_object('result', 'payment_being_checked');
  END IF;
  IF v_charge.status <> 'paid' AND v_close = 0 THEN RETURN jsonb_build_object('result', 'not_paid'); END IF;
  SELECT COALESCE(SUM(x.paid_centavos), 0) INTO v_total FROM public.booking_fee_paid_for_the_booking_of(p_charge_id) x;
  IF v_total = 0 AND v_close > 0 THEN RETURN jsonb_build_object('result', 'ready', 'carried_centavos', 0, 'closed_centavos', v_close, 'bills', v_bills, 'waiting_centavos', 0); END IF;   -- ⟵ HOLD
  IF v_total = 0 THEN RETURN jsonb_build_object('result', 'nothing_paid'); END IF;

  v_left := v_total;
  FOR r IN SELECT * FROM public.booking_fee_bills_a_credit_may_pay(v_charge.vendor_profile_id) LOOP
    EXIT WHEN v_left <= 0;
    v_use := LEAST(v_left, r.owed_centavos);
    v_left := v_left - v_use;
    v_bills := v_bills || jsonb_build_object(
      'charge_id', r.charge_id, 'taken_off_centavos', v_use, 'left_to_pay_centavos', r.owed_centavos - v_use,
      'event_name', (SELECT e.display_name FROM public.events e WHERE e.event_id = r.event_id));
  END LOOP;
  -- ⟵ HOLD: says what would close only when something would.
  RETURN CASE WHEN v_close > 0 THEN jsonb_build_object('closed_centavos', v_close) ELSE '{}'::jsonb END || jsonb_build_object('result', 'ready', 'carried_centavos', v_total, 'bills', v_bills,
                            'waiting_centavos', v_left);
END;
$function$;

CREATE OR REPLACE FUNCTION public.booking_fee_refused_payment_closes_an_ended_bill()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_charge UUID;
BEGIN
  SELECT c.charge_id INTO v_charge
    FROM public.orders o
    JOIN public.booking_fee_charges c ON o.service_key = 'vendor_booking_fee__' || c.charge_id::text
   WHERE o.order_id = NEW.order_id AND c.status = 'pending' AND c.booking_ended_at IS NOT NULL
     -- ⟵ HOLD: a bill that waits for the admin goes on waiting; only the admin's answer closes it.
     AND NOT (c.off_check_at IS NOT NULL AND c.off_check_answer IS NULL);
  IF v_charge IS NULL OR EXISTS (
    SELECT 1 FROM public.payments p
     WHERE p.order_id = NEW.order_id AND p.payment_id <> NEW.payment_id AND p.status <> 'rejected'
       AND (btrim(COALESCE(p.reference_number, '')) <> '' OR btrim(COALESCE(p.screenshot_url, '')) <> '')
  ) THEN
    RETURN NULL;
  END IF;
  UPDATE public.booking_fee_charges
     SET status = 'cancelled_unbilled', expires_at = NOW(), updated_at = NOW()
   WHERE charge_id = v_charge;
  PERFORM public.booking_fee_upsert_vendor_order(v_charge);
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.booking_fee_top_up_overdue(p_vendor_profile_id uuid, p_event_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT p_vendor_profile_id IS NOT NULL
     AND p_event_id IS NOT NULL
     AND COALESCE((SELECT ps.fee_unlocks_event_enforced FROM public.platform_settings ps WHERE ps.id = 1), FALSE)
     AND EXISTS (
           SELECT 1 FROM public.booking_fee_charges c
            WHERE c.vendor_profile_id = p_vendor_profile_id
              AND c.event_id = p_event_id
              AND c.kind = 'amendment_delta'
              AND c.status IN ('pending', 'failed')
              AND NOT (c.off_check_at IS NOT NULL AND c.off_check_answer IS NULL)   -- ⟵ HOLD: on hold is not overdue
              AND NOT public.booking_fee_top_up_is_held(c.kind, c.status, c.expires_at));
$function$;

CREATE OR REPLACE FUNCTION public.booking_fee_settle_charge(p_charge_id uuid, p_gateway text DEFAULT NULL::text, p_payment_ref text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_charge RECORD;
  v_ended  BOOLEAN;
  v_date   DATE;
  v_to     TEXT := 'paid';
BEGIN
  SELECT * INTO v_charge FROM public.booking_fee_charges WHERE charge_id = p_charge_id FOR UPDATE;
  IF NOT FOUND OR v_charge.status NOT IN ('pending', 'cancelled_unbilled') THEN
    RETURN jsonb_build_object('charge_id', p_charge_id,
      'status', COALESCE(v_charge.status, 'unknown'), 'settled', false);
  END IF;

  -- ⟵ CARRY. Already let go (`cancelled_unbilled`): the money moves on. Kept open for this payment: it moves on too,
  -- unless the couple had paid or the day has come; then it is a paid fee waiting for an admin.
  v_ended := v_charge.status = 'cancelled_unbilled' OR v_charge.booking_ended_at IS NOT NULL;
  IF v_charge.status = 'cancelled_unbilled' THEN
    v_to := 'carried_over';
  ELSIF v_charge.off_check_at IS NOT NULL AND v_charge.off_check_answer IS NULL THEN
    v_to := 'paid';   -- ⟵ HOLD: paid while it waited. From here it is a paid fee, and the admin's "Booking is off" hands it on.
  ELSIF v_ended THEN
    SELECT COALESCE(e.event_date, ev.event_date_at_delete) INTO v_date
      FROM (SELECT 1) x
      LEFT JOIN public.events e ON e.event_id = v_charge.event_id
      LEFT JOIN public.event_vendors ev ON ev.vendor_id = v_charge.event_vendor_id;
    IF (v_date IS NULL OR v_date > (v_charge.booking_ended_at AT TIME ZONE 'Asia/Manila')::date)
       AND NOT COALESCE((SELECT public.booking_fee_couple_has_paid(ev)
                           FROM public.event_vendors ev WHERE ev.vendor_id = v_charge.event_vendor_id), FALSE) THEN
      v_to := 'carried_over';
    END IF;
  END IF;

  UPDATE public.booking_fee_charges
    SET status = v_to, gateway = p_gateway, payment_ref = p_payment_ref,
        paid_at = NOW(), updated_at = NOW()
    WHERE charge_id = p_charge_id;

  UPDATE public.booking_fee_ledger
    SET fee_paid_total_centavos = fee_paid_total_centavos + v_charge.amount_charged_centavos,
        cap_reached_at = CASE
          WHEN fee_paid_total_centavos + v_charge.amount_charged_centavos >= 400000
               AND cap_reached_at IS NULL THEN NOW()
          ELSE cap_reached_at END,
        updated_at = NOW()
    WHERE ledger_id = v_charge.ledger_id;

  RETURN jsonb_build_object('charge_id', p_charge_id, 'status', v_to, 'settled', true, 'booking_ended', v_ended);
END;
$function$;

CREATE OR REPLACE FUNCTION public.booking_fee_reverse_charge(p_charge_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_charge RECORD;
  v_back   BIGINT := 0;
  v_to     TEXT;
BEGIN
  -- Only a PAID charge (or one whose paid money moved on) can be reversed; a second call answers reversed=false.
  SELECT * INTO v_charge FROM public.booking_fee_charges WHERE charge_id = p_charge_id FOR UPDATE;
  IF NOT FOUND OR v_charge.status NOT IN ('paid', 'carried_over') THEN
    RETURN jsonb_build_object('charge_id', p_charge_id,
      'status', COALESCE(v_charge.status, 'unknown'), 'reversed', false);
  END IF;

  -- ⟵ HOLD: a payment that came while the bill waited and was taken back again: the bill waits again.
  v_to := CASE WHEN v_charge.status = 'paid' AND (v_charge.booking_ended_at IS NULL
                    OR (v_charge.off_check_at IS NOT NULL AND v_charge.off_check_answer IS NULL AND v_charge.carried_over_at IS NULL))
               THEN 'pending' ELSE 'cancelled_unbilled' END;
  IF v_charge.carried_over_at IS NOT NULL THEN
    v_back := LEAST(v_charge.amount_charged_centavos,
                    v_charge.carry_over_centavos - v_charge.carry_used_centavos);
  END IF;

  UPDATE public.booking_fee_charges
     SET status       = v_to,
         paid_at      = NULL,
         gateway      = NULL,
         payment_ref  = NULL,
         failed_reason = p_reason,
         carry_over_centavos = carry_over_centavos - v_back,
         -- The carry spent on this fee moved on with it, so it is no longer part of this fee.
         carried_in_centavos = CASE WHEN carried_over_at IS NOT NULL THEN 0 ELSE carried_in_centavos END,
         carried_over_at = NULL,
         updated_at   = NOW()
   WHERE charge_id = p_charge_id;

  -- Take the money back out of the roll-up; floored at zero, and the cap re-derived (see 20271238736716).
  UPDATE public.booking_fee_ledger
     SET fee_paid_total_centavos = GREATEST(fee_paid_total_centavos - v_charge.amount_charged_centavos, 0),
         cap_reached_at = CASE
           WHEN GREATEST(fee_paid_total_centavos - v_charge.amount_charged_centavos, 0) < 400000
             THEN NULL
           ELSE cap_reached_at END,
         updated_at = NOW()
   WHERE ledger_id = v_charge.ledger_id;

  RETURN jsonb_build_object('charge_id', p_charge_id, 'status', v_to, 'reversed', true,
                            'amount_centavos', v_charge.amount_charged_centavos,
                            -- Cash returned that a later fee had already used. Zero unless an admin refunds late.
                            'carry_already_used_centavos',
                            CASE WHEN v_charge.carried_over_at IS NULL THEN 0
                                 ELSE v_charge.amount_charged_centavos - v_back END);
END;
$function$;

REVOKE ALL ON FUNCTION public.booking_fee_off_check_due(), public.booking_fee_waits_for_off(UUID), public.booking_fee_money_was_sent(UUID),
  public.booking_fee_bill_can_be_paid(UUID, BOOLEAN),  public.booking_fee_confirm_not_off(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_fee_confirm_not_off(UUID, BOOLEAN) TO service_role;   -- as booking_fee_confirm_booking_off: the admin page's own action
