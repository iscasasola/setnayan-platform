-- The main payment option changes in one step.
--
-- The shop's page sent two writes: clear the old main option, then set the new one. A failure between the two left the
-- shop with no main option. Deleting the main option left none as well, with nothing said.
--
--   · vendor_set_main_payment_method     checks the new option, then moves the mark, in one transaction.
--   · vendor_remove_payment_method       removes an option; the main one goes only with the option that takes its place,
--                                        or with p_leave_none = true (the page has said that none is left).
--
-- Both lock the shop's options in one order first (by id), so two presses at once wait for each other.
-- Both are SECURITY INVOKER: the table's own policies decide who may change payment options, the two-step rule of
-- 20271382929087 included. They answer with a word the page turns into a sentence. No column, policy or saved row
-- changes here.

CREATE OR REPLACE FUNCTION public.vendor_set_main_payment_method(
  p_vendor_profile_id uuid,
  p_payment_method_id uuid
) RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_new public.vendor_payment_methods%ROWTYPE;
  v_n   integer;
BEGIN
  PERFORM 1 FROM public.vendor_payment_methods
   WHERE vendor_profile_id = p_vendor_profile_id
   ORDER BY payment_method_id
     FOR UPDATE;

  -- FOR UPDATE asks the update policies too: a session that may not change the row finds none.
  SELECT * INTO v_new
    FROM public.vendor_payment_methods
   WHERE payment_method_id = p_payment_method_id
     AND vendor_profile_id = p_vendor_profile_id
     FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF NOT v_new.is_shown OR v_new.moderation_status <> 'approved' THEN RETURN 'clients_cannot_see_it'; END IF;
  IF v_new.is_primary THEN RETURN 'ok'; END IF;

  -- The old one first: vendor_payment_methods_one_primary allows one main option at any moment.
  UPDATE public.vendor_payment_methods
     SET is_primary = false, updated_at = now()
   WHERE vendor_profile_id = p_vendor_profile_id
     AND is_primary;
  UPDATE public.vendor_payment_methods
     SET is_primary = true, updated_at = now()
   WHERE payment_method_id = p_payment_method_id
     AND vendor_profile_id = p_vendor_profile_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 1 THEN RAISE EXCEPTION 'MAIN_PAYMENT_OPTION_NOT_SET'; END IF;
  RETURN 'ok';
END;
$$;

CREATE OR REPLACE FUNCTION public.vendor_remove_payment_method(
  p_vendor_profile_id uuid,
  p_payment_method_id uuid,
  p_next_payment_method_id uuid DEFAULT NULL,
  p_leave_none boolean DEFAULT false
) RETURNS text
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_old  public.vendor_payment_methods%ROWTYPE;
  v_word text;
  v_n    integer;
BEGIN
  PERFORM 1 FROM public.vendor_payment_methods
   WHERE vendor_profile_id = p_vendor_profile_id
   ORDER BY payment_method_id
     FOR UPDATE;

  SELECT * INTO v_old
    FROM public.vendor_payment_methods
   WHERE payment_method_id = p_payment_method_id
     AND vendor_profile_id = p_vendor_profile_id
     FOR UPDATE;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;

  IF v_old.is_primary THEN
    IF p_next_payment_method_id IS NULL THEN
      IF p_leave_none IS NOT TRUE THEN RETURN 'needs_next'; END IF;
    ELSIF p_next_payment_method_id = p_payment_method_id THEN
      RETURN 'needs_next';
    ELSE
      v_word := public.vendor_set_main_payment_method(p_vendor_profile_id, p_next_payment_method_id);
      IF v_word <> 'ok' THEN RETURN 'next_' || v_word; END IF;
    END IF;
  END IF;

  DELETE FROM public.vendor_payment_methods
   WHERE payment_method_id = p_payment_method_id
     AND vendor_profile_id = p_vendor_profile_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n <> 1 THEN RAISE EXCEPTION 'PAYMENT_OPTION_NOT_REMOVED'; END IF;

  RETURN CASE
    WHEN NOT v_old.is_primary THEN 'removed'
    WHEN p_next_payment_method_id IS NULL THEN 'removed_none_left'
    ELSE 'removed_and_moved'
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.vendor_set_main_payment_method(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.vendor_remove_payment_method(uuid, uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_set_main_payment_method(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.vendor_remove_payment_method(uuid, uuid, uuid, boolean) TO authenticated;

COMMENT ON FUNCTION public.vendor_set_main_payment_method(uuid, uuid) IS
  'Makes one of a shop''s payment options the main one: checks it, then moves the mark, in one step. Runs as the caller (RLS decides). Answers ok | not_found | clients_cannot_see_it.';
COMMENT ON FUNCTION public.vendor_remove_payment_method(uuid, uuid, uuid, boolean) IS
  'Removes one of a shop''s payment options. The main one goes only with the option that takes its place, or with p_leave_none. Runs as the caller (RLS decides).';
