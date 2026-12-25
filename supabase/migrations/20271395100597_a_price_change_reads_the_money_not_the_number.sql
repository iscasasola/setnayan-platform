/*
  A PRICE CHANGE READS THE MONEY, NOT THE NUMBER (24 Dec 2026)

  A first payment made on an accepted quote names no instalment. The four functions that re-split a plan when the price
  moves knew a paid instalment by that name alone, so:
    · confirmed money that names none was read as nothing: ₱7,000 of a ₱7,000 / ₱28,000 plan, price up to ₱45,000, and
      the paid first payment became ₱9,000 — ₱2,000 more asked for an instalment already paid;
    · a part payment that names one froze the whole of it: ₱3,000 of ₱7,000, price down to ₱5,000, and the plan still
      asked ₱7,000;
    · a first payment refused on the BOOKING (its row never carries the refusal) still counted.

  They now read the shared fold (`settle_plan_installments`, 20271394938812). One rule:
    · an instalment the money covers keeps its amount;
    · a part-paid one may move, never under what it already holds;
    · only what is still open re-splits, so the plan adds up to the price, and nothing confirmed is asked for again.
  With no payment at all every answer is what it was. No price, fee or payment row is written here that was not before.

    plan_replot_for_booking   confirmed + logged money, as before    app twin: lib/plan-replot.ts
    change_ask_paid_seqs      confirmed money, as before             app twin: lib/chat-cards.ts (+ change_ask_write_version)
    apply_dropped_offer       confirmed money, as before             app twin: lib/offer-drop.ts
    quote_follow_guest_count  confirmed + logged money, as before    app twin: lib/quote-pax-follow.ts

  Works with the app that is live when this lands: every function a page calls keeps its name and arguments. An older
  page can only be refused an offer it priced by the old rule ("a paid payment never changes"), never written wrong.

  Built from the latest bodies: 20271297090101 · 20271340018194 · 20271339379038 · 20271343652941.
  Guard: apps/web/tests/db/a-price-change-reads-the-money.db.test.ts
*/

-- 1 · a quote's plan, by the money the couple has paid this shop on this event
CREATE OR REPLACE FUNCTION public.quote_plan_money(
  p_event_id UUID, p_vendor_profile_id UUID, p_installments JSONB, p_confirmed_only BOOLEAN)
RETURNS TABLE (seq INTEGER, covered BOOLEAN, held_centavos BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT s.seq, s.state <> 'due', round((s.received_php + s.pending_php) * 100)::BIGINT
    FROM public.settle_plan_installments(
      (SELECT jsonb_agg(jsonb_build_object('seq', (e->>'seq')::INTEGER, 'amount_php', (e->>'amount_centavos')::NUMERIC / 100))
         FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_installments) = 'array' THEN p_installments ELSE '[]'::jsonb END) e),
      -- A payment as the app reads it (`planPaymentOf`, lib/plan-payments.ts).
      (SELECT jsonb_agg(jsonb_build_object(
                'seq', p.schedule_instance_seq,
                'amount', COALESCE(p.amount_php, 0),
                'confirmed', p.vendor_confirmed_at IS NOT NULL,
                'refused', p.payment_refused_at IS NOT NULL
                           OR (p.is_deposit_record AND p.vendor_confirmed_at IS NULL AND ev.deposit_declined_at IS NOT NULL)))
         FROM public.event_vendor_payments p
         JOIN public.event_vendors ev ON ev.vendor_id = p.vendor_id
        WHERE ev.event_id = p_event_id
          AND ev.marketplace_vendor_id = p_vendor_profile_id
          AND (p.vendor_confirmed_at IS NOT NULL OR NOT p_confirmed_only))
    ) s;
