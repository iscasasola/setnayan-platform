-- gifts_and_the_target_follow_budget
-- The amount, giver and message of a money gift, and the hosts' budget target, are read by the hosts and by a seat
-- whose Budget & payments the hosts opened. The same rule as every other amount: money_hidden_event_ids(). A guest's
-- own gift reaches them through the guest page, as before.
DROP POLICY IF EXISTS event_gift_records_follow_budget ON public.event_gift_records;
CREATE POLICY event_gift_records_follow_budget ON public.event_gift_records AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.money_hidden_event_ids()));

-- The hosts' view of the event keeps every row and column; the target reads as empty for a seat without Budget.
-- Written over the view as it stands, so its other columns are whatever the newest rebuild gave it.
DO $do$
DECLARE
  v_def text := pg_get_viewdef('public.events_host'::regclass);
  v_col text;
BEGIN
  FOREACH v_col IN ARRAY ARRAY['estimated_budget_centavos', 'budget_band'] LOOP
    CONTINUE WHEN v_def ~ ('END AS ' || v_col || '\M');
    IF v_def !~ ('\n\s+(e\.)?' || v_col || ',') THEN
      RAISE EXCEPTION 'events_host: % is not where it was', v_col;
    END IF;
    v_def := regexp_replace(v_def, '(\n\s+)(e\.)?' || v_col || ',',
      '\1CASE WHEN e.event_id IN (SELECT public.money_hidden_event_ids()) THEN NULL ELSE e.' || v_col || ' END AS ' || v_col || ',');
  END LOOP;
  EXECUTE 'CREATE OR REPLACE VIEW public.events_host WITH (security_invoker = false) AS ' || v_def;
END
$do$;
