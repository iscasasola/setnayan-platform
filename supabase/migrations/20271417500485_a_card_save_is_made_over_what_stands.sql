-- A CARD SAVE IS MADE OVER WHAT STANDS (31 Dec 2026).
--
-- Why: two people of one shop can have the same service card open. The save writes the whole card, so the one who saved
-- last put every part they had not touched back to what it was when they opened it. The app now works each save out from
-- what the card holds at that moment (apps/web/lib/card-merge.ts). These two functions are the database's half: one
-- reads the whole card in one look, the other writes it only if nothing moved since that look.
--
-- ① vendor_card_as_it_stands(shop, card): every part of the card the maker edits, in one statement, and `seen`, a short
--    check sum of exactly those parts (`updated_at` rides beside it, for Marketing's own save). NULL when the shop has no such card.
-- ② save_vendor_card(...): locks the card, asks ① again, and refuses with 'card_moved' when `p_seen` is not what stands
--    now; the app then reads again and works the save out again. Otherwise it saves through save_vendor_service, which is
--    NOT redefined here, and writes in the same transaction the parts the app used to write around it: the gift pack, how
--    it books, the description and video link, the extras, the terms on the first payment, and the pay plan the card
--    follows. A key missing from p_fields, or p_addons / p_plan NULL, leaves that part alone.
--    An edit with no `p_seen` is refused: it could only be written over something nobody looked at. A new card has none.
--
-- No table, column, policy or trigger changes. Both are for the server only (service_role), as save_vendor_service is.

BEGIN;

CREATE OR REPLACE FUNCTION public.vendor_card_as_it_stands(p_vendor_profile_id uuid, p_service_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT parts || jsonb_build_object('seen', md5(parts::text), 'updated_at', card.updated_at)
  FROM (
    SELECT s.updated_at, jsonb_build_object(
      'card', jsonb_build_object(
        'title', s.title, 'description', s.description, 'video_url', s.video_url,
        'primary_photo_r2_key', s.primary_photo_r2_key, 'showcase_photo_r2_keys', to_jsonb(s.showcase_photo_r2_keys),
        'showcase_video_r2_key', s.showcase_video_r2_key,
        'pricing_basis', s.pricing_basis, 'starting_price_php', s.starting_price_php,
        'base_pax', s.base_pax, 'added_pax_price_php', s.added_pax_price_php,
        'per_pax_price_php', s.per_pax_price_php, 'min_pax', s.min_pax,
        'hour_base_php', s.hour_base_php, 'min_hours', s.min_hours, 'extra_hour_php', s.extra_hour_php,
        'unit_word', s.unit_word, 'unit_base_php', s.unit_base_php, 'initial_units', s.initial_units,
        'extra_unit_php', s.extra_unit_php, 'price_max', s.price_max,
        'crew_size', s.crew_size, 'crew_meal_included', s.crew_meal_included,
        'transport_included', s.transport_included, 'transport_flat_fee_php', s.transport_flat_fee_php,
        'recommended_lead_time_months', s.recommended_lead_time_months,
        'last_minute_end_months', s.last_minute_end_months, 'last_minute_surcharge_pct', s.last_minute_surcharge_pct,
        'daily_capacity', s.daily_capacity, 'availability_style', s.availability_style,
        'order_lead_days', s.order_lead_days, 'usual_prep_days', s.usual_prep_days,
        'includes_setnayan_gift', s.includes_setnayan_gift, 'gift_pack_code', s.gift_pack_code,
        'coverage_id', s.coverage_id, 'branch_id', s.branch_id, 'pay_plan_id', s.pay_plan_id,
        'is_active', s.is_active),
      'inclusions', (SELECT COALESCE(jsonb_agg(jsonb_build_object('label', i.label, 'worth_php', i.worth_php) ORDER BY i.sort_order, i.id), '[]'::jsonb)
                       FROM public.vendor_service_inclusions i WHERE i.vendor_service_id = s.vendor_service_id),
      'discounts', (SELECT COALESCE(jsonb_agg(jsonb_build_object('discount_type', d.discount_type, 'rate', d.rate, 'unit', d.unit,
                                    'min_lead_months', d.min_lead_months, 'expires_at', d.expires_at, 'conditions_md', d.conditions_md) ORDER BY d.sort_order, d.id), '[]'::jsonb)
                      FROM public.vendor_service_discounts d WHERE d.vendor_service_id = s.vendor_service_id),
      'brackets', (SELECT COALESCE(jsonb_agg(jsonb_build_object('min_pax', b.min_pax, 'max_pax', b.max_pax, 'price_php', b.price_php) ORDER BY b.sort_order, b.id), '[]'::jsonb)
                     FROM public.vendor_service_price_brackets b WHERE b.vendor_service_id = s.vendor_service_id),
      'links', (SELECT COALESCE(jsonb_agg(l.linked_canonical_service ORDER BY l.display_order, l.linked_canonical_service), '[]'::jsonb)
                  FROM public.vendor_service_links l WHERE l.vendor_service_id = s.vendor_service_id),
      'addons', (SELECT COALESCE(jsonb_agg(jsonb_build_object('label', a.label, 'from_price_php', a.from_price_php) ORDER BY a.sort_order, a.id), '[]'::jsonb)
                   FROM public.vendor_service_addons a WHERE a.vendor_service_id = s.vendor_service_id),
      'schedule', (SELECT COALESCE(jsonb_agg(jsonb_build_object('label', p.label, 'amount_kind', p.amount_kind, 'percent_bps', p.percent_bps,
                                   'amount_centavos', p.amount_centavos, 'due_anchor', p.due_anchor, 'due_offset_days', p.due_offset_days,
                                   'cancellation_terms', p.cancellation_terms, 'downpayment_non_refundable', p.downpayment_non_refundable,
                                   'refund_window_days', p.refund_window_days, 'no_show_forfeit', p.no_show_forfeit) ORDER BY p.seq, p.schedule_item_id), '[]'::jsonb)
                     FROM public.vendor_service_payment_schedules p WHERE p.vendor_service_id = s.vendor_service_id)
    ) AS parts
    FROM public.vendor_services s
    WHERE s.vendor_service_id = p_service_id
      AND s.vendor_profile_id = p_vendor_profile_id
  ) card
$function$;

COMMENT ON FUNCTION public.vendor_card_as_it_stands(uuid, uuid) IS
  'One look at every part of a service card the maker edits, and `seen`, the check sum save_vendor_card compares. Server only.';

CREATE OR REPLACE FUNCTION public.save_vendor_card(
  p_vendor_profile_id uuid, p_service_id uuid, p_seen text, p_fields jsonb, p_links jsonb, p_schedule jsonb,
  p_discounts jsonb, p_brackets jsonb, p_inclusions jsonb, p_publish boolean, p_addons jsonb DEFAULT NULL,
  -- { pay_plan_id, save_as, items, also }: the plan the card follows (null = none), a new plan's name, a plan's new
  -- payments (every card on it follows), and other cards of the shop it is put on too.
  p_plan jsonb DEFAULT NULL)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_id   uuid;
  v_plan uuid := (p_plan->>'pay_plan_id')::uuid;
  v_also uuid[] := ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_plan->'also', '[]'::jsonb))::uuid);
