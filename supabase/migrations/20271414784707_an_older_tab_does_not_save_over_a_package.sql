-- An older tab does not save over a package.
--
-- `save_vendor_package` takes one more, optional, key in p_package: `opened_version`, the `updated_at` the page read when
-- it opened the package. If the package was saved since then, the answer is `changed_since` and nothing is written. A
-- save that does not send it goes as before. An `ok` says the new version, for the next save of the same page. The rest is the function that runs today; its grants stay.

CREATE OR REPLACE FUNCTION public.save_vendor_package(p_vendor_profile_id uuid, p_package_id uuid, p_package jsonb, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_row     public.vendor_packages%ROWTYPE;
  v_new     public.vendor_packages%ROWTYPE;
  v_id      UUID := p_package_id;
  v_kept    INTEGER;
  v_rows    INTEGER;
  v_item    JSONB;
  v_option  JSONB;
  v_item_id UUID;
  v_opt_id  UUID;
  v_parent  UUID;
  v_options JSONB := '{}'::jsonb;   -- the draft's name for a choice → the id written for it
  v_order   INTEGER;
BEGIN
  IF auth.uid() IS NULL
     OR NOT (p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR (SELECT public.is_admin())) THEN
    RAISE EXCEPTION 'save_vendor_package: NOT_YOUR_SHOP' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_package) IS DISTINCT FROM 'object'
     OR (p_items IS NULL AND p_package_id IS NULL)
     OR (p_items IS NOT NULL AND (jsonb_typeof(p_items) <> 'array' OR p_items = '[]'::jsonb)) THEN   -- never an empty package
    RAISE EXCEPTION 'save_vendor_package: BAD_INPUT' USING ERRCODE = '22023';
  END IF;

  IF p_package_id IS NOT NULL THEN
    SELECT * INTO v_row
      FROM public.vendor_packages
     WHERE package_id = p_package_id AND vendor_profile_id = p_vendor_profile_id
       FOR UPDATE;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('status', 'not_found');
    END IF;
    -- Saved somewhere else since this page opened it: the page says so, and nothing is written over.
    IF p_package ? 'opened_version' AND (p_package ->> 'opened_version')::TIMESTAMPTZ IS DISTINCT FROM v_row.updated_at THEN
      RETURN jsonb_build_object('status', 'changed_since');
    END IF;
  END IF;

  -- Only the named columns; anything else in the object is not read.
  v_new := v_row;
  v_new.package_name               := p_package ->> 'package_name';
  v_new.total_price_centavos       := (p_package ->> 'total_price_centavos')::BIGINT;
  v_new.consumable_budget_centavos := (p_package ->> 'consumable_budget_centavos')::BIGINT;
  v_new.is_consumable_flexible     := (p_package ->> 'is_consumable_flexible')::BOOLEAN;
  v_new.includes_setnayan_gift     := (p_package ->> 'includes_setnayan_gift')::BOOLEAN;
  v_new.gift_pack_code             := p_package ->> 'gift_pack_code';
  -- The two bundle columns are named only for a bundle.
  v_new.extra_discount_centavos := CASE WHEN p_package ? 'extra_discount_centavos'
    THEN (p_package ->> 'extra_discount_centavos')::BIGINT ELSE COALESCE(v_row.extra_discount_centavos, 0) END;
  v_new.payment_schedule_json := CASE WHEN p_package ? 'payment_schedule_json'
    THEN NULLIF(p_package -> 'payment_schedule_json', 'null'::jsonb) ELSE v_row.payment_schedule_json END;

  IF p_package_id IS NULL THEN
    INSERT INTO public.vendor_packages
      (vendor_profile_id, package_name, total_price_centavos, consumable_budget_centavos, is_consumable_flexible,
       includes_setnayan_gift, gift_pack_code, extra_discount_centavos, payment_schedule_json,
       primary_canonical_service, vendor_service_id, is_active)
    VALUES
      (p_vendor_profile_id, v_new.package_name, v_new.total_price_centavos, v_new.consumable_budget_centavos, v_new.is_consumable_flexible,
       v_new.includes_setnayan_gift, v_new.gift_pack_code, v_new.extra_discount_centavos, v_new.payment_schedule_json,
       p_package ->> 'primary_canonical_service', (p_package ->> 'vendor_service_id')::UUID, FALSE)
    RETURNING package_id INTO v_id;
  ELSE
    v_kept := public.package_bookings_to_keep(p_package_id);
    IF v_kept IS NULL THEN
      RAISE EXCEPTION 'save_vendor_package: BOOKINGS_NOT_COUNTED' USING ERRCODE = '42501';
    END IF;
    -- What a couple booked stays: a booked package takes a new name (and a bundle's own plan) and nothing else.
    IF v_kept > 0 AND (
         p_items IS NOT NULL
      OR (v_new.total_price_centavos, v_new.consumable_budget_centavos, v_new.is_consumable_flexible,
          v_new.includes_setnayan_gift, v_new.gift_pack_code, v_new.extra_discount_centavos)
         IS DISTINCT FROM
         (v_row.total_price_centavos, v_row.consumable_budget_centavos, v_row.is_consumable_flexible,
          v_row.includes_setnayan_gift, v_row.gift_pack_code, v_row.extra_discount_centavos)) THEN
      RETURN jsonb_build_object('status', 'booked');
    END IF;
    UPDATE public.vendor_packages
       SET package_name = v_new.package_name, total_price_centavos = v_new.total_price_centavos,
           consumable_budget_centavos = v_new.consumable_budget_centavos, is_consumable_flexible = v_new.is_consumable_flexible,
           includes_setnayan_gift = v_new.includes_setnayan_gift, gift_pack_code = v_new.gift_pack_code,
           extra_discount_centavos = v_new.extra_discount_centavos, payment_schedule_json = v_new.payment_schedule_json
     WHERE package_id = p_package_id AND vendor_profile_id = p_vendor_profile_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows <> 1 THEN
      RAISE EXCEPTION 'save_vendor_package: NOT_SAVED' USING ERRCODE = '42501';
    END IF;
    IF p_items IS NOT NULL THEN
      DELETE FROM public.vendor_package_items WHERE package_id = p_package_id;   -- their choices go with them
    END IF;
  END IF;

  -- One statement per line: the follow-up rules must see the lines written before.
  FOR v_item IN SELECT e FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb)) WITH ORDINALITY AS t(e, o) ORDER BY o LOOP
    v_parent := NULL;
    IF v_item ->> 'parent_option_ref' IS NOT NULL THEN
      v_parent := (v_options ->> (v_item ->> 'parent_option_ref'))::UUID;
      IF v_parent IS NULL THEN   -- never written as a line of its own, which every couple would see
        RAISE EXCEPTION 'save_vendor_package: PARENT_CHOICE_MISSING' USING ERRCODE = '22023';
      END IF;
    END IF;
    INSERT INTO public.vendor_package_items
      (package_id, canonical_service, service_description, is_default_included, is_required, replacement_value_centavos,
       display_order, parent_option_id, pick_min, pick_max, max_extra_hours, vendor_service_id)
    VALUES
      (v_id, v_item ->> 'canonical_service', v_item ->> 'service_description', (v_item ->> 'is_default_included')::BOOLEAN,
       (v_item ->> 'is_required')::BOOLEAN, (v_item ->> 'replacement_value_centavos')::BIGINT,
       (v_item ->> 'display_order')::INTEGER, v_parent, (v_item ->> 'pick_min')::INTEGER, (v_item ->> 'pick_max')::INTEGER,
       (v_item ->> 'max_extra_hours')::INTEGER, (v_item ->> 'vendor_service_id')::UUID)
    RETURNING item_id INTO v_item_id;

    FOR v_option, v_order IN
      SELECT e, (o - 1)::INTEGER FROM jsonb_array_elements(COALESCE(v_item -> 'options', '[]'::jsonb)) WITH ORDINALITY AS t(e, o) ORDER BY o
    LOOP
      INSERT INTO public.vendor_package_item_options
        (item_id, option_label, price_delta_centavos, is_default, is_available, display_order)
      VALUES
        (v_item_id, v_option ->> 'option_label', (v_option ->> 'price_delta_centavos')::BIGINT,
         (v_option ->> 'is_default')::BOOLEAN, (v_option ->> 'is_available')::BOOLEAN, v_order)
      RETURNING option_id INTO v_opt_id;
      v_options := v_options || jsonb_build_object(v_option ->> 'ref', v_opt_id);
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object('status', 'ok', 'package_id', v_id,
    'version', (SELECT p.updated_at FROM public.vendor_packages p WHERE p.package_id = v_id));
END;
$function$;
