-- a_part_is_written_by_who_reads_it
-- One rule for the money tables and the Suppliers tables: a seat adds, changes and removes only where it may read. Each
-- writing rule below asks the same question its table's reading rule asks. Nobody else's writes change.

-- 1 · A gift record is corrected by the seats that change the ways to give (20271408397215).
DROP POLICY IF EXISTS event_gift_records_open_update ON public.event_gift_records;
CREATE POLICY event_gift_records_open_update ON public.event_gift_records AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (event_id NOT IN (SELECT public.egift_methods_closed_event_ids()));

-- 2 · A wish is changed by the hosts and by a coordinator. A helper reads it.
CREATE OR REPLACE FUNCTION public.helper_seat_event_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT m.event_id
    FROM public.event_moderators m
   WHERE m.user_id = auth.uid()
     AND m.accepted_at IS NOT NULL
     AND m.removed_at IS NULL
     AND m.role_subtype IN ('viewer', 'family_helper')
     AND NOT EXISTS (
       SELECT 1 FROM public.event_members c
        WHERE c.event_id = m.event_id AND c.user_id = m.user_id AND c.member_type = 'couple')
     AND NOT COALESCE(public.is_admin(), FALSE);
$function$;
REVOKE ALL ON FUNCTION public.helper_seat_event_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.helper_seat_event_ids() TO authenticated, service_role;

DROP POLICY IF EXISTS event_wish_items_open_insert ON public.event_wish_items;
CREATE POLICY event_wish_items_open_insert ON public.event_wish_items AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (event_id NOT IN (SELECT public.helper_seat_event_ids()));
DROP POLICY IF EXISTS event_wish_items_open_update ON public.event_wish_items;
CREATE POLICY event_wish_items_open_update ON public.event_wish_items AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (event_id NOT IN (SELECT public.helper_seat_event_ids()));
DROP POLICY IF EXISTS event_wish_items_open_delete ON public.event_wish_items;
CREATE POLICY event_wish_items_open_delete ON public.event_wish_items AS RESTRICTIVE FOR DELETE TO authenticated
  USING (event_id NOT IN (SELECT public.helper_seat_event_ids()));

-- 3 · The Suppliers tables. A shop keeps its own lines, as in the reading rule.
DO $do$
DECLARE
  v_row record;
  v_ask text;
BEGIN
  FOR v_row IN
    SELECT * FROM (VALUES
      ('event_manual_vendors',       FALSE, TRUE),
      ('event_category_decisions',   FALSE, TRUE),
      ('vendor_lock_proposals',      FALSE, TRUE),
      ('event_appointments',         TRUE,  FALSE),
      ('proposal_amendments',        TRUE,  FALSE),
      ('proposal_amendment_items',   TRUE,  FALSE)
    ) AS x(tbl, shops, deletes)
  LOOP
    v_ask := 'event_id NOT IN (SELECT public.seat_closed_event_ids(''vendors''))'
      || CASE WHEN v_row.shops THEN ' OR event_id IS NULL OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids())' ELSE '' END;
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'pt_ins_' || v_row.tbl, v_row.tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (%s)', 'pt_ins_' || v_row.tbl, v_row.tbl, v_ask);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'pt_upd_' || v_row.tbl, v_row.tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (%s)', 'pt_upd_' || v_row.tbl, v_row.tbl, v_ask);
    IF v_row.deletes THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'pt_del_' || v_row.tbl, v_row.tbl);
      EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (%s)', 'pt_del_' || v_row.tbl, v_row.tbl, v_ask);
    END IF;
  END LOOP;
END
$do$;

-- The notes on a supplier ask twice when read, so twice when written.
DROP POLICY IF EXISTS pt_ins_event_vendor_working_notes ON public.event_vendor_working_notes;
CREATE POLICY pt_ins_event_vendor_working_notes ON public.event_vendor_working_notes AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)) AND event_id NOT IN (SELECT public.helper_off_event_ids('vendors')));
DROP POLICY IF EXISTS pt_upd_event_vendor_working_notes ON public.event_vendor_working_notes;
CREATE POLICY pt_upd_event_vendor_working_notes ON public.event_vendor_working_notes AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)) AND event_id NOT IN (SELECT public.helper_off_event_ids('vendors')));
DROP POLICY IF EXISTS pt_del_event_vendor_working_notes ON public.event_vendor_working_notes;
CREATE POLICY pt_del_event_vendor_working_notes ON public.event_vendor_working_notes AS RESTRICTIVE FOR DELETE TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)) AND event_id NOT IN (SELECT public.helper_off_event_ids('vendors')));