BEGIN
  IF p_service_id IS NOT NULL AND p_seen IS NULL THEN
    RAISE EXCEPTION 'This card was open since before an update. Reload it, then change it again.' USING ERRCODE = 'check_violation';
  END IF;

  -- The plan first, then the cards: nobody starts to follow a plan while it is being changed.
  PERFORM 1 FROM public.vendor_pay_plans
    WHERE pay_plan_id = v_plan AND vendor_profile_id = p_vendor_profile_id AND retired_at IS NULL
    FOR UPDATE;
  -- This card, and every other card whose payments this save rewrites, always in one order: two saves wait for each other.
  PERFORM 1 FROM public.vendor_services
    WHERE vendor_profile_id = p_vendor_profile_id
      AND (vendor_service_id = p_service_id OR vendor_service_id = ANY (v_also)
           OR (p_plan ? 'items' AND pay_plan_id = v_plan))
    ORDER BY vendor_service_id
    FOR UPDATE;

  IF p_service_id IS NOT NULL THEN
    PERFORM 1 FROM public.vendor_services
      WHERE vendor_service_id = p_service_id AND vendor_profile_id = p_vendor_profile_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Service not found.' USING ERRCODE = 'no_data_found';
    END IF;
    IF p_seen IS DISTINCT FROM (public.vendor_card_as_it_stands(p_vendor_profile_id, p_service_id) ->> 'seen') THEN
      RAISE EXCEPTION 'card_moved' USING ERRCODE = 'check_violation';
    END IF;
    -- A card gives one gift: the shop's own pack comes off before the save can put the Setnayan gift on.
    IF p_fields ? 'gift_pack_code' AND p_fields->>'gift_pack_code' IS NULL THEN
      UPDATE public.vendor_services SET gift_pack_code = NULL
        WHERE vendor_service_id = p_service_id AND gift_pack_code IS NOT NULL;
    END IF;
  END IF;

  v_id := public.save_vendor_service(p_vendor_profile_id, p_service_id, p_fields, p_links, p_schedule,
                                     p_discounts, p_brackets, p_inclusions, p_publish);

  IF p_fields ?| ARRAY['gift_pack_code', 'availability_style', 'order_lead_days', 'usual_prep_days', 'description', 'video_url'] THEN
    UPDATE public.vendor_services SET
      gift_pack_code     = CASE WHEN p_fields ? 'gift_pack_code' THEN NULLIF(p_fields->>'gift_pack_code', '') ELSE gift_pack_code END,
      availability_style = CASE WHEN p_fields ? 'availability_style' THEN p_fields->>'availability_style' ELSE availability_style END,
      order_lead_days    = CASE WHEN p_fields ? 'order_lead_days' THEN (p_fields->>'order_lead_days')::int ELSE order_lead_days END,
      usual_prep_days    = CASE WHEN p_fields ? 'usual_prep_days' THEN (p_fields->>'usual_prep_days')::int ELSE usual_prep_days END,
      description        = CASE WHEN p_fields ? 'description' THEN p_fields->>'description' ELSE description END,
      video_url          = CASE WHEN p_fields ? 'video_url' THEN p_fields->>'video_url' ELSE video_url END
    WHERE vendor_service_id = v_id;
  END IF;

  -- The terms on the first payment: save_vendor_service replaces the payments without them.
  UPDATE public.vendor_service_payment_schedules p SET
    cancellation_terms         = NULLIF(e->>'cancellation_terms', ''),
    downpayment_non_refundable = COALESCE((e->>'downpayment_non_refundable')::boolean, FALSE),
    refund_window_days         = (e->>'refund_window_days')::int,
    no_show_forfeit            = COALESCE((e->>'no_show_forfeit')::boolean, FALSE)
  FROM jsonb_array_elements(COALESCE(p_schedule, '[]'::jsonb)) AS e
  WHERE p.vendor_service_id = v_id AND p.seq = 0 AND (e->>'seq')::int = 0;

  IF p_addons IS NOT NULL THEN
    DELETE FROM public.vendor_service_addons
      WHERE vendor_service_id = v_id AND vendor_profile_id = p_vendor_profile_id;
    INSERT INTO public.vendor_service_addons (vendor_service_id, vendor_profile_id, label, from_price_php, sort_order)
    SELECT v_id, p_vendor_profile_id, e->>'label', (e->>'from_price_php')::int, COALESCE((e->>'sort_order')::int, 0)
    FROM jsonb_array_elements(p_addons) AS e;
  END IF;

  -- The pay plan. apply_vendor_pay_plan copies a plan's payments onto the cards and marks them as following it.
  IF p_plan IS NOT NULL THEN
    IF p_plan->>'save_as' IS NOT NULL THEN
      INSERT INTO public.vendor_pay_plans (vendor_profile_id, name, items)
        VALUES (p_vendor_profile_id, p_plan->>'save_as', p_plan->'items')
        RETURNING pay_plan_id INTO v_plan;
    ELSIF p_plan ? 'items' THEN
      UPDATE public.vendor_pay_plans SET items = p_plan->'items', updated_at = now()
        WHERE pay_plan_id = v_plan AND vendor_profile_id = p_vendor_profile_id AND retired_at IS NULL;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'That pay plan is not one of yours.' USING ERRCODE = 'no_data_found';
      END IF;
      v_also := v_also || ARRAY(SELECT vendor_service_id FROM public.vendor_services
                                 WHERE vendor_profile_id = p_vendor_profile_id AND pay_plan_id = v_plan);
    END IF;
    IF v_plan IS NULL THEN
      UPDATE public.vendor_services SET pay_plan_id = NULL WHERE vendor_service_id = v_id AND pay_plan_id IS NOT NULL;
    ELSE
      PERFORM public.apply_vendor_pay_plan(p_vendor_profile_id, v_plan, v_id || v_also);
    END IF;
  END IF;

  RETURN v_id;
END;
$function$;

COMMENT ON FUNCTION public.save_vendor_card(uuid, uuid, text, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, boolean, jsonb, jsonb) IS
  'The maker''s one card save, in one transaction: refused with card_moved when the card is not what the save was worked out from (p_seen, from vendor_card_as_it_stands). Server only.';

REVOKE ALL ON FUNCTION public.vendor_card_as_it_stands(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vendor_card_as_it_stands(uuid, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.save_vendor_card(uuid, uuid, text, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, boolean, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_vendor_card(uuid, uuid, text, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, boolean, jsonb, jsonb) TO service_role;

COMMIT;
