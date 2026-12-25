/*
  A GUEST RISE RE-PLOTS THE SAVED PLAN (24 Dec 2026)

  A booked per-guest quote rises with the guest list. `quote_follow_guest_count` moved the quote, the quote's own
  schedule and the booking's total, and left the payment plan saved at booking at the old price: total ₱44,000, plan
  ₱7,000 + ₱28,000. The couple's Payment plan, their "next payment", and the supplier's payday and "to come in" read
  that plan, so both sides were short by the rise.

  Now each booking whose total this function moves has its saved plan follow the QUOTE'S OWN schedule:
    · the plan has the quote's rows → the rise lands on the row the quote put it on, or on the new Final balance the
      quote added, so the two read the same row for row;
    · it has another shape (estimated, edited by hand, another number of rows) → the last unpaid instalment;
    · every instalment is paid → one new Final balance, 14 days before the event, as the quote does.
  A paid instalment keeps its amount, no instalment asks less than it holds, the plan adds up to the agreed total
  (accepted changes included), and the plan it replaced is kept in `replot_history` (source 'price').

  An accepted change keeps its own split: `plan_replot_for_booking` is not touched.
  Nothing else in the body moves: which quotes follow, when they rise, the new total, the quote's schedule, the chat line.
  The Setnayan fee reads the booking's total and its payments, never the plan.
  No row is changed when this lands: a booking already out of step is corrected the next time its price moves.

  Built from the latest body: 20271395100597.
  Guard: apps/web/tests/db/a-guest-rise-re-plots-the-saved-plan.db.test.ts
*/

-- 1 · the saved plan after the guest list moved its quote. Pure.
CREATE OR REPLACE FUNCTION public.plan_instances_follow_quote(
  p_instances JSONB, p_covered INTEGER[], p_held JSONB, p_total NUMERIC,
  p_quote_before JSONB, p_quote_after JSONB, p_event_date DATE)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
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
    IF jsonb_typeof(v_last->'authored') = 'object' THEN
      v_row := v_row || jsonb_build_object('authored', (v_last->'authored') || jsonb_build_object(
        'amount_kind', 'fixed', 'value', trim_scale(v_diff)::TEXT, 'due_anchor', 'before_event', 'due_offset_days', v_offset::TEXT));
    END IF;
    v_out := v_out || jsonb_build_array(v_row);
  END IF;
  RETURN v_out;