$function$;
REVOKE ALL ON FUNCTION public.quote_plan_money(UUID, UUID, JSONB, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.quote_plan_money(UUID, UUID, JSONB, BOOLEAN) TO service_role;
COMMENT ON FUNCTION public.quote_plan_money(UUID, UUID, JSONB, BOOLEAN) IS
  'Each row of a quote''s plan: does the money cover it, and how much it holds. The one reading the counter, the offer and the guest-list follow share; app twin quotePlanMoney (lib/plan-payments.ts).';

-- 2 · the booked plan's split (one argument more; the old shape goes, so a call can never be ambiguous)
DROP FUNCTION IF EXISTS public.plan_replot_instances(JSONB, INT[], NUMERIC);
CREATE OR REPLACE FUNCTION public.plan_replot_instances(
  p_instances JSONB,
  p_settled INT[],
  p_new_total NUMERIC,
  -- What a part-paid instalment already holds, in pesos, by seq: it never goes under this.
  p_held JSONB DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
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
    IF jsonb_typeof(v_last->'authored') = 'object' THEN
      v_bal := v_bal || jsonb_build_object('authored',
        (v_last->'authored') || jsonb_build_object('amount_kind', 'fixed', 'value', trim_scale(v_remaining)::text));
    END IF;
    v_out := v_out || jsonb_build_array(v_bal);
  END IF;

  RETURN v_out;
END;
$function$;
REVOKE ALL ON FUNCTION public.plan_replot_instances(JSONB, INT[], NUMERIC, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_replot_instances(JSONB, INT[], NUMERIC, JSONB) TO service_role;

CREATE OR REPLACE FUNCTION public.plan_replot_for_booking(p_event_vendor_id uuid, p_source text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_plan RECORD;
  v_head NUMERIC;
  v_changes NUMERIC;
  v_total NUMERIC;
  v_settled INT[];
  v_held JSONB;
  v_old_sum NUMERIC;
  v_new JSONB;
BEGIN
  SELECT plan_id, instances_json, cleared_at
    INTO v_plan
    FROM public.event_vendor_payment_plan
   WHERE event_vendor_id = p_event_vendor_id
   FOR UPDATE;
  IF NOT FOUND THEN RETURN 'no_plan'; END IF;
  IF v_plan.cleared_at IS NOT NULL THEN RETURN 'cleared'; END IF;
  IF jsonb_typeof(v_plan.instances_json) <> 'array' OR jsonb_array_length(v_plan.instances_json) = 0 THEN
    RETURN 'empty';
  END IF;

  -- The agreed total NOW — the headline plus the accepted change lines (lib/agreed-total-and-its-changes.ts).
  SELECT total_cost_php INTO v_head FROM public.event_vendors WHERE vendor_id = p_event_vendor_id;
  SELECT COALESCE(SUM(amount_php), 0) INTO v_changes
    FROM public.event_vendor_line_items
   WHERE vendor_id = p_event_vendor_id AND is_change_delta;
  IF v_head IS NULL AND v_changes = 0 THEN RETURN 'unpriced'; END IF;
  v_total := COALESCE(v_head, 0) + v_changes;
  IF v_total <= 0 THEN RETURN 'unpriced'; END IF;

  -- Settled = the money covers it, confirmed or logged and not refused, named or not (`plan_settlement`).
  SELECT COALESCE(array_agg(s.seq) FILTER (WHERE s.state <> 'due'), '{}'),
         COALESCE(jsonb_object_agg(s.seq::text, s.received_php + s.pending_php) FILTER (WHERE s.received_php + s.pending_php > 0), '{}'::jsonb)
    INTO v_settled, v_held
    FROM public.plan_settlement(p_event_vendor_id) s;

  v_new := public.plan_replot_instances(v_plan.instances_json, v_settled, v_total, v_held);
  IF v_new IS NOT DISTINCT FROM v_plan.instances_json THEN RETURN 'unchanged'; END IF;

  SELECT COALESCE(SUM(CASE WHEN jsonb_typeof(e->'amount_php') = 'number' THEN (e->>'amount_php')::numeric END), 0)
    INTO v_old_sum
    FROM jsonb_array_elements(v_plan.instances_json) e;

  UPDATE public.event_vendor_payment_plan
     SET instances_json = v_new,
         replot_history = replot_history || jsonb_build_array(jsonb_build_object(
           'at', now(),
           'from_php', trim_scale(v_old_sum),
           'to_php', trim_scale(v_total),
           'source', p_source,
           'instances', v_plan.instances_json
         )),
         updated_at = now()
   WHERE plan_id = v_plan.plan_id;
  RETURN 'replotted';
END;
$function$;
REVOKE ALL ON FUNCTION public.plan_replot_for_booking(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.plan_replot_for_booking(UUID, TEXT) TO service_role;

-- 3 · a counter's split
DROP FUNCTION IF EXISTS public.change_ask_resplit(JSONB, BIGINT, INTEGER[]);
CREATE OR REPLACE FUNCTION public.change_ask_resplit(p_installments jsonb, p_new_total bigint, p_paid_seqs integer[], p_held jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_rows   JSONB := COALESCE(p_installments, '[]'::jsonb);
  v_sum    BIGINT;
  v_delta  BIGINT;
  v_need   BIGINT;
  v_take   BIGINT;
  v_amt    BIGINT;
  v_idx    INTEGER;
  v_target INTEGER;
  v_max    INTEGER;
  v_open   BIGINT;
  r        RECORD;
BEGIN
  IF jsonb_typeof(v_rows) <> 'array' THEN
    v_rows := '[]'::jsonb;
  END IF;
  -- Rows in seq order (the payments reference schedule_instance_seq, so seqs are never renumbered).
  SELECT COALESCE(jsonb_agg(e ORDER BY (e ->> 'seq')::INTEGER), '[]'::jsonb) INTO v_rows FROM jsonb_array_elements(v_rows) e;
  SELECT COALESCE(SUM((e ->> 'amount_centavos')::BIGINT), 0), COALESCE(MAX((e ->> 'seq')::INTEGER), -1)
    INTO v_sum, v_max FROM jsonb_array_elements(v_rows) e;
  v_delta := GREATEST(0, p_new_total) - v_sum;

  IF v_delta > 0 THEN
    -- A rise lands on the unpaid Final balance; else on the latest unpaid row; else a new Final balance row.
    SELECT o - 1 INTO v_target
      FROM jsonb_array_elements(v_rows) WITH ORDINALITY AS t(e, o)
     WHERE NOT ((e ->> 'seq')::INTEGER = ANY (COALESCE(p_paid_seqs, '{}')))
     ORDER BY COALESCE((e ->> 'is_auto_balance')::BOOLEAN, FALSE) DESC, (e ->> 'seq')::INTEGER DESC
     LIMIT 1;
    IF v_target IS NULL THEN
      v_rows := v_rows || jsonb_build_array(jsonb_build_object(
        'seq', v_max + 1, 'label', 'Final balance', 'kind', 'auto', 'amount_centavos', v_delta, 'raw_centavos', v_delta,
        'percent_bps', NULL, 'due', 'before_event', 'offset_days', 7, 'is_downpayment', v_max < 0,
        'is_auto_balance', TRUE, 'credit_applied_centavos', 0));
    ELSE
      v_amt := (v_rows -> v_target ->> 'amount_centavos')::BIGINT + v_delta;
      v_rows := jsonb_set(jsonb_set(v_rows, ARRAY[v_target::TEXT, 'amount_centavos'], to_jsonb(v_amt)),
                          ARRAY[v_target::TEXT, 'raw_centavos'],
                          to_jsonb(COALESCE((v_rows -> v_target ->> 'raw_centavos')::BIGINT, v_amt - v_delta) + v_delta));
    END IF;
    RETURN jsonb_build_object('installments', v_rows, 'owed_back_centavos', 0);
  END IF;

  -- A drop comes off unpaid rows only: the Final balance first, then the latest unpaid rows. Never below zero.
  v_need := -v_delta;
  FOR r IN
    SELECT o - 1 AS idx
      FROM jsonb_array_elements(v_rows) WITH ORDINALITY AS t(e, o)
     WHERE NOT ((e ->> 'seq')::INTEGER = ANY (COALESCE(p_paid_seqs, '{}')))
     ORDER BY COALESCE((e ->> 'is_auto_balance')::BOOLEAN, FALSE) DESC, (e ->> 'seq')::INTEGER DESC
  LOOP
    EXIT WHEN v_need <= 0;
    v_idx := r.idx;
    v_amt := GREATEST(0, (v_rows -> v_idx ->> 'amount_centavos')::BIGINT);
    -- Never under what a part-paid row already holds.
    v_open := GREATEST(0, v_amt - COALESCE((p_held ->> (v_rows -> v_idx ->> 'seq'))::BIGINT, 0));
    v_take := LEAST(v_open, v_need);
    v_rows := jsonb_set(jsonb_set(v_rows, ARRAY[v_idx::TEXT, 'amount_centavos'], to_jsonb(v_amt - v_take)),
                        ARRAY[v_idx::TEXT, 'raw_centavos'],
                        to_jsonb(GREATEST(0, COALESCE((v_rows -> v_idx ->> 'raw_centavos')::BIGINT, v_amt) - v_take)));
    v_need := v_need - v_take;
  END LOOP;
  -- 💸 What is left is more than what is still to be settled: it is money OWED BACK, never a negative row.
  RETURN jsonb_build_object('installments', v_rows, 'owed_back_centavos', GREATEST(0, v_need));
END;
$function$;
REVOKE ALL ON FUNCTION public.change_ask_resplit(JSONB, BIGINT, INTEGER[], JSONB) FROM PUBLIC, anon, authenticated;

-- 4 · the paid rows of the live quote
CREATE OR REPLACE FUNCTION public.change_ask_paid_seqs(p_event_id uuid, p_vendor_profile_id uuid)
 RETURNS integer[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(array_agg(m.seq ORDER BY m.seq), '{}')
    FROM (SELECT vp.payment_schedule
            FROM public.vendor_proposals vp
           WHERE vp.event_id = p_event_id AND vp.vendor_profile_id = p_vendor_profile_id
             AND vp.status IN ('sent', 'viewed', 'accepted')
           ORDER BY vp.created_at DESC
           LIMIT 1) q
    CROSS JOIN LATERAL public.quote_plan_money(p_event_id, p_vendor_profile_id, q.payment_schedule -> 'installments', TRUE) m
   WHERE m.covered;
$function$;
REVOKE ALL ON FUNCTION public.change_ask_paid_seqs(UUID, UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.change_ask_write_version(p_ask_id uuid, p_host_uid uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_ask      public.booking_change_asks%ROWTYPE;
  v_live     public.vendor_proposals%ROWTYPE;
  v_paid     INTEGER[];
  v_held     JSONB;
  v_lines    JSONB;
  v_total    BIGINT;
  v_sched    JSONB;
  v_split    JSONB;
  v_owed     BIGINT;
  v_refusal  TEXT;
  v_found    BOOLEAN := FALSE;
  v_today    DATE := (NOW() AT TIME ZONE 'Asia/Manila')::DATE;
  v_event_on DATE;
  v_until    DATE;
  v_new      UUID;
  v_ev       public.event_vendors%ROWTYPE;
  v_shop     TEXT;
  v_owner    UUID;
  e          RECORD;
BEGIN
  SELECT * INTO v_ask FROM public.booking_change_asks WHERE ask_id = p_ask_id;
  SELECT * INTO v_live
    FROM public.vendor_proposals
   WHERE event_id = v_ask.event_id AND vendor_profile_id = v_ask.vendor_profile_id
     AND status IN ('sent', 'viewed', 'accepted')
   ORDER BY created_at DESC
   LIMIT 1
   FOR UPDATE;
  IF v_live.proposal_id IS NULL OR v_live.proposal_id IS DISTINCT FROM v_ask.proposal_id THEN
    RAISE EXCEPTION 'answer_change_ask: QUOTE_MOVED — the quote changed since; counter again' USING ERRCODE = '22023';
  END IF;
  IF (v_ask.subject = 'quote' AND v_live.changes_locked) OR (v_ask.subject = 'plan' AND v_live.plan_locked) THEN
    RAISE EXCEPTION 'answer_change_ask: ITEM_LOCKED — the supplier made this final' USING ERRCODE = 'P0001';
  END IF;
  IF public.vendor_requote_blocker(v_live.event_id, v_live.vendor_profile_id) IS NOT NULL THEN
    RAISE EXCEPTION 'answer_change_ask: DEAL_LOCKED — this booking is confirmed; use a change order' USING ERRCODE = 'P0001';
  END IF;
  SELECT COALESCE(array_agg(m.seq) FILTER (WHERE m.covered), '{}'), jsonb_object_agg(m.seq::text, m.held_centavos)
    INTO v_paid, v_held
    FROM public.quote_plan_money(v_live.event_id, v_live.vendor_profile_id, v_live.payment_schedule -> 'installments', TRUE) m;
  v_lines := COALESCE(v_live.line_items, '[]'::jsonb);
  v_sched := COALESCE(v_live.payment_schedule, '{}'::jsonb);

  IF v_ask.amount_centavos IS NOT NULL THEN
    IF v_ask.scope_label IS NULL THEN
      -- The whole quote: one named line carries the difference (the itemization still reconciles to the total).
      v_total := v_ask.amount_centavos;
      IF v_total <> v_live.total_centavos THEN
        v_lines := v_lines || jsonb_build_array(jsonb_build_object(
          'label', 'Counter accepted', 'detail', NULL, 'amount_centavos', v_total - v_live.total_centavos));
      END IF;
    ELSE
      -- One line: its amount is replaced (the first line of that name that carries a price).
      SELECT COALESCE(jsonb_agg(
               CASE WHEN o = (SELECT MIN(o2) FROM jsonb_array_elements(v_lines) WITH ORDINALITY AS t2(e2, o2)
                               WHERE lower(btrim(e2 ->> 'label')) = lower(v_ask.scope_label) AND (e2 ->> 'amount_centavos') IS NOT NULL)
                    THEN jsonb_set(jsonb_set(ln, '{amount_centavos}', to_jsonb(v_ask.amount_centavos)), '{detail}', to_jsonb('Counter accepted'::TEXT))
                    ELSE ln END
               ORDER BY o), '[]'::jsonb),
             bool_or(lower(btrim(ln ->> 'label')) = lower(v_ask.scope_label) AND (ln ->> 'amount_centavos') IS NOT NULL)
        INTO v_lines, v_found
        FROM jsonb_array_elements(v_lines) WITH ORDINALITY AS t(ln, o);
      IF NOT COALESCE(v_found, FALSE) THEN
        RAISE EXCEPTION 'answer_change_ask: NO_SUCH_LINE — that line is no longer on the quote' USING ERRCODE = '22023';
      END IF;
      SELECT GREATEST(0, COALESCE(SUM((ln ->> 'amount_centavos')::BIGINT), 0)) INTO v_total FROM jsonb_array_elements(v_lines) ln;
    END IF;
    -- The plan re-splits; paid rows never change; no row below zero (what is left is owed back — refused here).
    IF jsonb_typeof(v_sched -> 'installments') = 'array' AND jsonb_array_length(v_sched -> 'installments') > 0 THEN
      v_split := public.change_ask_resplit(v_sched -> 'installments', v_total, v_paid, v_held);
      v_owed := (v_split ->> 'owed_back_centavos')::BIGINT;
      IF v_owed > 0 THEN
        RAISE EXCEPTION 'answer_change_ask: BELOW_WHAT_WAS_PAID — % would be owed back; the paid quotation is the floor', public.change_ask_peso(v_owed)
          USING ERRCODE = '23514';
      END IF;
      v_sched := v_sched || jsonb_build_object(
        'installments', v_split -> 'installments',
        'total_centavos', v_total,
        'base_centavos', v_total + COALESCE((v_sched ->> 'credit_centavos')::BIGINT, 0),
        'balances', TRUE, 'over_by_centavos', 0);
    END IF;
  ELSE
    -- A plan: the same lines and total; the proposed rows, re-checked against the live quote now.
    v_total := v_live.total_centavos;
    v_refusal := public.change_ask_plan_refusal(v_ask.proposed_plan, v_sched, v_total, v_paid);
    IF v_refusal IS NOT NULL THEN
      RAISE EXCEPTION 'answer_change_ask: %', v_refusal USING ERRCODE = '23514';
    END IF;
    v_sched := v_sched || jsonb_build_object(
      'version', 1,
      'installments', v_ask.proposed_plan -> 'installments',
      'total_centavos', v_total,
      'base_centavos', v_total + COALESCE((v_sched ->> 'credit_centavos')::BIGINT, 0),
      'credit_centavos', COALESCE((v_sched ->> 'credit_centavos')::BIGINT, 0),
      'balances', TRUE, 'over_by_centavos', 0, 'credit_over_centavos', 0);
  END IF;

  -- Valid until: the live quote's own, or (an accepted quote whose date has passed) a week on, never past the event day.
  SELECT CASE WHEN ev.event_date_precision IS NULL OR ev.event_date_precision = 'day' THEN ev.event_date END
    INTO v_event_on FROM public.events ev WHERE ev.event_id = v_live.event_id;
  v_until := CASE WHEN v_live.valid_until > v_today THEN v_live.valid_until ELSE v_today + 7 END;
  IF v_event_on IS NOT NULL AND v_until > v_event_on THEN
    v_until := GREATEST(v_event_on, v_today + 1);
  END IF;

  -- ONE new version, sent (so the money rules — the paid floor, pay in full — judge it), then accepted.
  INSERT INTO public.vendor_proposals
    (vendor_profile_id, event_id, template_id, title, merge_snapshot, rendered_body, rendered_terms,
     line_items, total_centavos, payment_schedule, payment_method_ids, valid_until,
     includes_setnayan_gift, service_card_ids, changes_locked, plan_locked, status, sent_at)
  VALUES
    (v_live.vendor_profile_id, v_live.event_id, v_live.template_id, v_live.title,
     COALESCE(v_live.merge_snapshot, '{}'::jsonb) || jsonb_build_object('source', 'counter_accepted', 'change_ask_id', v_ask.ask_id, 'from_proposal_id', v_live.proposal_id),
     v_live.rendered_body, v_live.rendered_terms,
     v_lines, v_total, v_sched, v_live.payment_method_ids, v_until,
     v_live.includes_setnayan_gift, v_live.service_card_ids, v_live.changes_locked, v_live.plan_locked, 'sent', NOW())
  RETURNING proposal_id INTO v_new;

  -- Every earlier live version retires (the shipped supersede, done here: the caller may be the hosts' side).
  UPDATE public.vendor_proposals
     SET status = 'superseded', updated_at = NOW()
   WHERE event_id = v_live.event_id AND vendor_profile_id = v_live.vendor_profile_id
     AND proposal_id <> v_new AND status IN ('sent', 'viewed', 'accepted');

  -- 🤝 It lands ACCEPTED — the counter was the hosts' yes (owner 12 Nov), or the hosts just said it.
  UPDATE public.vendor_proposals
     SET status = 'accepted', resolved_at = NOW(), resolved_by_user_id = p_host_uid, updated_at = NOW()
   WHERE proposal_id = v_new;

  -- The accept's own booking write (respond_vendor_proposal's): the agreed price on the event's supplier row.
  SELECT * INTO v_ev FROM public.event_vendors
   WHERE event_id = v_live.event_id AND marketplace_vendor_id = v_live.vendor_profile_id AND archived_at IS NULL
   ORDER BY created_at
   LIMIT 1
   FOR UPDATE;
  IF v_ev.vendor_id IS NOT NULL THEN
    UPDATE public.event_vendors
       SET total_cost_php = v_total::NUMERIC / 100.0,
           status = CASE WHEN status = 'considering' THEN 'shortlisted'::public.vendor_status ELSE status END,
           pax_surcharge_php = 0,
           cost_basis_pax = NULL,
           updated_at = NOW()
     WHERE vendor_id = v_ev.vendor_id;
  ELSE
    SELECT NULLIF(btrim(business_name), '') INTO v_shop FROM public.vendor_profiles WHERE vendor_profile_id = v_live.vendor_profile_id;
    INSERT INTO public.event_vendors
      (event_id, marketplace_vendor_id, linked_vendor_profile_id, category, vendor_name, status, total_cost_php, source)
    VALUES
      (v_live.event_id, v_live.vendor_profile_id, v_live.vendor_profile_id, 'misc'::public.vendor_category,
       COALESCE(v_shop, 'Vendor'), 'shortlisted'::public.vendor_status, v_total::NUMERIC / 100.0, 'proposal_accept');
  END IF;

  -- The new version's card in the chat, from the shop (the stream draws a quote card for a proposal_id message).
  SELECT user_id INTO v_owner FROM public.vendor_profiles WHERE vendor_profile_id = v_live.vendor_profile_id;
  BEGIN
    INSERT INTO public.chat_messages (thread_id, event_id, vendor_profile_id, sender_user_id, sender_role, body, proposal_id)
    VALUES (v_ask.thread_id, v_live.event_id, v_live.vendor_profile_id, v_owner,
            CASE WHEN v_owner IS NULL THEN 'system' ELSE 'vendor' END::public.chat_sender_role,
            '📄 Updated quote — “' || COALESCE(v_live.title, 'Quote') || '” · ' || public.change_ask_peso(v_total)
              || CASE WHEN v_ask.amount_centavos IS NOT NULL THEN '. Counter accepted' ELSE '. Payment plan accepted' END
              || ' — this is the quote now.',
            v_new);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'change_ask_write_version: no quote card posted for %: %', v_new, SQLERRM;
  END;
  RETURN v_new;
END;
$function$;
REVOKE ALL ON FUNCTION public.change_ask_write_version(UUID, UUID) FROM PUBLIC, anon, authenticated;

-- 5 · an offer applied
CREATE OR REPLACE FUNCTION public.apply_dropped_offer(p_message_id uuid, p_actor uuid, p_line_items jsonb, p_total_centavos bigint, p_payment_schedule jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_today    DATE := (NOW() AT TIME ZONE 'Asia/Manila')::DATE;
  v_msg      RECORD;
  v_offer    RECORD;
  v_quote    RECORD;
  v_blocker  TEXT;
  v_offer_ln JSONB;
  v_rest     JSONB;
  v_old_rest JSONB;
  v_cur_off  BIGINT;
  v_n_offer  INT;
  v_new_id   UUID;
  v_paid     INT[];
  v_old_row  JSONB;
  v_new_row  JSONB;
  v_seq      INT;
  v_held     BIGINT;
BEGIN
  SELECT m.message_id, m.event_id, m.vendor_profile_id, m.thread_id, m.vendor_offer_id, m.offer_good_until
    INTO v_msg
    FROM public.chat_messages m
   WHERE m.message_id = p_message_id;
  IF NOT FOUND OR v_msg.vendor_offer_id IS NULL OR v_msg.event_id IS NULL THEN
    RAISE EXCEPTION 'apply_dropped_offer: OFFER_ENDED — this offer is no longer in the chat' USING ERRCODE = 'P0001';
  END IF;

  -- The couple of THIS event, and nobody on the shop's own team.
  IF p_actor IS NULL
     OR NOT EXISTS (SELECT 1 FROM public.event_members em
                     WHERE em.event_id = v_msg.event_id AND em.user_id = p_actor AND em.member_type = 'couple')
     OR EXISTS (SELECT 1 FROM public.vendor_profiles vp
                 WHERE vp.vendor_profile_id = v_msg.vendor_profile_id AND vp.user_id = p_actor)
     OR EXISTS (SELECT 1 FROM public.vendor_team_members tm
                 WHERE tm.vendor_profile_id = v_msg.vendor_profile_id AND tm.user_id = p_actor
                   AND tm.deactivated_at IS NULL) THEN
    RAISE EXCEPTION 'apply_dropped_offer: NOT_THE_COUPLE' USING ERRCODE = '42501';
  END IF;

  IF v_msg.offer_good_until IS NULL OR v_msg.offer_good_until < v_today THEN
    RAISE EXCEPTION 'apply_dropped_offer: OFFER_DROP_EXPIRED — the offer in the chat was good until %', v_msg.offer_good_until
      USING ERRCODE = 'P0001';
  END IF;

  SELECT o.public_id, o.name, o.is_on, o.until_date, o.who, o.first_n_cap, o.first_n_taken
    INTO v_offer
    FROM public.vendor_offers o
   WHERE o.id = v_msg.vendor_offer_id AND o.vendor_profile_id = v_msg.vendor_profile_id;
  IF NOT FOUND OR NOT v_offer.is_on
     OR (v_offer.until_date IS NOT NULL AND v_offer.until_date < v_today)
     OR (v_offer.who = 'first_n' AND v_offer.first_n_cap IS NOT NULL AND v_offer.first_n_taken >= v_offer.first_n_cap) THEN
    RAISE EXCEPTION 'apply_dropped_offer: OFFER_ENDED — the offer has ended' USING ERRCODE = 'P0001';
  END IF;

  SELECT p.* INTO v_quote
    FROM public.vendor_proposals p
   WHERE p.event_id = v_msg.event_id
     AND p.vendor_profile_id = v_msg.vendor_profile_id
     AND p.status IN ('sent', 'viewed', 'accepted')
   ORDER BY p.created_at DESC
   LIMIT 1
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'apply_dropped_offer: NO_LIVE_QUOTE' USING ERRCODE = 'P0001';
  END IF;
  IF v_quote.status IN ('sent', 'viewed') AND v_quote.valid_until IS NOT NULL
     AND NOT v_quote.valid_until_legacy AND v_quote.valid_until < v_today THEN
    RAISE EXCEPTION 'apply_dropped_offer: QUOTE_EXPIRED' USING ERRCODE = 'P0001';
  END IF;

  v_blocker := public.vendor_requote_blocker(v_msg.event_id, v_msg.vendor_profile_id);
  IF v_blocker IS NOT NULL THEN
    RAISE EXCEPTION 'apply_dropped_offer: DEAL_LOCKED — %', v_blocker USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (SELECT 1 FROM jsonb_array_elements(COALESCE(v_quote.line_items, '[]'::jsonb)) e
              WHERE e ->> 'offer_id' = v_offer.public_id) THEN
    RAISE EXCEPTION 'apply_dropped_offer: ALREADY_APPLIED' USING ERRCODE = 'P0001';
  END IF;
  -- The offer already on the quote (never more than one: offers never stack) and the lines that are not offers.
  SELECT COALESCE(SUM(LEAST(0, (e ->> 'amount_centavos')::NUMERIC)), 0)::BIGINT
    INTO v_cur_off
    FROM jsonb_array_elements(COALESCE(v_quote.line_items, '[]'::jsonb)) e
   WHERE NULLIF(e ->> 'offer_id', '') IS NOT NULL
     AND jsonb_typeof(e -> 'amount_centavos') = 'number';
  SELECT COALESCE(jsonb_agg(e ORDER BY o), '[]'::jsonb) INTO v_old_rest
    FROM jsonb_array_elements(COALESCE(v_quote.line_items, '[]'::jsonb)) WITH ORDINALITY AS t(e, o)
   WHERE NULLIF(e ->> 'offer_id', '') IS NULL;

  -- The new version is the old non-offer lines, unchanged, plus ONE line naming this offer.
  IF jsonb_typeof(p_line_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'apply_dropped_offer: BAD_VERSION' USING ERRCODE = '22023';
  END IF;
  SELECT count(*) INTO v_n_offer
    FROM jsonb_array_elements(p_line_items) e
   WHERE NULLIF(e ->> 'offer_id', '') IS NOT NULL;
  SELECT e INTO v_offer_ln
    FROM jsonb_array_elements(p_line_items) e
   WHERE e ->> 'offer_id' = v_offer.public_id
   LIMIT 1;
  SELECT COALESCE(jsonb_agg(e ORDER BY o), '[]'::jsonb) INTO v_rest
    FROM jsonb_array_elements(p_line_items) WITH ORDINALITY AS t(e, o)
   WHERE NULLIF(e ->> 'offer_id', '') IS NULL;
  IF v_n_offer <> 1 OR v_offer_ln IS NULL
     OR jsonb_typeof(v_offer_ln -> 'amount_centavos') IS DISTINCT FROM 'number'
     OR (v_offer_ln ->> 'amount_centavos')::NUMERIC >= 0
     OR v_rest IS DISTINCT FROM v_old_rest
     OR p_total_centavos IS DISTINCT FROM v_quote.total_centavos - v_cur_off + (v_offer_ln ->> 'amount_centavos')::BIGINT
     OR p_total_centavos < 0 THEN
    RAISE EXCEPTION 'apply_dropped_offer: BAD_VERSION' USING ERRCODE = '22023';
  END IF;
  -- Better only: it must save MORE pesos on this quote than the offer already there (both are negative lines).
  IF (v_offer_ln ->> 'amount_centavos')::BIGINT >= v_cur_off THEN
    RAISE EXCEPTION 'apply_dropped_offer: NOT_BETTER' USING ERRCODE = 'P0001';
  END IF;

  -- Paid plan rows never change (owner: "paid amounts never change").
  SELECT COALESCE(array_agg(m.seq) FILTER (WHERE m.covered), '{}'), COALESCE(SUM(m.held_centavos), 0)
    INTO v_paid, v_held
    FROM public.quote_plan_money(v_msg.event_id, v_msg.vendor_profile_id, v_quote.payment_schedule -> 'installments', TRUE) m;
  IF p_total_centavos < v_held THEN
    RAISE EXCEPTION 'apply_dropped_offer: PAID_ROW_CHANGED — the price may not go under what was paid' USING ERRCODE = '23514';
  END IF;
  FOREACH v_seq IN ARRAY v_paid LOOP
    SELECT e INTO v_old_row FROM jsonb_array_elements(v_quote.payment_schedule -> 'installments') e
     WHERE (e ->> 'seq')::INT = v_seq LIMIT 1;
    SELECT e INTO v_new_row FROM jsonb_array_elements(p_payment_schedule -> 'installments') e
     WHERE (e ->> 'seq')::INT = v_seq LIMIT 1;
    IF v_old_row IS NOT NULL
       AND (v_new_row IS NULL OR (v_new_row ->> 'amount_centavos') IS DISTINCT FROM (v_old_row ->> 'amount_centavos')) THEN
      RAISE EXCEPTION 'apply_dropped_offer: PAID_ROW_CHANGED — a paid payment never changes' USING ERRCODE = '23514';
    END IF;
  END LOOP;

  -- The new version: everything the quote said, the offer line added, its own status kept.
  INSERT INTO public.vendor_proposals (
    vendor_profile_id, event_id, template_id, title, merge_snapshot, rendered_body, rendered_terms,
    line_items, total_centavos, payment_schedule, payment_method_ids, valid_until, valid_until_legacy,
    includes_setnayan_gift, service_card_ids, changes_locked, plan_locked,
    status, sent_at, viewed_at, resolved_at, resolved_by_user_id
  ) VALUES (
    v_quote.vendor_profile_id, v_quote.event_id, v_quote.template_id, v_quote.title,
    COALESCE(v_quote.merge_snapshot, '{}'::jsonb)
      || jsonb_build_object('applied_offer', jsonb_build_object(
           'offer_id', v_offer.public_id, 'message_id', v_msg.message_id,
           'from_proposal_id', v_quote.proposal_id, 'at', NOW())),
    v_quote.rendered_body, v_quote.rendered_terms,
    p_line_items, p_total_centavos, COALESCE(p_payment_schedule, v_quote.payment_schedule),
    v_quote.payment_method_ids, v_quote.valid_until, v_quote.valid_until_legacy,
    v_quote.includes_setnayan_gift, v_quote.service_card_ids, v_quote.changes_locked, v_quote.plan_locked,
    v_quote.status, NOW(), v_quote.viewed_at, v_quote.resolved_at, v_quote.resolved_by_user_id
  )
  RETURNING proposal_id INTO v_new_id;

  UPDATE public.vendor_proposals
     SET status = 'superseded', updated_at = NOW()
   WHERE proposal_id = v_quote.proposal_id;

  INSERT INTO public.vendor_proposal_shop_gifts
    (proposal_id, vendor_profile_id, service_code, gift_kind, credits, srp_php, title)
  SELECT v_new_id, g.vendor_profile_id, g.service_code, g.gift_kind, g.credits, g.srp_php, g.title
    FROM public.vendor_proposal_shop_gifts g
   WHERE g.proposal_id = v_quote.proposal_id;

  IF v_quote.status = 'accepted' THEN
    UPDATE public.event_vendors
       SET total_cost_php = p_total_centavos::NUMERIC / 100.0, updated_at = NOW()
     WHERE event_id = v_msg.event_id
       AND marketplace_vendor_id = v_msg.vendor_profile_id
       AND status = 'shortlisted'::public.vendor_status
       AND archived_at IS NULL;
  END IF;

  INSERT INTO public.chat_messages
    (thread_id, event_id, vendor_profile_id, sender_user_id, sender_role, body, proposal_id)
  VALUES
    (v_msg.thread_id, v_msg.event_id, v_msg.vendor_profile_id, NULL, 'system',
     left(format('🏷 %s applied — the quote''s new version is %s.',
                 btrim(v_offer.name), public.booking_change_php_words(p_total_centavos::NUMERIC / 100.0)), 4000),
     v_new_id);

  RETURN v_new_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.apply_dropped_offer(UUID, UUID, JSONB, BIGINT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_dropped_offer(UUID, UUID, JSONB, BIGINT, JSONB) TO service_role;

-- 6 · the guest list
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
         AND ev.status NOT IN ('delivered', 'complete');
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
