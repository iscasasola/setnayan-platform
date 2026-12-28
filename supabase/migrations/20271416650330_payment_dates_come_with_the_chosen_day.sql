-- A booking's payment dates come with the chosen day.
--
-- A plan made while only a month is known keeps no date for "30 days before the event": the payment is saved with an
-- empty due_date and the rule beside it (due_anchor 'before_event', due_offset_days). Here the empty ones are filled
-- when the day is chosen, whichever way that happens (every way writes
-- events.event_date / event_date_precision, which tg_events_keep_booking_history watches).
--
-- Filled once, a date is an ordinary frozen date: a payment that has a date is never touched, so a later move of the
-- day, or going back to a month, changes nothing. A payment without a date and without a rule ("to be agreed") is
-- never touched either.
--
-- Needs public.known_event_day (20271416117384).

BEGIN;

-- 1 · Fill what waits for this event's day. One row for each plan it filled, with the dates still to be paid.
CREATE OR REPLACE FUNCTION public.fill_payment_dates_from_the_day(p_event_id uuid)
RETURNS TABLE(event_vendor_id uuid, vendor_profile_id uuid, open_dates date[])
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
#variable_conflict use_column
DECLARE
  v_day    date;
  v_today  date := (now() AT TIME ZONE 'Asia/Manila')::date;
  v_plan   record;
  v_paid   integer[];
  v_was    jsonb;
  v_out    jsonb;
BEGIN
  SELECT public.known_event_day(e.event_date, e.event_date_precision) INTO v_day FROM public.events e WHERE e.event_id = p_event_id;
  IF v_day IS NULL THEN
    RETURN;
  END IF;

  FOR v_plan IN
    SELECT pl.plan_id, pl.event_vendor_id, pl.cleared_at, ev.marketplace_vendor_id
      FROM public.event_vendor_payment_plan pl
      JOIN public.event_vendors ev ON ev.vendor_id = pl.event_vendor_id
     WHERE pl.event_id = p_event_id
       AND ev.archived_at IS NULL               -- a cancelled booking asks for nothing; booked again, it is asked again
       AND ev.status::text = ANY (public.booked_event_vendor_statuses())
       AND jsonb_typeof(pl.instances_json) = 'array'
     ORDER BY pl.plan_id
  LOOP
    -- One plan that can't be filled is logged and left as it is; the others, and the save of the day, go on.
    BEGIN
      SELECT pl.instances_json INTO v_was FROM public.event_vendor_payment_plan pl WHERE pl.plan_id = v_plan.plan_id FOR UPDATE;
      CONTINUE WHEN NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(v_was) i
         WHERE i->>'due_date' IS NULL AND COALESCE(i->'authored'->>'due_anchor', i->>'due_anchor') = 'before_event');

      SELECT COALESCE(array_agg(s.seq) FILTER (WHERE s.state = 'paid'), '{}') INTO v_paid
        FROM public.plan_settlement(v_plan.event_vendor_id) s;

      SELECT jsonb_agg(
               CASE WHEN i.row->>'due_date' IS NULL AND COALESCE(i.row->'authored'->>'due_anchor', i.row->>'due_anchor') = 'before_event'
                    THEN i.row || jsonb_build_object('due_date', to_char(
                           -- A paid one gets its true date. An open one that would already be past is due today:
                           -- nobody could have paid by a day nobody knew.
                           CASE WHEN v_plan.cleared_at IS NOT NULL OR (i.row->>'seq')::integer = ANY (v_paid) THEN i.due
                                ELSE GREATEST(i.due, v_today) END, 'YYYY-MM-DD'))
                    ELSE i.row END
               ORDER BY i.n)
        INTO v_out
        FROM (SELECT x.value AS row, x.ordinality AS n,
                     v_day - GREATEST(0, COALESCE(NULLIF(COALESCE(x.value->'authored'->>'due_offset_days', x.value->>'due_offset_days'), '')::integer, 0)) AS due
                FROM jsonb_array_elements(v_was) WITH ORDINALITY x) i;

      UPDATE public.event_vendor_payment_plan SET instances_json = v_out, updated_at = now() WHERE plan_id = v_plan.plan_id;

      event_vendor_id := v_plan.event_vendor_id;
      vendor_profile_id := v_plan.marketplace_vendor_id;
      SELECT COALESCE(array_agg(DISTINCT (n.value->>'due_date')::date ORDER BY (n.value->>'due_date')::date), '{}')
        INTO open_dates
        FROM jsonb_array_elements(v_was) WITH ORDINALITY o
        JOIN jsonb_array_elements(v_out) WITH ORDINALITY n ON n.ordinality = o.ordinality
       WHERE o.value->>'due_date' IS NULL AND n.value->>'due_date' IS NOT NULL
         AND v_plan.cleared_at IS NULL AND NOT (n.value->>'seq')::integer = ANY (v_paid);
      RETURN NEXT;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'fill_payment_dates_from_the_day: event % plan %: %', p_event_id, v_plan.plan_id, SQLERRM;
    END;
  END LOOP;
