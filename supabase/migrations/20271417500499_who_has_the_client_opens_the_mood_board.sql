-- Whoever handles the event for a shop opens its mood board as the shop's owner does: a Shop Manager, and the person who
-- has the client (`may_change_client`). Nothing more is returned than before, and only for a shop on that event. Everybody
-- else of the shop reads nothing here. The board opens once the shop is booked, as its page says; a booking that is
-- delivered or complete stays open.
CREATE OR REPLACE FUNCTION public.get_vendor_mood_board(p_event_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_vendor_profile_id uuid;
  v_event record;
  v_inspirations jsonb;
BEGIN
  -- ⟵ CHANGED (…499): the shop booked on this event that the caller may work for: its owner, a Shop Manager, or whoever has
  -- this client (`may_change_client`). A Helper, Marketing and Event Crew are none of these.
  SELECT ev.marketplace_vendor_id INTO v_vendor_profile_id
  FROM event_vendors ev
  WHERE ev.event_id = p_event_id
    AND public.may_change_client(ev.marketplace_vendor_id, p_event_id)
    AND ev.status::text = ANY (public.booked_event_vendor_statuses())
  ORDER BY ev.created_at
  LIMIT 1;

  IF v_vendor_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_booked';
  END IF;

  -- ── ⛔ THE BOOKING FEE UNLOCKS THE EVENT — IN SQL (2026-09-20) ────────────
  -- Mirrors the page gate #5738 put in front of this RPC's ONLY caller. The
  -- switch is `platform_settings.fee_unlocks_event_enforced`; while it is NULL
  -- or FALSE this call returns 'unlocked' and the line below is a no-op, so the
  -- function is byte-identical to today. `TRUE` is the `booked` argument
  -- because `resolveEventFeeGate` is called here with its default (booked),
  -- exactly as the page does.
  -- ⟵ CHANGED (…499): asked of that shop, not of the first shop the caller belongs to.
  IF public.vendor_event_fee_gate_stage_for_shop(p_event_id, v_vendor_profile_id, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  SELECT
    e.display_name,
    e.role_palette,
    e.reception_design,
    e.mood_board_updated_at,
    e.moodboard_theme_name,
    e.moodboard_theme_description,
    e.moodboard_style_family
  INTO v_event
  FROM events e
  WHERE e.event_id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'event_not_found';
  END IF;

  SELECT jsonb_agg(
    jsonb_build_object(
      'slot_key',      ia.slot_key,
      'slot_position', ia.slot_position,
      'image_url',     ia.image_url
    ) ORDER BY ia.slot_position
  ) INTO v_inspirations
  FROM event_inspiration_assets ia
  WHERE ia.event_id = p_event_id
    AND ia.removed_at IS NULL;

  RETURN jsonb_build_object(
    'display_name',              v_event.display_name,
    'role_palette',              COALESCE(v_event.role_palette,     '{}'::jsonb),
    'reception_design',          COALESCE(v_event.reception_design, '{}'::jsonb),
    'mood_board_updated_at',     v_event.mood_board_updated_at,
    'theme_name',                v_event.moodboard_theme_name,
    'theme_description',         v_event.moodboard_theme_description,
    'style_family',              v_event.moodboard_style_family,
    'inspirations',              COALESCE(v_inspirations,           '[]'::jsonb)
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.vendor_begin_inspiration_suggestion(p_event_id uuid, p_slot_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_booking  UUID;
  v_profile  UUID;
  v_label    TEXT;
  v_waiting  INT;
  v_id       UUID;
BEGIN
  IF p_event_id IS NULL OR p_slot_key IS NULL OR auth.uid() IS NULL THEN
    RETURN jsonb_build_object('status', 'bad_input');
  END IF;

  -- BOOKED on this event, by a shop the caller may work this client for (⟵ …499: its owner, a Shop Manager, whoever has the client).
  IF NOT EXISTS (
    SELECT 1 FROM public.event_vendors ev
    WHERE ev.event_id = p_event_id
      AND public.may_change_client(ev.marketplace_vendor_id, p_event_id)
      AND ev.status::text = ANY (public.booked_event_vendor_statuses())
  ) THEN
    RAISE EXCEPTION 'not_booked' USING ERRCODE = '42501';
  END IF;

  -- …whose services dress THIS part (the ONE slot→trade map, mirrored above).
  SELECT ev.vendor_id, vp.vendor_profile_id, COALESCE(NULLIF(btrim(vp.business_name), ''), 'Your supplier')
    INTO v_booking, v_profile, v_label
  FROM public.event_vendors ev
  JOIN public.vendor_profiles vp ON vp.vendor_profile_id = ev.marketplace_vendor_id
  WHERE ev.event_id = p_event_id
    AND public.may_change_client(ev.marketplace_vendor_id, p_event_id)
    AND ev.status::text = ANY (public.booked_event_vendor_statuses())
    AND COALESCE(vp.services, ARRAY[]::TEXT[]) && public.inspiration_suggestion_services(p_slot_key)
  ORDER BY ev.created_at
  LIMIT 1;
  IF v_booking IS NULL THEN
    RETURN jsonb_build_object('status', 'wrong_trade');
  END IF;

  -- The same door as get_vendor_mood_board: the booking fee unlocks the event (⟵ …499: asked of this shop).
  IF public.vendor_event_fee_gate_stage_for_shop(p_event_id, v_profile, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  -- Up to THREE waiting per part per shop. A row still being screened counts
  -- for ten minutes (an upload in flight), then stops counting.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_event_id::TEXT || ':' || p_slot_key || ':' || v_profile::TEXT, 0));
  SELECT count(*) INTO v_waiting
  FROM public.event_inspiration_suggestions s
  WHERE s.event_id = p_event_id
    AND s.slot_key = p_slot_key
    AND s.vendor_profile_id = v_profile
    AND (s.state = 'waiting' OR (s.state = 'screening' AND s.created_at > NOW() - INTERVAL '10 minutes'));
  IF v_waiting >= 3 THEN
    RETURN jsonb_build_object('status', 'full');
  END IF;

  INSERT INTO public.event_inspiration_suggestions
    (event_id, event_vendor_id, vendor_profile_id, shop_label, slot_key, state, suggested_by_user_id)
  VALUES
    (p_event_id, v_booking, v_profile, v_label, p_slot_key, 'screening', auth.uid())
  RETURNING suggestion_id INTO v_id;

  RETURN jsonb_build_object(
    'status', 'ok',
    'suggestion_id', v_id,
    'vendor_profile_id', v_profile,
    'shop_label', v_label
  );
END;
$function$;
