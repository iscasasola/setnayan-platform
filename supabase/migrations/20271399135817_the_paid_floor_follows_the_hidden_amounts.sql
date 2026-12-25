-- the paid floor follows the hidden amounts
--
-- `chat_money_hidden(event, shop)` is the one answer every amount in a supplier's chat already asks: a coordinator without
-- Budget & payments reads the hosts' amounts as withheld. Three more things ask it now:
--   1 · `paid_quote_floor_centavos` answers NULL to that reader. The chat's cards ask `chat_money_hidden` beside it, so
--       "withheld" and "no floor yet" are told apart.
--   2 · `ask_for_a_change` takes a price or a payment plan only from somebody who may see the amounts. Words are as before.
--   3 · `answer_change_ask` takes an answer to a price or a plan only from somebody who may see the amounts, with the
--       same refusal. An ask in words is answered as before.
--
-- The money rules do not change: `tg_vendor_proposals_money_rules` and `ask_for_a_change` read the real number through
-- `quote_floor_of()`, whoever writes. Idempotent.

DO $$
DECLARE
  def TEXT;
  was TEXT;
  now_reads TEXT;
BEGIN
  def := pg_catalog.pg_get_functiondef('public.paid_quote_floor_centavos(uuid,uuid)'::regprocedure);
  IF position('chat_money_hidden' IN def) = 0 THEN
    was := 'SELECT CASE';
    IF (length(def) - length(replace(def, was, ''))) / length(was) <> 1 THEN
      RAISE EXCEPTION 'paid_quote_floor_centavos does not read as expected';
    END IF;
    EXECUTE replace(def, was, 'SELECT CASE
           WHEN (SELECT public.chat_money_hidden(p_event_id, p_vendor_profile_id)) THEN NULL');
  END IF;

  def := pg_catalog.pg_get_functiondef('public.ask_for_a_change(uuid,text,text,uuid,uuid,bigint,text,jsonb,date,uuid)'::regprocedure);
  IF position('AMOUNTS_ARE_THE_HOSTS' IN def) = 0 THEN
    was := 'IF p_subject IN (''quote'', ''plan'') THEN';
    IF (length(def) - length(replace(def, was, ''))) / length(was) <> 1 THEN
      RAISE EXCEPTION 'ask_for_a_change does not read as expected';
    END IF;
    now_reads := 'IF (v_counter OR v_plan) AND public.chat_money_hidden(v_thread.event_id, v_thread.vendor_profile_id) THEN
    RAISE EXCEPTION ''ask_for_a_change: AMOUNTS_ARE_THE_HOSTS'' USING ERRCODE = ''42501'';
  END IF;

  ' || was;
    EXECUTE replace(def, was, now_reads);
  END IF;

  def := pg_catalog.pg_get_functiondef('public.answer_change_ask(uuid,text,text)'::regprocedure);
  IF position('AMOUNTS_ARE_THE_HOSTS' IN def) = 0 THEN
    was := 'v_priced := v_ask.amount_centavos IS NOT NULL OR v_ask.proposed_plan IS NOT NULL;';
    IF (length(def) - length(replace(def, was, ''))) / length(was) <> 1 THEN
      RAISE EXCEPTION 'answer_change_ask does not read as expected';
    END IF;
    EXECUTE replace(def, was, was || '
  IF v_priced AND public.chat_money_hidden(v_ask.event_id, v_ask.vendor_profile_id) THEN
    RAISE EXCEPTION ''answer_change_ask: AMOUNTS_ARE_THE_HOSTS'' USING ERRCODE = ''42501'';
  END IF;');
  END IF;
END $$;

COMMENT ON FUNCTION public.paid_quote_floor_centavos(UUID, UUID) IS
  'The paid quotation''s total in centavos — the floor no later version may go under. NULL while no payment is confirmed, for a caller outside this event and shop, and for a reader whose amounts are withheld: ask chat_money_hidden() beside it, never read NULL alone as "no floor".';
