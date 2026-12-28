-- the yes is given to the price that was shown
--
-- The page a shop answers from can be older than the row. vendor_agree_to_lock books what the row says at that moment, so
-- the shop could say yes to a price it never saw. This door takes the price the page showed (event_vendors.total_cost_php
-- in pesos, 0 for "no price yet"), locks the row and hands the answer to vendor_agree_to_lock, unchanged. Another price
-- on the row: everything the answer wrote is undone in the same statement, and the page is told the price as it is now.
-- With no price handed in it is exactly vendor_agree_to_lock, which stays as it is for a page that is still open.
--
-- Who may answer, and every other refusal, is decided by vendor_agree_to_lock alone; it is asked first, so nobody else
-- learns a price here. Additive, idempotent.

BEGIN;

CREATE OR REPLACE FUNCTION public.vendor_agree_to_price(p_event_vendor_id UUID, p_price_seen NUMERIC DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now    NUMERIC;
  v_answer JSONB;
BEGIN
  SELECT COALESCE(ev.total_cost_php, 0) INTO v_now
    FROM public.event_vendors ev WHERE ev.vendor_id = p_event_vendor_id FOR UPDATE;
  BEGIN
    v_answer := public.vendor_agree_to_lock(p_event_vendor_id);
    IF v_answer->>'status' = 'ok' AND p_price_seen IS NOT NULL AND p_price_seen <> v_now THEN
      RAISE EXCEPTION 'price_changed' USING ERRCODE = 'SN409';  -- caught below: takes the yes back with all it wrote
    END IF;
  EXCEPTION WHEN SQLSTATE 'SN409' THEN
    RETURN jsonb_build_object('status', 'price_changed', 'event_id', v_answer->>'event_id', 'price_now', v_now);
  END;
  RETURN v_answer;
END;
$$;
REVOKE ALL ON FUNCTION public.vendor_agree_to_price(UUID, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_agree_to_price(UUID, NUMERIC) TO authenticated;

COMMIT;
