-- A package can be booked with a supplier who is already on the couple's list.
--
-- An event holds one row per shop. The lock of a package always added a new one, so it failed whenever the shop was on
-- the list already: added, asked earlier, or let go with a package. The words the couple read were the database's own.
--
--   1. `book_package`: the booking, its lines, the main line's id and the shop's quotes, in one step or not at all. A
--      supplier the couple only considers becomes the package's main line, on the same row, so the chat, the notes and
--      the files stay with it. A supplier who is booked, asked or paid is answered for, never changed.
--   2. When the ask of a package ends without a yes (declined, expired, withdrawn), its main line is a considered supplier
--      again: no package, no package total. A row that stood there before gets its own category, card and price back.
--   3. `event_vendor_packages.main_line_before`: what the row said before. Written by these two only.
--
-- The app that runs today keeps writing the rows by itself and is not touched by 1; 2 holds for it too. No row is
-- rewritten here.

ALTER TABLE public.event_vendor_packages ADD COLUMN IF NOT EXISTS main_line_before JSONB;
COMMENT ON COLUMN public.event_vendor_packages.main_line_before IS
  'What the main line''s row said before it was taken into this package. NULL when the package made the row. Written by book_package.';

CREATE OR REPLACE FUNCTION public.book_package(
  p_actor    UUID,
  p_event_id UUID,
  p_package_id UUID,
  p_booking  JSONB,   -- customizations_json, remaining_consumable_centavos, total_locked_centavos
  p_supplier JSONB,   -- vendor_name, contact_email, contact_phone
  p_lines    JSONB,   -- [{ role: 'anchor' | 'covered', category, item_id, notes }], one anchor
  p_ask      BOOLEAN  -- TRUE: the supplier is asked. FALSE: booked outright.
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_booked CONSTANT public.vendor_status[] := ARRAY['contracted', 'deposit_paid', 'delivered', 'complete']::public.vendor_status[];
  v_shop    UUID;
  v_booking UUID;
  v_main    UUID;
  v_row     public.event_vendors%ROWTYPE;
  v_with    public.event_vendor_packages%ROWTYPE;   -- the package the standing row is in, if any
  v_before  JSONB;
  v_retired INTEGER;
  v_total   NUMERIC := NULLIF((p_booking ->> 'total_locked_centavos')::BIGINT, 0) / 100.0;
  v_status  public.vendor_status := CASE WHEN p_ask THEN 'considering' ELSE 'contracted' END;
  v_line    JSONB;
  v_rule    TEXT;
BEGIN
  IF p_actor IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.event_members m
        WHERE m.event_id = p_event_id AND m.user_id = p_actor AND m.member_type = 'couple') THEN
    RAISE EXCEPTION 'book_package: NOT_THE_COUPLE' USING ERRCODE = '42501';
  END IF;
  IF p_ask IS NULL OR jsonb_typeof(p_booking) IS DISTINCT FROM 'object' OR jsonb_typeof(p_lines) IS DISTINCT FROM 'array'
     OR (SELECT count(*) FROM jsonb_array_elements(p_lines) l WHERE l ->> 'role' = 'anchor') <> 1 THEN
    RAISE EXCEPTION 'book_package: BAD_INPUT' USING ERRCODE = '22023';
  END IF;
  SELECT vendor_profile_id INTO v_shop FROM public.vendor_packages WHERE package_id = p_package_id AND is_active;
  IF v_shop IS NULL THEN
    RETURN jsonb_build_object('status', 'package_inactive');
  END IF;

  -- Two presses at once: the second one waits here, and then finds what the first one did.
  PERFORM pg_advisory_xact_lock(hashtextextended('book_package:' || p_event_id || ':' || v_shop, 0));

  -- An ask whose time is over is closed first, as everywhere else an ask is answered.
  UPDATE public.event_vendors
     SET lock_request_state = 'expired', updated_at = now()
   WHERE event_id = p_event_id AND marketplace_vendor_id = v_shop AND archived_at IS NULL
     AND lock_request_state = 'pending' AND lock_request_expires_at <= now();

  -- THE SUPPLIER AS THEY STAND ON THE LIST: at most one row, by the unique index.
  SELECT * INTO v_row FROM public.event_vendors
   WHERE event_id = p_event_id AND marketplace_vendor_id = v_shop
     AND archived_at IS NULL AND package_role IS DISTINCT FROM 'covered'
     FOR UPDATE;
  IF v_row.event_vendor_package_id IS NOT NULL THEN
    SELECT * INTO v_with FROM public.event_vendor_packages WHERE booking_id = v_row.event_vendor_package_id;
  END IF;

  SELECT b.booking_id INTO v_booking FROM public.event_vendor_packages b
   WHERE b.event_id = p_event_id AND b.package_id = p_package_id AND b.status = 'locked' LIMIT 1;
  IF v_booking IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'already_locked', 'booking_id', v_booking);
  ELSIF v_row.lock_request_state = 'pending' THEN
    IF v_with.booking_id IS NULL OR v_with.status <> 'considering' THEN
      RETURN jsonb_build_object('status', 'supplier_asked');
    END IF;
    RETURN jsonb_build_object('status', CASE WHEN v_with.package_id = p_package_id THEN 'already_asked' ELSE 'other_package_asked' END, 'booking_id', v_with.booking_id);
  ELSIF v_with.status = 'locked' THEN
    RETURN jsonb_build_object('status', 'other_package_booked', 'booking_id', v_with.booking_id);
  ELSIF v_row.status = ANY (v_booked) THEN
    RETURN jsonb_build_object('status', 'supplier_booked');
  ELSIF v_row.deposit_acknowledged_at IS NOT NULL
        OR (v_row.deposit_declined_at IS NULL AND (COALESCE(v_row.deposit_paid_php, 0) > 0 OR v_row.deposit_recorded_at IS NOT NULL))
        OR EXISTS (SELECT 1 FROM public.event_vendor_payments p
                    WHERE p.vendor_id = v_row.vendor_id AND p.payment_refused_at IS NULL
                      AND NOT (p.is_deposit_record AND v_row.deposit_declined_at IS NOT NULL)) THEN
    -- The rule of `release_package`: a payment that was "Not received" holds nothing.
    RETURN jsonb_build_object('status', 'supplier_paid');
  END IF;

  -- From here on everything is written, or nothing.
  -- The package's total is the agreed one. A quote of this shop is no longer there to accept or to book from.
  UPDATE public.vendor_proposals
     SET status = 'superseded', updated_at = now()
   WHERE event_id = p_event_id AND vendor_profile_id = v_shop AND status = 'accepted';
  GET DIAGNOSTICS v_retired = ROW_COUNT;
  UPDATE public.vendor_proposals
     SET status = 'superseded', updated_at = now()
   WHERE event_id = p_event_id AND vendor_profile_id = v_shop AND status IN ('sent', 'viewed');

  IF v_row.vendor_id IS NOT NULL THEN
    v_before := jsonb_build_object(
      'category', v_row.category, 'category_key', v_row.category_key,
      'service_id', v_row.service_id, 'service_time_slot_id', v_row.service_time_slot_id,
      -- Changes agreed for an earlier booking of this supplier. They belong to that booking, not to the package's total.
      'agreed_changes', (SELECT COALESCE(jsonb_agg(to_jsonb(li) ORDER BY li.created_at), '[]'::jsonb)
                           FROM public.event_vendor_line_items li WHERE li.vendor_id = v_row.vendor_id AND li.is_change_delta));
    -- Its own price, unless that price came from a quote that is over, or from a package.
    IF v_retired = 0 AND v_row.package_role IS NULL THEN
      v_before := v_before || jsonb_build_object(
        'status', v_row.status, 'total_cost_php', v_row.total_cost_php, 'pricing_basis', v_row.pricing_basis, 'agreed_hours', v_row.agreed_hours,
        'pax_quote_base', v_row.pax_quote_base, 'pax_surcharge_php', v_row.pax_surcharge_php, 'cost_basis_pax', v_row.cost_basis_pax);
    END IF;
  END IF;

  INSERT INTO public.event_vendor_packages
    (event_id, package_id, status, customizations_json, remaining_consumable_centavos, total_locked_centavos, locked_at, main_line_before)
  VALUES
    (p_event_id, p_package_id, CASE WHEN p_ask THEN 'considering' ELSE 'locked' END, COALESCE(p_booking -> 'customizations_json', '{}'::jsonb),
     COALESCE((p_booking ->> 'remaining_consumable_centavos')::BIGINT, 0), COALESCE((p_booking ->> 'total_locked_centavos')::BIGINT, 0),
     CASE WHEN p_ask THEN NULL ELSE now() END, v_before)
  RETURNING booking_id INTO v_booking;

  SELECT l INTO v_line FROM jsonb_array_elements(p_lines) l WHERE l ->> 'role' = 'anchor';
  IF v_row.vendor_id IS NULL THEN
    INSERT INTO public.event_vendors
      (event_id, vendor_name, contact_email, contact_phone, category, status, marketplace_vendor_id, event_vendor_package_id, package_role,
       package_item_id, total_cost_php, notes, lock_request_state, lock_requested_at, lock_requested_by_user_id)
    VALUES
      (p_event_id, p_supplier ->> 'vendor_name', p_supplier ->> 'contact_email', p_supplier ->> 'contact_phone',
       (v_line ->> 'category')::public.vendor_category, v_status, v_shop, v_booking, 'anchor',
       (v_line ->> 'item_id')::UUID, v_total, v_line ->> 'notes',
       CASE WHEN p_ask THEN 'pending' END, CASE WHEN p_ask THEN now() END, CASE WHEN p_ask THEN p_actor END)
    RETURNING vendor_id INTO v_main;
  ELSE
    v_main := v_row.vendor_id;
    DELETE FROM public.event_vendor_line_items WHERE vendor_id = v_main AND is_change_delta;
    PERFORM set_config('setnayan.package_credit_rpc', 'on', true);
    UPDATE public.event_vendors
       SET event_vendor_package_id = v_booking, package_role = 'anchor', package_item_id = (v_line ->> 'item_id')::UUID,
           total_cost_php = v_total, status = v_status,
           category = (v_line ->> 'category')::public.vendor_category,
           category_key = CASE WHEN category = (v_line ->> 'category')::public.vendor_category THEN category_key END,
           -- The package is asked for, not one card at one time, and its total follows no head count of an older quote.
           service_id = NULL, service_time_slot_id = NULL,
           pricing_basis = NULL, agreed_hours = NULL, pax_quote_base = NULL, pax_surcharge_php = NULL, cost_basis_pax = NULL,
           contact_email = COALESCE(contact_email, p_supplier ->> 'contact_email'),
           contact_phone = COALESCE(contact_phone, p_supplier ->> 'contact_phone'),
           notes = COALESCE(notes, v_line ->> 'notes'),
           lock_request_state = CASE WHEN p_ask THEN 'pending' ELSE lock_request_state END,
           lock_requested_at = CASE WHEN p_ask THEN now() ELSE lock_requested_at END,
           lock_requested_by_user_id = CASE WHEN p_ask THEN p_actor ELSE lock_requested_by_user_id END,
           updated_at = now()
     WHERE vendor_id = v_main;
    PERFORM set_config('setnayan.package_credit_rpc', 'off', true);
  END IF;

  -- The other lines. One left over from an earlier round of this package is used again, so none stands there twice.
  FOR v_line IN SELECT l FROM jsonb_array_elements(p_lines) l WHERE l ->> 'role' = 'covered' LOOP
    UPDATE public.event_vendors ev
       SET event_vendor_package_id = v_booking, status = v_status, archived_at = NULL, archived_by_lock_of = NULL, updated_at = now()
     WHERE ev.vendor_id = (
       SELECT old.vendor_id FROM public.event_vendors old
         JOIN public.event_vendor_packages b ON b.booking_id = old.event_vendor_package_id AND b.status <> 'locked'
        WHERE old.event_id = p_event_id AND old.marketplace_vendor_id = v_shop AND old.package_role = 'covered'
          AND old.package_item_id = (v_line ->> 'item_id')::UUID AND old.status = 'considering' AND old.event_vendor_package_id <> v_booking
          AND NOT EXISTS (SELECT 1 FROM public.event_vendor_payments p WHERE p.vendor_id = old.vendor_id)
        ORDER BY old.created_at DESC LIMIT 1);
    IF NOT FOUND THEN
      INSERT INTO public.event_vendors
        (event_id, vendor_name, contact_email, contact_phone, category, status, marketplace_vendor_id, event_vendor_package_id, package_role, package_item_id, notes)
      VALUES
        (p_event_id, p_supplier ->> 'vendor_name', p_supplier ->> 'contact_email', p_supplier ->> 'contact_phone',
         (v_line ->> 'category')::public.vendor_category, v_status, v_shop, v_booking, 'covered', (v_line ->> 'item_id')::UUID, v_line ->> 'notes');
    END IF;
  END LOOP;

  UPDATE public.event_vendor_packages SET primary_event_vendor_id = v_main WHERE booking_id = v_booking;
  RETURN jsonb_build_object('status', CASE WHEN p_ask THEN 'asked' ELSE 'booked' END, 'booking_id', v_booking, 'main_line', v_main);