END;
$function$;
REVOKE ALL ON FUNCTION public.fill_payment_dates_from_the_day(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fill_payment_dates_from_the_day(uuid) TO service_role;
COMMENT ON FUNCTION public.fill_payment_dates_from_the_day(uuid) IS
  'Fills the payment dates that wait for the event''s day (empty due_date with a before_event rule), once. Called when the day is saved (tg_events_keep_booking_history); the server calls it again for a plan that was left waiting.';

-- 2 · The line the chat gets today when the date changes, for each conversation; a shop whose payment dates came with
--     the day reads them at the end of that line. No other line and no alert.
CREATE OR REPLACE FUNCTION public.chat_record_post_event_date_line(p_event_id uuid, p_body text, p_dates jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT t.vendor_profile_id,
           (SELECT string_agg(public.booking_change_date_words(d.value::date, 'day'), ' and ' ORDER BY d.value)
              FROM jsonb_array_elements_text(COALESCE(p_dates->(t.vendor_profile_id::text), '[]'::jsonb)) d) AS days,
           jsonb_array_length(COALESCE(p_dates->(t.vendor_profile_id::text), '[]'::jsonb)) AS many
      FROM public.chat_threads t
     WHERE t.event_id = p_event_id
       AND t.archived_at IS NULL
       AND t.inquiry_status <> 'declined'
  LOOP
    PERFORM public.chat_record_post_line(p_event_id, r.vendor_profile_id,
      p_body || CASE WHEN r.days IS NULL THEN '' WHEN r.many = 1 THEN ' · Payment due ' || r.days
                     WHEN r.many = 2 THEN ' · Payments due ' || r.days ELSE ' · The payment dates are set' END);
  END LOOP;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'chat_record_post_event_date_line: event % (%): %', p_event_id, SQLSTATE, SQLERRM;
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_record_post_event_date_line(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.chat_record_post_event_date_line(uuid, text, jsonb) IS
  'The one chat line of a date change, for every open conversation of the event; ends with the booking''s payment dates when they came with the chosen day.';

CREATE OR REPLACE FUNCTION public.tg_events_keep_booking_history()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid      UUID := auth.uid();
  v_old_date TEXT;
  v_new_date TEXT;
  v_dates    JSONB := '{}'::jsonb;
BEGIN
  -- ⟵ ADDED: the payment dates that waited for the day, first, so that the date's one line can name them.
  IF public.known_event_day(NEW.event_date, NEW.event_date_precision) IS NOT NULL
     AND public.known_event_day(NEW.event_date, NEW.event_date_precision)
         IS DISTINCT FROM public.known_event_day(OLD.event_date, OLD.event_date_precision) THEN
    BEGIN
      SELECT COALESCE(jsonb_object_agg(d.shop, d.days), '{}'::jsonb) INTO v_dates
        FROM (SELECT f.vendor_profile_id::text AS shop, jsonb_agg(DISTINCT u.day) AS days
                FROM public.fill_payment_dates_from_the_day(NEW.event_id) f
               CROSS JOIN LATERAL unnest(f.open_dates) AS u(day)
               WHERE f.vendor_profile_id IS NOT NULL
               GROUP BY f.vendor_profile_id) d;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'tg_events_keep_booking_history (payment dates) event %: % %', NEW.event_id, SQLSTATE, SQLERRM;
    END;
  END IF;

  -- ── the date ──
  BEGIN
    v_old_date := public.booking_change_date_text(OLD.event_date, OLD.event_date_precision);
    v_new_date := public.booking_change_date_text(NEW.event_date, NEW.event_date_precision);
    IF v_old_date IS DISTINCT FROM v_new_date THEN
      INSERT INTO public.booking_changes (event_id, field, from_value, to_value, changed_by)
      VALUES (NEW.event_id, 'event_date', v_old_date, v_new_date, v_uid);

      -- ⟵ CHANGED: the same line, with a booking's own payment dates at its end when they came with the day.
      PERFORM public.chat_record_post_event_date_line(NEW.event_id,
        CASE
          WHEN OLD.event_date IS NULL THEN
            'Event date set · ' || public.booking_change_date_words(NEW.event_date, NEW.event_date_precision)
          WHEN NEW.event_date IS NULL THEN
            'Event date cleared · it was ' || public.booking_change_date_words(OLD.event_date, OLD.event_date_precision)
          ELSE
            'Event date changed · ' || public.booking_change_date_words(OLD.event_date, OLD.event_date_precision)
              || ' → ' || public.booking_change_date_words(NEW.event_date, NEW.event_date_precision)
        END, v_dates);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'tg_events_keep_booking_history (date) event %: % %', NEW.event_id, SQLSTATE, SQLERRM;
  END;

  -- ── the host's guest estimate ──
  BEGIN
    IF NEW.estimated_pax IS DISTINCT FROM OLD.estimated_pax THEN
      INSERT INTO public.booking_changes (event_id, field, from_value, to_value, changed_by)
      VALUES (NEW.event_id, 'guest_estimate', OLD.estimated_pax::TEXT, NEW.estimated_pax::TEXT, v_uid);

      -- While the list is finalized the binding count is final_pax and the
      -- estimate moves nothing a supplier prices on — logged, not announced.
      IF NEW.final_pax IS NULL AND NEW.guest_count_locked_at IS NULL THEN
        PERFORM public.chat_record_post_event_line(NEW.event_id,
          CASE
            WHEN NEW.estimated_pax IS NULL THEN 'Guest count cleared · it was ' || OLD.estimated_pax || ' guests'
            WHEN OLD.estimated_pax IS NULL THEN 'Guest count set · ' || NEW.estimated_pax || ' guests'
            ELSE 'Guest count changed · ' || OLD.estimated_pax || ' → ' || NEW.estimated_pax || ' guests'
          END);
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'tg_events_keep_booking_history (estimate) event %: % %', NEW.event_id, SQLSTATE, SQLERRM;
  END;

  -- ── the finalized count ──
  BEGIN
    IF NEW.final_pax IS DISTINCT FROM OLD.final_pax THEN
      INSERT INTO public.booking_changes (event_id, field, from_value, to_value, changed_by)
      VALUES (NEW.event_id, 'guest_count_final', OLD.final_pax::TEXT, NEW.final_pax::TEXT, v_uid);

      PERFORM public.chat_record_post_event_line(NEW.event_id,
        CASE
          WHEN NEW.final_pax IS NULL THEN 'Guest list reopened · the guest count is live again'
          WHEN OLD.final_pax IS NULL THEN 'Guest list finalized · ' || NEW.final_pax || ' guests'
          ELSE 'Final guest count changed · ' || OLD.final_pax || ' → ' || NEW.final_pax || ' guests'
        END);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'tg_events_keep_booking_history (final) event %: % %', NEW.event_id, SQLSTATE, SQLERRM;
  END;

  -- ── the quote follows (PR-2, 20271339826198) — after the count's own line, so the chat reads in order ──
  IF NEW.estimated_pax IS DISTINCT FROM OLD.estimated_pax OR NEW.final_pax IS DISTINCT FROM OLD.final_pax THEN
    PERFORM public.quote_follow_guest_count_quietly(NEW.event_id);
  END IF;

  RETURN NULL;
END;
$function$;

-- 3 · A guest list that moves the quote: the row it adds counts from a chosen day, or keeps its rule.
CREATE OR REPLACE FUNCTION public.plan_instances_follow_quote(p_instances jsonb, p_covered integer[], p_held jsonb, p_total numeric, p_quote_before jsonb, p_quote_after jsonb, p_event_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_diff   NUMERIC;
  v_target INTEGER := NULL;      -- the plan row (by seq) the rise lands on; NULL = a new row
  v_moved  JSONB;                -- the quote row that rose
  v_at     INTEGER;
  v_same   BOOLEAN;
  v_row    JSONB;
  v_amt    NUMERIC;
  v_take   NUMERIC;
  v_new    JSONB := '{}'::jsonb; -- seq → its new amount
  v_out    JSONB := '[]'::jsonb;
  v_label  TEXT := 'Final balance';
  v_offset INTEGER := 14;
  v_last   JSONB;
BEGIN
  SELECT round(p_total - COALESCE(SUM((e->>'amount_php')::NUMERIC), 0), 2) INTO v_diff FROM jsonb_array_elements(p_instances) e;
  IF abs(v_diff) < 0.005 THEN
    RETURN p_instances;
  END IF;

  IF v_diff > 0 THEN
    -- The quote's own rows, as booking copies them: the ones that ask for money, in order. Its rise moved one of them,
    -- or added one. The saved plan has the same shape when every OTHER row asks the same.
    SELECT a INTO v_moved
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_quote_after) = 'array' THEN p_quote_after ELSE '[]'::jsonb END) a
     WHERE (a->>'amount_centavos')::NUMERIC > COALESCE((
             SELECT (b->>'amount_centavos')::NUMERIC
               FROM jsonb_array_elements(p_quote_before) b WHERE (b->>'seq')::INT = (a->>'seq')::INT), 0)
     ORDER BY (a->>'seq')::INT DESC
     LIMIT 1;
    WITH q AS (
      SELECT row_number() OVER (ORDER BY (b->>'seq')::INT) AS n, (b->>'seq')::INT AS seq, (b->>'amount_centavos')::NUMERIC / 100 AS php
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_quote_before) = 'array' THEN p_quote_before ELSE '[]'::jsonb END) b
       WHERE (b->>'amount_centavos')::NUMERIC > 0
    ), p AS (
      SELECT row_number() OVER (ORDER BY (e->>'seq')::INT) AS n, (e->>'amount_php')::NUMERIC AS php FROM jsonb_array_elements(p_instances) e
    )
    SELECT v_moved IS NOT NULL AND COALESCE(bool_and(p.n IS NOT NULL AND q.n IS NOT NULL
             AND (q.seq IS NOT DISTINCT FROM (v_moved->>'seq')::INT OR abs(COALESCE(p.php, 0) - q.php) < 0.005)), FALSE),
           max(q.n) FILTER (WHERE q.seq = (v_moved->>'seq')::INT)
      INTO v_same, v_at
      FROM q FULL JOIN p ON p.n = q.n;

    IF v_same AND v_at IS NOT NULL THEN
      SELECT x.seq INTO v_target
        FROM (SELECT (e->>'seq')::INT AS seq, row_number() OVER (ORDER BY (e->>'seq')::INT) AS n FROM jsonb_array_elements(p_instances) e) x
       WHERE x.n = v_at AND NOT x.seq = ANY (p_covered);
    END IF;
    IF v_same AND v_at IS NULL THEN
      -- The quote added a row: so does the plan, with the quote's words and day.
      v_label  := COALESCE(NULLIF(v_moved->>'label', ''), v_label);
      v_offset := CASE WHEN v_moved->>'due' = 'before_event' THEN COALESCE((v_moved->>'offset_days')::INT, v_offset) ELSE 0 END;
    ELSIF v_target IS NULL THEN
      SELECT max((e->>'seq')::INT) INTO v_target FROM jsonb_array_elements(p_instances) e WHERE NOT (e->>'seq')::INT = ANY (p_covered);
    END IF;
    IF v_target IS NOT NULL THEN
      SELECT jsonb_build_object(v_target::TEXT, COALESCE((e->>'amount_php')::NUMERIC, 0) + v_diff)
        INTO v_new FROM jsonb_array_elements(p_instances) e WHERE (e->>'seq')::INT = v_target;
    END IF;
  ELSE
    -- The plan asks more than the price: off the open rows, latest first, as the quote's own fall; never under what one holds.
    FOR v_row IN SELECT e FROM jsonb_array_elements(p_instances) e ORDER BY (e->>'seq')::INT DESC LOOP
      EXIT WHEN v_diff >= 0;
      CONTINUE WHEN (v_row->>'seq')::INT = ANY (p_covered);
      v_amt  := COALESCE((v_row->>'amount_php')::NUMERIC, 0);
      v_take := LEAST(-v_diff, GREATEST(0, v_amt - COALESCE((p_held->>(v_row->>'seq'))::NUMERIC, 0)));
      v_new  := v_new || jsonb_build_object(v_row->>'seq', v_amt - v_take);
      v_diff := v_diff + v_take;
    END LOOP;
  END IF;

  FOR v_row IN SELECT e FROM jsonb_array_elements(p_instances) e ORDER BY (e->>'seq')::INT LOOP
    v_last := v_row;
    IF NOT (v_row->>'seq')::INT = ANY (p_covered) THEN
      v_amt := COALESCE((v_new->>(v_row->>'seq'))::NUMERIC, (v_row->>'amount_php')::NUMERIC);
      CONTINUE WHEN v_amt = 0 AND v_new ? (v_row->>'seq'); -- settled to nothing: the row goes
      -- An open row says "50% of total" only while it is; else the amount itself (as `plan_replot_instances`).
      IF v_amt IS NOT NULL AND NOT (v_row->>'amount_kind' IS NOT DISTINCT FROM 'percent' AND jsonb_typeof(v_row->'percent_bps') = 'number'
              AND abs(round(p_total * (v_row->>'percent_bps')::NUMERIC / 100) / 100 - v_amt) < 0.005)
         AND (v_new ? (v_row->>'seq') OR v_row->>'amount_kind' = 'percent') THEN
        v_row := v_row || jsonb_build_object('amount_kind', 'fixed', 'percent_bps', NULL);
        IF jsonb_typeof(v_row->'authored') = 'object' THEN
          v_row := jsonb_set(v_row, '{authored}', (v_row->'authored') || jsonb_build_object('amount_kind', 'fixed', 'value', trim_scale(v_amt)::TEXT));
        END IF;
      END IF;
      IF v_new ? (v_row->>'seq') THEN
        v_row := v_row || jsonb_build_object('amount_php', trim_scale(v_amt));
      END IF;
    END IF;
    v_out := v_out || jsonb_build_array(v_row);
  END LOOP;

  IF v_diff > 0 AND v_target IS NULL THEN
    v_row := jsonb_build_object('seq', COALESCE((v_last->>'seq')::INT, -1) + 1, 'label', v_label, 'amount_php', trim_scale(v_diff),
      'due_date', p_event_date - v_offset, 'amount_kind', 'fixed', 'percent_bps', NULL);
    -- ⟵ ADDED: no day is chosen yet, so the row keeps the rule its date will be counted by.
    IF p_event_date IS NULL THEN
      v_row := v_row || jsonb_build_object('due_anchor', 'before_event', 'due_offset_days', v_offset);
    END IF;
    IF jsonb_typeof(v_last->'authored') = 'object' THEN
      v_row := v_row || jsonb_build_object('authored', (v_last->'authored') || jsonb_build_object(
        'amount_kind', 'fixed', 'value', trim_scale(v_diff)::TEXT, 'due_anchor', 'before_event', 'due_offset_days', v_offset::TEXT));
    END IF;
    v_out := v_out || jsonb_build_array(v_row);
  END IF;
  RETURN v_out;