END;
$function$;
REVOKE ALL ON FUNCTION public.plan_instances_follow_quote(JSONB, INTEGER[], JSONB, NUMERIC, JSONB, JSONB, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_instances_follow_quote(JSONB, INTEGER[], JSONB, NUMERIC, JSONB, JSONB, DATE) TO service_role;
COMMENT ON FUNCTION public.plan_instances_follow_quote(JSONB, INTEGER[], JSONB, NUMERIC, JSONB, JSONB, DATE) IS
  'A booking''s saved plan after the guest list moved its quote: the rise on the row the quote put it on, else the last unpaid row, else a new Final balance. Paid rows verbatim, no open row under what it holds, the sum = p_total.';

-- 2 · one booking's saved plan. Reads the total, the changes and the money exactly as `plan_replot_for_booking` does.
CREATE OR REPLACE FUNCTION public.plan_follow_quote_for_booking(p_event_vendor_id UUID, p_quote_before JSONB, p_quote_after JSONB)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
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
         e.event_date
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
REVOKE ALL ON FUNCTION public.plan_follow_quote_for_booking(UUID, JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_follow_quote_for_booking(UUID, JSONB, JSONB) TO service_role;
COMMENT ON FUNCTION public.plan_follow_quote_for_booking(UUID, JSONB, JSONB) IS
  'After the guest list moved an accepted quote: this booking''s saved plan follows it (plan_instances_follow_quote), with its line in replot_history. Called by quote_follow_guest_count only; an accepted change keeps plan_replot_for_booking.';

-- 3 · the guest list moves the quote, the booking's total, and now the saved plan
CREATE OR REPLACE FUNCTION public.quote_follow_guest_count(p_event_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  r          RECORD;
  v_ev       UUID;
  v_locked   BOOLEAN;
  v_booked   BOOLEAN;
  v_count    INTEGER;
  v_min      INTEGER;
  v_prior    INTEGER;
  v_sent_pax INTEGER;
  v_billed   INTEGER;
  v_lines    JSONB;
  v_delta    BIGINT;
  v_sched    JSONB;
  v_inst     JSONB;
  v_paid     INTEGER[];
  v_held     JSONB;
  v_paid_c   BIGINT;
  v_cap      BIGINT;
  v_left     BIGINT;
  v_take     BIGINT;
  v_amt      BIGINT;
  v_el       JSONB;
  v_auto     INTEGER;
  v_new_tot  BIGINT;
  v_moved    INTEGER := 0;
  v_moved_ev UUID;
BEGIN
  IF p_event_id IS NULL THEN
    RETURN 0;
  END IF;

  FOR r IN
    SELECT vp.proposal_id, vp.vendor_profile_id, vp.status, vp.line_items, vp.total_centavos,
           vp.payment_schedule, COALESCE(vp.merge_snapshot, '{}'::jsonb) AS snap,
           COALESCE(vp.changes_locked, FALSE) AS locked
      FROM public.vendor_proposals vp
     WHERE vp.event_id = p_event_id
       AND vp.status IN ('sent', 'viewed', 'accepted')
       AND public.quote_follows_guest_list(vp.line_items)
     ORDER BY vp.created_at
       FOR UPDATE
  LOOP
    -- ⟵ PIECE 2: a FINISHED job (its anchor booking is delivered or complete) is never repriced — not its lines, not
    -- its total, not its Final installment, no chat line. `vendor_requote_blocker` calls these 'deal_locked' too, so
    -- the skip must be its own test, judged on the same anchor rows the blocker reads.
    IF EXISTS (
      SELECT 1
        FROM public.event_vendors ev
       WHERE ev.event_id = p_event_id
         AND ev.marketplace_vendor_id = r.vendor_profile_id
         AND ev.archived_at IS NULL
         AND (ev.package_role IS NULL OR ev.package_role = 'anchor')
         AND ev.status IN ('delivered', 'complete')
    ) THEN
      CONTINUE;
    END IF;

    -- ⟵ PIECE 2 (owner 2026-11-12): a BOOKED deal follows the guest list too — but like a supplier-locked quote: it
    -- RISES and never falls (the booking is the supplier's yes on that price). Its rise re-derives the booking fee,
    -- and since 20271340632149 that top-up is HELD until the event day — the reason this used to skip booked deals.
    v_booked := public.vendor_requote_blocker(p_event_id, r.vendor_profile_id) IS NOT DISTINCT FROM 'deal_locked';

    SELECT ev.vendor_id INTO v_ev
      FROM public.event_vendors ev
     WHERE ev.event_id = p_event_id
       AND ev.marketplace_vendor_id = r.vendor_profile_id
       AND ev.archived_at IS NULL
       AND (ev.package_role IS NULL OR ev.package_role = 'anchor')
     ORDER BY public.event_vendor_counts_per_head(ev.vendor_id) DESC, ev.created_at
     LIMIT 1;

    v_locked   := r.locked OR v_booked;   -- ⟵ PIECE 2
    v_count    := public.quote_guest_count(p_event_id, v_ev);
    v_min      := CASE WHEN jsonb_typeof(r.snap -> 'min_pax') = 'number' THEN GREATEST(0, floor((r.snap ->> 'min_pax')::NUMERIC)::INT) ELSE 0 END;
    v_prior    := CASE WHEN jsonb_typeof(r.snap -> 'billed_pax') = 'number' THEN GREATEST(0, floor((r.snap ->> 'billed_pax')::NUMERIC)::INT) ELSE 0 END;
    v_sent_pax := CASE WHEN jsonb_typeof(r.snap -> 'sent_billed_pax') = 'number' THEN GREATEST(0, floor((r.snap ->> 'sent_billed_pax')::NUMERIC)::INT) ELSE v_prior END;
    -- Unlocked: floored at what was SENT (so it can fall back to it). Locked: floored at what it bills now (never falls).
    v_billed   := GREATEST(v_count, v_min, CASE WHEN v_locked THEN v_prior ELSE v_sent_pax END);

    SELECT f.lines, f.delta INTO v_lines, v_delta FROM public.quote_follow_lines(r.line_items, v_billed, NOT v_locked) f;
    IF v_delta = 0 THEN
      CONTINUE;
    END IF;

    -- What has been paid on this shop's bookings of the event (rows and money).
    SELECT COALESCE(array_agg(m.seq) FILTER (WHERE m.covered), '{}'), COALESCE(jsonb_object_agg(m.seq::text, m.held_centavos), '{}'::jsonb)
      INTO v_paid, v_held
      FROM public.quote_plan_money(p_event_id, r.vendor_profile_id, r.payment_schedule -> 'installments', FALSE) m;
    SELECT COALESCE(round(SUM(p.amount_php) * 100), 0)::BIGINT
      INTO v_paid_c
      FROM public.event_vendor_payments p
      JOIN public.event_vendors ev ON ev.vendor_id = p.vendor_id
     WHERE ev.event_id = p_event_id
       AND ev.marketplace_vendor_id = r.vendor_profile_id
       AND p.payment_refused_at IS NULL
       AND NOT (p.is_deposit_record AND p.vendor_confirmed_at IS NULL AND ev.deposit_declined_at IS NOT NULL);

    v_sched := r.payment_schedule;

    IF v_delta < 0 THEN
      -- The cap: what is still to be settled — never below what is paid, and (with a plan) only the unpaid auto rows.
      v_cap := GREATEST(0, r.total_centavos - v_paid_c);
      IF jsonb_typeof(v_sched -> 'installments') = 'array' AND jsonb_array_length(v_sched -> 'installments') > 0 THEN
        v_cap := LEAST(v_cap, COALESCE((
          SELECT SUM(GREATEST(0, COALESCE((x.i ->> 'amount_centavos')::BIGINT, 0) - COALESCE((v_held ->> (x.i ->> 'seq'))::BIGINT, 0)))
            FROM jsonb_array_elements(v_sched -> 'installments') x(i)
           WHERE COALESCE((x.i ->> 'is_auto_balance')::BOOLEAN, FALSE)
             AND NOT ((x.i ->> 'seq')::INT = ANY (v_paid))), 0));
      END IF;
      -- Too big a drop → fall only as far as whole guests fit under the cap.
      WHILE -v_delta > v_cap AND v_billed < GREATEST(v_prior, v_billed) LOOP
        v_billed := v_billed + 1;
        SELECT f.lines, f.delta INTO v_lines, v_delta FROM public.quote_follow_lines(r.line_items, v_billed, TRUE) f;
      END LOOP;
      IF v_delta >= 0 OR -v_delta > v_cap THEN
        CONTINUE; -- nothing unsettled to take it from: the price stays
      END IF;
    END IF;

    v_new_tot := r.total_centavos + v_delta;

    IF jsonb_typeof(v_sched -> 'installments') = 'array'
       AND jsonb_array_length(v_sched -> 'installments') > 0 THEN
      IF v_delta > 0 THEN
        -- The rise lands on the latest unpaid auto Final balance (or a new one) — shipped, unchanged.
        SELECT (x.i ->> 'seq')::INT INTO v_auto
          FROM jsonb_array_elements(v_sched -> 'installments') x(i)
         WHERE COALESCE((x.i ->> 'is_auto_balance')::BOOLEAN, FALSE)
           AND NOT ((x.i ->> 'seq')::INT = ANY (v_paid))
         ORDER BY (x.i ->> 'seq')::INT DESC
         LIMIT 1;

        IF v_auto IS NOT NULL THEN
          SELECT jsonb_agg(
                   CASE WHEN (x.i ->> 'seq')::INT = v_auto
                        THEN x.i || jsonb_build_object(
                               'amount_centavos', COALESCE((x.i ->> 'amount_centavos')::BIGINT, 0) + v_delta,
                               'raw_centavos', COALESCE((x.i ->> 'raw_centavos')::BIGINT, 0) + v_delta)
                        ELSE x.i END
                   ORDER BY x.n)
            INTO v_inst
            FROM jsonb_array_elements(v_sched -> 'installments') WITH ORDINALITY x(i, n);
        ELSE
          v_inst := (v_sched -> 'installments') || jsonb_build_array(jsonb_build_object(
            'seq', (SELECT COALESCE(MAX((x.i ->> 'seq')::INT), -1) + 1 FROM jsonb_array_elements(v_sched -> 'installments') x(i)),
            'label', 'Final balance',
            'kind', 'auto',
            'amount_centavos', v_delta,
            'raw_centavos', v_delta,
            'percent_bps', NULL,
            'due', 'before_event',
            'offset_days', 14,
            'is_downpayment', FALSE,
            'is_auto_balance', TRUE,
            'credit_applied_centavos', 0));
        END IF;
      ELSE
        -- The drop comes off the unpaid auto rows, latest first; one reaching ₱0 leaves the plan. Paid rows untouched.
        v_left := -v_delta;
        v_inst := '[]'::jsonb;
        FOR v_el IN
          SELECT x.i
            FROM jsonb_array_elements(v_sched -> 'installments') WITH ORDINALITY x(i, n)
           ORDER BY x.n DESC
        LOOP
          IF v_left > 0
             AND COALESCE((v_el ->> 'is_auto_balance')::BOOLEAN, FALSE)
             AND NOT ((v_el ->> 'seq')::INT = ANY (v_paid)) THEN
            v_amt  := GREATEST(0, COALESCE((v_el ->> 'amount_centavos')::BIGINT, 0));
            v_take := LEAST(v_left, GREATEST(0, v_amt - COALESCE((v_held ->> (v_el ->> 'seq'))::BIGINT, 0))); -- never under what it holds
            v_left := v_left - v_take;
            IF v_amt - v_take = 0 THEN
              CONTINUE; -- settled to nothing: the row goes
            END IF;
            v_el := v_el || jsonb_build_object(
              'amount_centavos', v_amt - v_take,
              'raw_centavos', GREATEST(0, COALESCE((v_el ->> 'raw_centavos')::BIGINT, 0) - v_take));
          END IF;
          v_inst := jsonb_build_array(v_el) || v_inst;
        END LOOP;
      END IF;

      v_sched := v_sched || jsonb_build_object(
        'installments', v_inst,
        'base_centavos', COALESCE((v_sched ->> 'base_centavos')::BIGINT, r.total_centavos) + v_delta,
        'total_centavos', COALESCE((v_sched ->> 'total_centavos')::BIGINT, r.total_centavos) + v_delta);
    END IF;

    UPDATE public.vendor_proposals
       SET line_items       = v_lines,
           total_centavos   = v_new_tot,
           payment_schedule = v_sched,
           merge_snapshot   = r.snap || jsonb_build_object(
             'billed_pax', v_billed,
             'sent_billed_pax', v_sent_pax,
             'sent_total_centavos', COALESCE((r.snap ->> 'sent_total_centavos')::BIGINT, r.total_centavos),
             'pax_followed_at', now()),
           updated_at       = now()
     WHERE proposal_id = r.proposal_id;

    IF r.status = 'accepted' THEN
      -- ⟵ THE SAVED PLAN FOLLOWS (24 Dec 2026): every booking whose total moved has its saved plan follow it.
      FOR v_moved_ev IN
        UPDATE public.event_vendors ev
           SET total_cost_php    = v_new_tot::NUMERIC / 100.0,
               pax_quote_base    = v_billed,
               pax_surcharge_php = 0,
               updated_at        = now()
         WHERE ev.event_id = p_event_id
           AND ev.marketplace_vendor_id = r.vendor_profile_id
           AND ev.archived_at IS NULL
           AND ev.package_role IS NULL
           -- ⟵ PIECE 2: a booked row (contracted · deposit_paid) follows too; a delivered or complete job never moves.
           AND ev.status NOT IN ('delivered', 'complete')
        RETURNING ev.vendor_id
      LOOP
        -- Row for row with the quote's own schedule. Its own fence, so a fault here never undoes the price.
        BEGIN
          PERFORM public.plan_follow_quote_for_booking(v_moved_ev, r.payment_schedule -> 'installments', v_sched -> 'installments');
        EXCEPTION WHEN OTHERS THEN
          RAISE WARNING 'plan_follow_quote_for_booking failed for event_vendor % (quote follow): %', v_moved_ev, SQLERRM;
        END;
      END LOOP;
    END IF;

    IF v_delta > 0 THEN
      PERFORM public.chat_record_post_line(
        p_event_id, r.vendor_profile_id,
        public.quote_rise_words(v_billed, v_delta),
        'Quote rose to ' || to_char(v_billed, 'FM999,999,990') || ' pax');
    ELSE
      PERFORM public.chat_record_post_line(
        p_event_id, r.vendor_profile_id,
        public.quote_fall_words(v_billed, -v_delta),
        'Quote fell to ' || to_char(v_billed, 'FM999,999,990') || ' pax');
    END IF;
    v_moved := v_moved + 1;
  END LOOP;

  -- ⟵ CLAIMED PER GUEST (20271343652941): a supplier the couple added and priced per guest, now a claimed shop with
  -- no standing quote of its own, follows the same per-service count. Its own fault fence: a fault there never
  -- undoes the quotes moved above, and never refuses the couple's guest-list write.
  BEGIN
    v_moved := v_moved + public.quote_follow_claimed_per_guest(p_event_id);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'quote_follow_claimed_per_guest event %: % %', p_event_id, SQLSTATE, SQLERRM;
  END;
  RETURN v_moved;
END;
$function$;
REVOKE ALL ON FUNCTION public.quote_follow_guest_count(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quote_follow_guest_count(UUID) TO service_role;