-- A line of a change with an amount on it is changed by the seats that read the amount.
DROP POLICY IF EXISTS proposal_amendment_items_money_update ON public.proposal_amendment_items;
CREATE POLICY proposal_amendment_items_money_update ON public.proposal_amendment_items AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    (amount_php IS NULL AND NOT public.chat_text_has_money(label))
    OR event_id NOT IN (SELECT public.money_hidden_event_ids())
    OR vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
    OR vendor_profile_id IN (SELECT public.current_vendor_ids()));

-- 4 · Paperwork belongs to the hosts and to a seat whose invitation was accepted.
ALTER POLICY event_paperwork_host_select ON public.event_paperwork
  USING (event_id IN (SELECT public.current_couple_event_ids()) OR event_id IN (SELECT public.current_moderator_event_ids()));
ALTER POLICY event_paperwork_host_insert ON public.event_paperwork
  WITH CHECK (event_id IN (SELECT public.current_couple_event_ids()) OR event_id IN (SELECT public.current_moderator_event_ids()));
ALTER POLICY event_paperwork_host_update ON public.event_paperwork
  USING (event_id IN (SELECT public.current_couple_event_ids()) OR event_id IN (SELECT public.current_moderator_event_ids()))
  WITH CHECK (event_id IN (SELECT public.current_couple_event_ids()) OR event_id IN (SELECT public.current_moderator_event_ids()));
ALTER POLICY event_paperwork_host_delete ON public.event_paperwork
  USING (event_id IN (SELECT public.current_couple_event_ids()) OR event_id IN (SELECT public.current_moderator_event_ids()));

-- 5 · Who added a way to give and who last changed it, written here and not by the page. The server reads it; no
-- signed-in or signed-out person does.
CREATE TABLE IF NOT EXISTS public.event_egift_method_stamps (
  egift_method_id     UUID PRIMARY KEY REFERENCES public.event_egift_methods(egift_method_id) ON DELETE CASCADE,
  -- NULL: added before this table, or by the server.
  added_by_user_id    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  added_at            TIMESTAMPTZ,
  -- NULL with a time: changed by the server.
  changed_by_user_id  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_at          TIMESTAMPTZ
);
ALTER TABLE public.event_egift_method_stamps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.event_egift_method_stamps FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.event_egift_method_stamps TO service_role;
COMMENT ON TABLE public.event_egift_method_stamps IS
  'Who added an e-gift method and who last changed what guests see of it, with the times. Written by tg_stamp_egift_method from auth.uid(). Read by the server only.';

CREATE OR REPLACE FUNCTION public.tg_stamp_egift_method()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.event_egift_method_stamps (egift_method_id, added_by_user_id, added_at)
    VALUES (NEW.egift_method_id, auth.uid(), now());
  ELSE
    INSERT INTO public.event_egift_method_stamps (egift_method_id, changed_by_user_id, changed_at)
    VALUES (NEW.egift_method_id, auth.uid(), now())
    ON CONFLICT (egift_method_id) DO UPDATE SET changed_by_user_id = EXCLUDED.changed_by_user_id, changed_at = EXCLUDED.changed_at;
  END IF;
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.tg_stamp_egift_method() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS stamp_egift_method_added ON public.event_egift_methods;
CREATE TRIGGER stamp_egift_method_added AFTER INSERT ON public.event_egift_methods
  FOR EACH ROW EXECUTE FUNCTION public.tg_stamp_egift_method();
-- The order on the page and the stamps on the row itself are no change to what guests see.
DROP TRIGGER IF EXISTS stamp_egift_method_changed ON public.event_egift_methods;
CREATE TRIGGER stamp_egift_method_changed AFTER UPDATE ON public.event_egift_methods
  FOR EACH ROW
  WHEN ((OLD.event_id, OLD.method_kind, OLD.label, OLD.account_name, OLD.handle, OLD.qr_r2_key, OLD.note, OLD.is_enabled)
        IS DISTINCT FROM
        (NEW.event_id, NEW.method_kind, NEW.label, NEW.account_name, NEW.handle, NEW.qr_r2_key, NEW.note, NEW.is_enabled))
  EXECUTE FUNCTION public.tg_stamp_egift_method();