END;
$function$;

CREATE OR REPLACE FUNCTION public.plan_follow_quote_for_booking(p_event_vendor_id uuid, p_quote_before jsonb, p_quote_after jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_plan    RECORD;
  v_total   NUMERIC;
  v_date    DATE;
  v_covered INTEGER[];
  v_held    JSONB;
  v_new     JSONB;
BEGIN
  SELECT plan_id, instances_json, cleared_at INTO v_plan
    FROM public.event_vendor_payment_plan WHERE event_vendor_id = p_event_vendor_id FOR UPDATE;
  IF NOT FOUND THEN RETURN 'no_plan'; END IF;
  IF v_plan.cleared_at IS NOT NULL THEN RETURN 'cleared'; END IF;
  IF jsonb_typeof(v_plan.instances_json) <> 'array' OR jsonb_array_length(v_plan.instances_json) = 0 THEN RETURN 'empty'; END IF;

  SELECT COALESCE(ev.total_cost_php, 0) + COALESCE((
           SELECT SUM(l.amount_php) FROM public.event_vendor_line_items l WHERE l.vendor_id = ev.vendor_id AND l.is_change_delta), 0),
         public.known_event_day(e.event_date, e.event_date_precision) -- ⟵ CHANGED: a month is not a day to count from
    INTO v_total, v_date
    FROM public.event_vendors ev JOIN public.events e ON e.event_id = ev.event_id
   WHERE ev.vendor_id = p_event_vendor_id;
  IF COALESCE(v_total, 0) <= 0 THEN RETURN 'unpriced'; END IF;

  SELECT COALESCE(array_agg(s.seq) FILTER (WHERE s.state <> 'due'), '{}'),
         COALESCE(jsonb_object_agg(s.seq::text, s.received_php + s.pending_php) FILTER (WHERE s.received_php + s.pending_php > 0), '{}'::jsonb)
    INTO v_covered, v_held
    FROM public.plan_settlement(p_event_vendor_id) s;

  v_new := public.plan_instances_follow_quote(v_plan.instances_json, v_covered, v_held, v_total, p_quote_before, p_quote_after, v_date);
  IF v_new IS NOT DISTINCT FROM v_plan.instances_json THEN RETURN 'unchanged'; END IF;

  UPDATE public.event_vendor_payment_plan
     SET instances_json = v_new,
         replot_history = replot_history || jsonb_build_array(jsonb_build_object(
           'at', now(),
           'from_php', (SELECT trim_scale(COALESCE(SUM((e->>'amount_php')::NUMERIC), 0)) FROM jsonb_array_elements(v_plan.instances_json) e),
           'to_php', trim_scale(v_total),
           'source', 'price',
           'instances', v_plan.instances_json)),
         updated_at = now()
   WHERE plan_id = v_plan.plan_id;
  RETURN 'replotted';
END;
$function$;

-- 4 · An accepted change on a plan that is all paid: the new row waits as the plan did.
CREATE OR REPLACE FUNCTION public.plan_replot_instances(p_instances jsonb, p_settled integer[], p_new_total numeric, p_held jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_rows JSONB[];
  v_row JSONB;
  v_n INT;
  v_i INT;
  v_k INT;
  v_amt NUMERIC;
  v_old_sum NUMERIC := 0;
  v_paid NUMERIC := 0;
  v_remaining NUMERIC;
  v_unpaid INT[] := '{}';
  v_w NUMERIC[] := '{}';
  v_wsum NUMERIC := 0;
  v_given NUMERIC := 0;
  v_next NUMERIC[];
  v_out JSONB := '[]'::jsonb;
  v_settled INT[] := COALESCE(p_settled, '{}');
  v_bps NUMERIC;
  v_max_seq INT := 0;
  v_due TEXT := NULL;
  v_last JSONB;
  v_bal JSONB;
  v_held NUMERIC;
  v_floor NUMERIC[] := '{}';
BEGIN
  IF p_instances IS NULL OR jsonb_typeof(p_instances) <> 'array' OR jsonb_array_length(p_instances) = 0
     OR p_new_total IS NULL THEN
    RETURN p_instances;
  END IF;

  SELECT array_agg(e ORDER BY (e->>'seq')::int) INTO v_rows FROM jsonb_array_elements(p_instances) e;
  v_n := array_length(v_rows, 1);
  v_next := array_fill(NULL::numeric, ARRAY[v_n]);

  FOR v_i IN 1..v_n LOOP
    v_row := v_rows[v_i];
    v_amt := COALESCE(CASE WHEN jsonb_typeof(v_row->'amount_php') = 'number' THEN (v_row->>'amount_php')::numeric END, 0);
    v_old_sum := v_old_sum + v_amt;
    v_max_seq := CASE WHEN v_i = 1 THEN (v_row->>'seq')::int ELSE GREATEST(v_max_seq, (v_row->>'seq')::int) END;
    IF jsonb_typeof(v_row->'due_date') = 'string' AND (v_due IS NULL OR v_row->>'due_date' > v_due) THEN
      v_due := v_row->>'due_date';
    END IF;
    IF (v_row->>'seq')::int = ANY (v_settled) THEN
      v_paid := v_paid + v_amt;
      v_next[v_i] := v_amt;
    ELSE
      -- Only what is still open re-splits: the money already in it is set aside first.
      v_held := LEAST(GREATEST(v_amt, 0), COALESCE((p_held->>(v_row->>'seq'))::numeric, 0));
      v_paid := v_paid + v_held;
      v_floor := v_floor || v_held;
      v_unpaid := v_unpaid || v_i;
      v_w := v_w || (GREATEST(v_amt, 0) - v_held);
      v_wsum := v_wsum + (GREATEST(v_amt, 0) - v_held);
    END IF;
  END LOOP;

  -- Already adds up to the new price: nothing to re-plot (and nothing to keep).
  IF abs(v_old_sum - p_new_total) < 0.005 THEN
    RETURN p_instances;
  END IF;

  v_paid := round(v_paid, 2);
  v_remaining := round(p_new_total - v_paid, 2);

  IF COALESCE(array_length(v_unpaid, 1), 0) > 0 AND v_remaining > 0 THEN
    IF v_wsum <= 0 THEN
      v_w := array_fill(1::numeric, ARRAY[array_length(v_unpaid, 1)]);
      v_wsum := array_length(v_unpaid, 1);
    END IF;
    FOR v_k IN 1..array_length(v_unpaid, 1) LOOP
      IF v_k < array_length(v_unpaid, 1) THEN
        v_amt := round(v_remaining * v_w[v_k] / v_wsum);
        v_given := v_given + v_amt;
      ELSE
        v_amt := round(v_remaining - v_given, 2);
      END IF;
      v_amt := GREATEST(v_amt, 0) + v_floor[v_k];
      v_next[v_unpaid[v_k]] := CASE WHEN v_amt > 0 THEN v_amt ELSE NULL END;
    END LOOP;
  ELSIF COALESCE(array_length(v_unpaid, 1), 0) > 0 THEN
    -- Nothing is left to settle: a part-paid instalment asks for what it already holds, the rest go.
    FOR v_k IN 1..array_length(v_unpaid, 1) LOOP
      v_next[v_unpaid[v_k]] := NULLIF(v_floor[v_k], 0);
    END LOOP;
  END IF;

  FOR v_i IN 1..v_n LOOP
    v_row := v_rows[v_i];
    IF (v_row->>'seq')::int = ANY (v_settled) THEN
      v_out := v_out || jsonb_build_array(v_row);
      CONTINUE;
    END IF;
    IF v_next[v_i] IS NULL THEN
      CONTINUE; -- nothing left for this instalment to ask
    END IF;
    v_amt := trim_scale(v_next[v_i]);
    v_bps := CASE WHEN jsonb_typeof(v_row->'percent_bps') = 'number' THEN (v_row->>'percent_bps')::numeric END;
    IF v_row->>'amount_kind' = 'percent' AND v_bps IS NOT NULL
       AND abs(round(p_new_total * v_bps / 100) / 100 - v_amt) < 0.005 THEN
      v_out := v_out || jsonb_build_array(jsonb_set(v_row, '{amount_php}', to_jsonb(v_amt)));
    ELSE
      v_row := v_row || jsonb_build_object('amount_php', v_amt, 'amount_kind', 'fixed', 'percent_bps', NULL);
      IF jsonb_typeof(v_row->'authored') = 'object' THEN
        v_row := jsonb_set(v_row, '{authored}',
          (v_row->'authored') || jsonb_build_object('amount_kind', 'fixed', 'value', v_amt::text));
      END IF;
      v_out := v_out || jsonb_build_array(v_row);
    END IF;
  END LOOP;

  -- Everything was settled and the price went up: one new instalment for the rest.
  IF COALESCE(array_length(v_unpaid, 1), 0) = 0 AND v_remaining > 0 THEN
    v_last := v_rows[v_n];
    v_bal := jsonb_build_object(
      'seq', v_max_seq + 1,
      'label', 'Balance',
      'amount_php', trim_scale(v_remaining),
      'due_date', to_jsonb(v_due),
      'amount_kind', 'fixed',
      'percent_bps', NULL
    );
    -- ⟵ ADDED: when the last payment waits for the day, so does the new one, by the same rule, whatever date an earlier
    --   payment has. (A rule the hosts typed comes with `authored` below.)
    IF v_last->>'due_date' IS NULL AND COALESCE(v_last->'authored'->>'due_anchor', v_last->>'due_anchor') = 'before_event' THEN
      v_bal := v_bal || jsonb_build_object('due_date', NULL);
      IF v_last->>'due_anchor' = 'before_event' THEN
        v_bal := v_bal || jsonb_build_object('due_anchor', v_last->'due_anchor', 'due_offset_days', v_last->'due_offset_days');
      END IF;
    END IF;
    IF jsonb_typeof(v_last->'authored') = 'object' THEN
      v_bal := v_bal || jsonb_build_object('authored',
        (v_last->'authored') || jsonb_build_object('amount_kind', 'fixed', 'value', trim_scale(v_remaining)::text));
    END IF;
    v_out := v_out || jsonb_build_array(v_bal);
  END IF;

  RETURN v_out;
END;
$function$;

-- 5 · A Booked QR made without a date, scanned while only a month is known.
CREATE OR REPLACE FUNCTION public.vendor_claim_locked_qr(p_token text, p_event_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid        UUID := auth.uid();
  t            public.vendor_locked_qr_tokens%ROWTYPE;
  v_vendor     public.vendor_profiles%ROWTYPE;
  v_event_date DATE;
  v_ev_id      UUID;
  v_instances  JSONB;
  v_pool_id    UUID;
  v_acq        JSONB;
  v_cap        INT;
  v_card_cap   INT;
  v_existing   UUID;
  v_style      TEXT;
  v_seatless   INT := 0;
  v_was_date   DATE;
  v_was_prec   TEXT;
  v_was_end    DATE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('status', 'unauthenticated');
  END IF;

  SELECT * INTO t FROM public.vendor_locked_qr_tokens WHERE token = p_token;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;

  IF t.status = 'void' THEN
    RETURN jsonb_build_object('status', 'void');
  END IF;

  -- Idempotent re-scan by the same claimer -> report the existing lock, don't
  -- double-apply. A different user hitting a consumed token -> 'taken'.
  IF t.status = 'claimed' THEN
    IF t.claimed_by_user_id = v_uid THEN
      RETURN jsonb_build_object(
        'status', 'already_claimed',
        'event_id', t.claimed_event_id,
        'event_vendor_id', t.claimed_event_vendor_id
      );
    END IF;
    RETURN jsonb_build_object('status', 'taken');
  END IF;

  -- Ownership: the target event must be one the claimer is a COUPLE of (A6-71 review, 25 Nov). `current_event_ids`
  -- also answers a guest member, who could then claim a code onto the host's event, rewrite its date and book the
  -- supplier; the couple check is the one the seat step (e) already uses.
  IF p_event_id NOT IN (SELECT public.current_couple_event_ids()) THEN
    RETURN jsonb_build_object('status', 'not_your_event');
  END IF;

  -- ── (000) A PACKAGE KEEPS ITS PRICE. This step's row is the shop's own on the event, never a line inside a package; and
  -- where it is a package's main line, the code would write its own price over the package's. Nothing is written: the
  -- token stays pending.
  IF EXISTS (SELECT 1 FROM public.event_vendors
              WHERE event_id = p_event_id AND marketplace_vendor_id = t.vendor_profile_id
                AND package_role = 'anchor' AND archived_at IS NULL) THEN
    RETURN jsonb_build_object('status', 'package_here');
  END IF;

  -- ── (00) A FINISHED EVENT KEEPS ITS DATE (25 Dec 2026) ─────────────────────────────────────────────────────────────
  -- Step (d0) writes the code's date on the event. On an event that is over, that would move a day that has already
  -- happened, so a code for any other date is refused here, before anything is written: the token stays pending. Over is
  -- the product's one clock (`papic_event_is_done`: 06:00 at the venue on the morning after the last day, or the day
  -- closed by the hosts). An event dated only to a month or a year is over once that whole period has passed. The hosts
  -- can still change the date themselves, on their own page.
  IF t.event_date IS NOT NULL THEN
    SELECT event_date, event_date_precision, event_end_date INTO v_was_date, v_was_prec, v_was_end
      FROM public.events WHERE event_id = p_event_id;
    IF NOT (v_was_date IS NOT DISTINCT FROM t.event_date AND v_was_prec IS NOT DISTINCT FROM 'day')
       AND public.papic_event_is_done(p_event_id)
       AND (CASE v_was_prec
             WHEN 'year'  THEN date_trunc('year',  v_was_date) + interval '1 year'
             WHEN 'month' THEN date_trunc('month', v_was_date) + interval '1 month'
             ELSE '-infinity'::timestamp
           END) <= (now() AT TIME ZONE 'Asia/Manila') THEN
      RETURN jsonb_build_object('status', 'event_finished', 'event_date', v_was_date);
    END IF;
    -- An event of several days keeps its last day, so its first day cannot move past it: refused in plain words here,
    -- where step (d0) would otherwise break on the table's own rule (`events_end_date_after_start`).
    IF t.event_date > v_was_end THEN
      RETURN jsonb_build_object('status', 'after_last_day', 'event_end_date', v_was_end);
    END IF;
  END IF;

  -- ── (0) THE DATE IS DECIDED HERE, ONCE (A6-71 · LAUNCH L9; owner 25 Nov: "the first registered wins") ──────────
  -- Two booked QRs for one supplier date used to both book it: the date was checked only when a code was MADE, and the
  -- seat was taken in step (e), after the claim was written, degrading OPEN. Now, before anything is written, the claim
  -- counts the date under the same locks the seat and the yes take, and refuses a full date. A refused claim writes
  -- NOTHING (the token stays pending — the supplier still sees it, and can void it or move the couple to another date).
  --
  -- 🔒 LOCK ORDER — the house order, so no two paths wait on each other: the BOOKING row (this event's existing one
  -- with the shop, if any) → the CARD row (NO KEY) → the shop's one count lock (`lock_shop_day_counts`) → the
  -- SCHEDULE row (FOR UPDATE). vendor_agree_to_lock and set_booked_quantity take booking → card → shop;
  -- the seat step (e) takes shop → schedule. A second claim on the same date waits on the first lock it shares
  -- with the first claim, then counts again on a fresh statement and sees that claim's booking.
  --
  -- WHAT IS COUNTED — by the claimed card's own way of booking (owner ruling Add 37, 25 Nov; the seven styles of
  -- lib/availability-styles.ts) and its own number (`service_card_daily_limit` = the card's `daily_capacity`, extras
  -- bought earlier included; NULL for Always available):
  --   · AV-DAY, AV-ORDER — full when that date's bookings of the card reach its number (`service_card_bookings_on`);
  --   · AV-NIGHT        — full when no room is left that night: the same count against the same number (the rooms);
  --   · AV-PIECE        — full when the pieces asked for exceed the pieces left. A code carries no piece count, so it
  --                       asks for one, as the seat step counts a booking with none;
  --   · AV-HOUR, AV-TIME — never full by the DATE: only the claimed hours or slot can be taken, and a code carries
  --                       neither — the supplier's yes judges the slot;
  --   · AV-NONE         — never full by date;
  --   · no style set (or a code with no card), and a day/order/night card with no number — today's SHOP SCHEDULE: the
  --     schedule's own number (`daily_booking_capacity`) against the seats taken (`schedule_pool_taken_on`) PLUS this
  --     shop's booked bookings on that date for the same schedule that hold NO seat (a booking whose seat step
  --     degraded open — a blocked, held or approve-first day — still took the date); an unset card's own number is
  --     checked too, as the yes checks it today.
  -- An event that already holds this shop is not counted against itself.
  IF t.event_date IS NOT NULL THEN
    SELECT vendor_id INTO v_existing
      FROM public.event_vendors
     WHERE event_id = p_event_id AND marketplace_vendor_id = t.vendor_profile_id
       AND package_role IS NULL
     ORDER BY (archived_at IS NOT NULL), created_at, vendor_id
     LIMIT 1
       FOR UPDATE;

    IF t.vendor_service_id IS NOT NULL THEN
      SELECT vs.availability_style INTO v_style
        FROM public.vendor_services vs
       WHERE vs.vendor_service_id = t.vendor_service_id
         FOR NO KEY UPDATE;
      PERFORM public.lock_shop_day_counts(t.vendor_service_id);
      v_card_cap := NULLIF(public.service_card_daily_limit(t.vendor_service_id), 0);
    END IF;

    -- The card's own number: day, order, night, piece — and an unset card that has one.
    IF v_card_cap IS NOT NULL AND (v_style IS NULL OR v_style IN ('day', 'order', 'night', 'piece')) THEN
      IF public.service_card_bookings_on(t.vendor_service_id, t.event_date, v_existing) + 1 > v_card_cap THEN
        RETURN jsonb_build_object('status', 'date_full', 'event_date', t.event_date);
      END IF;
    END IF;

    -- Today's shop schedule: no style set, or a day/order/night card with no number of its own. A read-only lookup
    -- (resolve_schedule_pool may CREATE a schedule, and a refused claim writes nothing).
    IF v_style IS NULL OR (v_style IN ('day', 'order', 'night') AND v_card_cap IS NULL) THEN
      SELECT c.pool_id INTO v_pool_id
        FROM public.vendor_schedule_pool_categories c
       WHERE c.vendor_profile_id = t.vendor_profile_id AND c.category_key = t.category;
      IF v_pool_id IS NOT NULL THEN
        SELECT daily_booking_capacity INTO v_cap
          FROM public.vendor_schedule_pools
         WHERE pool_id = v_pool_id AND is_active
           FOR UPDATE;
        IF FOUND AND v_cap IS NOT NULL THEN
          v_seatless := (
            SELECT count(*)::int
              FROM public.event_vendors ev
              JOIN public.events e ON e.event_id = ev.event_id
              LEFT JOIN public.vendor_services vs ON vs.vendor_service_id = ev.service_id
             WHERE ev.marketplace_vendor_id = t.vendor_profile_id
               AND ev.status::text = ANY (public.booked_event_vendor_statuses())
               AND ev.archived_at IS NULL
               AND e.event_date = t.event_date
               AND 'day' = e.event_date_precision
               AND ev.vendor_id IS DISTINCT FROM v_existing
               AND vs.availability_style IS DISTINCT FROM 'none'
               AND vs.availability_style IS DISTINCT FROM 'piece'
               AND EXISTS (
                 SELECT 1 FROM public.vendor_schedule_pool_categories c
                  WHERE c.vendor_profile_id = t.vendor_profile_id
                    AND c.category_key = ev.category::text
                    AND c.pool_id = v_pool_id)
               AND NOT EXISTS (
                 SELECT 1 FROM public.vendor_schedule_pool_bookings pb
                  WHERE pb.event_vendor_id = ev.vendor_id AND pb.released_at IS NULL));
          IF public.schedule_pool_taken_on(v_pool_id, t.event_date, v_existing) + v_seatless + 1 > v_cap THEN
            RETURN jsonb_build_object('status', 'date_full', 'event_date', t.event_date);
          END IF;
        END IF;
      END IF;
    END IF;
  END IF;

  -- Race-safe single-use bind: only one caller can flip pending->claimed.
  UPDATE public.vendor_locked_qr_tokens
     SET status             = 'claimed',
         claimed_by_user_id = v_uid,
         claimed_event_id   = p_event_id,
         claimed_at         = NOW()
   WHERE token = p_token AND status = 'pending'
  RETURNING * INTO t;
  IF NOT FOUND THEN
    -- Someone else won the race between our read and this update.
    RETURN jsonb_build_object('status', 'taken');
  END IF;

  SELECT * INTO v_vendor
    FROM public.vendor_profiles WHERE vendor_profile_id = t.vendor_profile_id;

  -- (d0) Finalize the agreed wedding date (owner 2026-07). The precision moves
  --      with the date ('day'); date_status is left to sync_event_date_status_trg.
  --      /!\ STEP (e) DEPENDS ON THIS ONE — see 20271174880981.
  IF t.event_date IS NOT NULL THEN
    UPDATE public.events
       SET event_date           = t.event_date,
           event_date_precision = 'day',
           date_candidates      = NULL,
           date_window_start    = NULL,
           date_window_end      = NULL,
           date_mode            = NULL,
           updated_at           = NOW()
     WHERE event_id = p_event_id;
  END IF;

  -- (a) Lock the vendor onto the event (both shop columns stamped).
  SELECT vendor_id INTO v_ev_id
    FROM public.event_vendors
   WHERE event_id = p_event_id AND marketplace_vendor_id = t.vendor_profile_id
     AND package_role IS NULL
   ORDER BY (archived_at IS NOT NULL), created_at, vendor_id
   LIMIT 1;

  IF v_ev_id IS NULL THEN
    INSERT INTO public.event_vendors (
      event_id, marketplace_vendor_id, linked_vendor_profile_id, category, vendor_name,
      status, source, total_cost_php, notes, service_id
    ) VALUES (
      p_event_id, t.vendor_profile_id, t.vendor_profile_id, t.category::public.vendor_category, v_vendor.business_name,
      'deposit_paid', 'vendor_locked_qr', t.total_php, t.service_description, t.vendor_service_id
    )
    RETURNING vendor_id INTO v_ev_id;
  ELSE
    -- A lock is a change of STATUS, never a rewrite of how they found each
    -- other: COALESCE keeps the original source (owner rule 2026-08-09).
    UPDATE public.event_vendors
       SET status         = 'deposit_paid',
           source         = COALESCE(source, 'vendor_locked_qr'),
           linked_vendor_profile_id =
             COALESCE(linked_vendor_profile_id, t.vendor_profile_id),
           total_cost_php = COALESCE(t.total_php, total_cost_php),
           category       = t.category::public.vendor_category,
           notes          = COALESCE(t.service_description, notes),
           -- A6-71: the booking carries the code's card, so the card's daily count (step 0) sees it.
           service_id     = COALESCE(service_id, t.vendor_service_id)
     WHERE vendor_id = v_ev_id;
  END IF;

  -- (b) Freeze the payment plan from the schedule template.
  -- ⟵ CHANGED: a code without a date counts from the event's chosen day; a month is not a day to count from.
  SELECT public.known_event_day(event_date, event_date_precision) INTO v_event_date FROM public.events WHERE event_id = p_event_id;

  SELECT COALESCE(jsonb_agg(
           jsonb_build_object(
             'seq',         (item->>'seq')::INT,
             'label',       item->>'label',
             'amount_kind', COALESCE(item->>'amount_kind', 'fixed'),
             'amount_php',  CASE
               WHEN item->>'amount_kind' = 'percent'
                 THEN ROUND(COALESCE(t.total_php, 0) * (item->>'amount_value')::NUMERIC / 100.0, 2)
               ELSE ROUND((item->>'amount_value')::NUMERIC, 2)
             END,
             'due_date',    CASE
               WHEN NULLIF(item->>'due_date', '') IS NOT NULL
                 THEN item->>'due_date'
               WHEN item->>'due_anchor' = 'on_lock'
                 THEN to_char(CURRENT_DATE + COALESCE((item->>'due_offset_days')::INT, 0), 'YYYY-MM-DD')
               WHEN item->>'due_anchor' = 'before_event' AND v_event_date IS NOT NULL
                 THEN to_char(v_event_date - COALESCE((item->>'due_offset_days')::INT, 0), 'YYYY-MM-DD')
               ELSE NULL
             END
           )
           -- ⟵ ADDED: no day is chosen yet, so the payment keeps the rule its date will be counted by.
           || CASE WHEN v_event_date IS NULL AND item->>'due_anchor' = 'before_event' AND NULLIF(item->>'due_date', '') IS NULL
                   THEN jsonb_build_object('due_anchor', 'before_event', 'due_offset_days', COALESCE((item->>'due_offset_days')::INT, 0))
                   ELSE '{}'::jsonb END
           ORDER BY (item->>'seq')::INT
         ), '[]'::jsonb)
    INTO v_instances
    FROM jsonb_array_elements(t.schedule_json) AS item;

  INSERT INTO public.event_vendor_payment_plan (event_id, event_vendor_id, instances_json)
  VALUES (p_event_id, v_ev_id, v_instances)
  ON CONFLICT (event_id, event_vendor_id)
  DO UPDATE SET instances_json = EXCLUDED.instances_json, updated_at = NOW();

  -- (c) Record the downpayment already received off-platform.
  IF COALESCE(t.initial_paid_php, 0) > 0 THEN
    INSERT INTO public.event_vendor_payments (
      event_id, vendor_id, amount_php, method, reference, notes,
      schedule_instance_seq, vendor_confirmed_at, vendor_confirmed_by
    ) VALUES (
      p_event_id, v_ev_id, t.initial_paid_php, 'qr_lock', t.public_id,
      'Downpayment recorded from Locked QR',
      1, NOW(), t.created_by_user_id
    );
  END IF;

  -- (c2) THE QUOTATION THE CODE CARRIES (Supplier Build 2 lane E; DECISION_LOG
  --      2026-11-03 "A BOOKED QR CARRIES THE WHOLE PURCHASE"). The token's lines
  --      are copied as stored — never computed, never priced here — into ONE
  --      accepted quote for this event × shop. A code without lines (issued
  --      before #34) writes nothing. The shop's earlier live quotes on this
  --      event are retired first, so exactly one accepted quote states the deal.
  --      `locked_qr_token_id` is UNIQUE: a re-run writes no second copy.
  IF t.quote_line_items IS NOT NULL
     AND jsonb_typeof(t.quote_line_items) = 'array'
     AND jsonb_array_length(t.quote_line_items) > 0
     AND t.total_php IS NOT NULL THEN
    UPDATE public.vendor_proposals
       SET status = 'superseded', updated_at = NOW()
     WHERE event_id = p_event_id
       AND vendor_profile_id = t.vendor_profile_id
       AND status IN ('sent', 'viewed', 'accepted')
       AND locked_qr_token_id IS DISTINCT FROM t.id;

    INSERT INTO public.vendor_proposals (
      vendor_profile_id, event_id, title, line_items, total_centavos,
      status, sent_at, resolved_at, resolved_by_user_id, locked_qr_token_id
    ) VALUES (
      t.vendor_profile_id, p_event_id,
      left(COALESCE(NULLIF(btrim(t.service_description), ''), 'Booked QR'), 160),
      t.quote_line_items, ROUND(t.total_php * 100)::BIGINT,
      'accepted', NOW(), NOW(), v_uid, t.id
    )
    ON CONFLICT (locked_qr_token_id) WHERE locked_qr_token_id IS NOT NULL DO NOTHING;
  END IF;

  -- (d) Backfill the resolved booking onto the token for the audit trail.
  UPDATE public.vendor_locked_qr_tokens
     SET claimed_event_vendor_id = v_ev_id
   WHERE id = t.id;

  -- (e) Reserve the date on the vendor's schedule. THE ONE RULE HERE: this
  --     step may never refuse the claim — the money has already moved. The
  --     EXCEPTION block opens a subtransaction so an error rolls back the
  --     reservation and NOTHING ELSE.
  BEGIN
    v_pool_id := public.resolve_schedule_pool(t.vendor_profile_id, t.category);
    IF v_pool_id IS NOT NULL THEN
      v_acq := public.acquire_schedule_pools(p_event_id, v_ev_id, ARRAY[v_pool_id]);
      IF COALESCE(v_acq->>'status', 'error') <> 'ok' THEN
        RAISE WARNING '[locked-qr] schedule NOT reserved (degrading open): status=% event_vendor_id=% pool_id=% event_id=%',
          COALESCE(v_acq->>'status', 'error'), v_ev_id, v_pool_id, p_event_id;
      END IF;
    ELSE
      RAISE WARNING '[locked-qr] no schedule pool for category % on vendor % — booking holds no date (degrading open): event_vendor_id=%',
        t.category, t.vendor_profile_id, v_ev_id;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[locked-qr] schedule reservation errored (degrading open): % — event_vendor_id=% event_id=%',
      SQLERRM, v_ev_id, p_event_id;
  END;

  RETURN jsonb_build_object(
    'status', 'ok',
    'event_id', p_event_id,
    'event_vendor_id', v_ev_id
  );
END;
$function$;

COMMIT;