EXCEPTION
  WHEN unique_violation THEN   -- everything above is taken back
    GET STACKED DIAGNOSTICS v_rule = CONSTRAINT_NAME;
    IF v_rule IN ('event_vendors_hard_single_lock_uniq', 'event_vendors_one_pending_lock_request_per_group_uniq') THEN
      RETURN jsonb_build_object('status', 'category_taken');
    END IF;
    RAISE;
END;
$function$;
REVOKE ALL ON FUNCTION public.book_package(UUID, UUID, UUID, JSONB, JSONB, JSONB, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_package(UUID, UUID, UUID, JSONB, JSONB, JSONB, BOOLEAN) TO service_role;

-- ── the ask of a package ended without a yes ────────────────────────────────

CREATE OR REPLACE FUNCTION public.package_ask_ended()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_before JSONB;
BEGIN
  SELECT main_line_before INTO v_before FROM public.event_vendor_packages
   WHERE booking_id = NEW.event_vendor_package_id AND status = 'considering' FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;
  -- The other lines were only there for the package. They are put away, not removed, and come back if it is asked for again.
  UPDATE public.event_vendors
     SET archived_at = now(), updated_at = now()
   WHERE event_vendor_package_id = NEW.event_vendor_package_id AND package_role = 'covered'
     AND status = 'considering' AND archived_at IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.event_vendor_payments p WHERE p.vendor_id = event_vendors.vendor_id);
  PERFORM set_config('setnayan.package_credit_rpc', 'on', true);
  UPDATE public.event_vendors
     SET event_vendor_package_id = NULL, package_role = NULL, package_item_id = NULL,
         status = COALESCE((v_before ->> 'status')::public.vendor_status, 'considering'),
         total_cost_php = (v_before ->> 'total_cost_php')::NUMERIC,
         category = COALESCE((v_before ->> 'category')::public.vendor_category, category),
         category_key = COALESCE(v_before ->> 'category_key', category_key),
         -- A card or a time the shop has taken away since then is not brought back.
         service_id = (SELECT vs.vendor_service_id FROM public.vendor_services vs WHERE vs.vendor_service_id = (v_before ->> 'service_id')::UUID),
         service_time_slot_id = (SELECT s.slot_id FROM public.vendor_service_time_slots s WHERE s.slot_id = (v_before ->> 'service_time_slot_id')::UUID),
         pricing_basis = v_before ->> 'pricing_basis',
         agreed_hours = (v_before ->> 'agreed_hours')::NUMERIC,
         pax_quote_base = (v_before ->> 'pax_quote_base')::INTEGER,
         pax_surcharge_php = (v_before ->> 'pax_surcharge_php')::INTEGER,
         cost_basis_pax = (v_before ->> 'cost_basis_pax')::INTEGER,
         notes = CASE WHEN notes LIKE 'Package: %' THEN NULL ELSE notes END,
         updated_at = now()
   WHERE vendor_id = NEW.vendor_id;
  PERFORM set_config('setnayan.package_credit_rpc', 'off', true);
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.package_ask_ended() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS event_vendors_package_ask_ended ON public.event_vendors;
CREATE TRIGGER event_vendors_package_ask_ended
  AFTER UPDATE OF lock_request_state ON public.event_vendors
  FOR EACH ROW
  WHEN (OLD.lock_request_state = 'pending' AND NEW.lock_request_state IN ('declined', 'cancelled', 'expired')
        AND NEW.package_role = 'anchor' AND NEW.event_vendor_package_id IS NOT NULL
        AND NEW.status IN ('considering', 'shortlisted'))
  EXECUTE FUNCTION public.package_ask_ended();
