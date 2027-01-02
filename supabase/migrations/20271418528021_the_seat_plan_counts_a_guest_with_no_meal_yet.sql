-- The seat plan counts a guest who has not chosen a meal.
--
-- `get_vendor_seat_plan` builds each table's meal counts as an object keyed by the meal. A seated guest with no meal chosen made
-- that key NULL, and the whole read failed ("field name must not be null"): the caterer or the coordinator was told the floor
-- plan could not be loaded, for as long as one seated guest had not chosen.
--
-- Changed against 20271416650310, in that one sub-select only: no meal yet is counted as 'unspecified', exactly as
-- `get_vendor_catering_metrics` has always counted it (the supplier reads "Not specified yet"). Grants stay (CREATE OR REPLACE).

CREATE OR REPLACE FUNCTION public.get_vendor_seat_plan(p_event_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_ids         UUID[];
  v_booked_categories   TEXT[];
  v_my_event_vendor_ids UUID[];
  v_not_counted         UUID[];
  v_floor_allowed       BOOLEAN;
  v_dietary_allowed     BOOLEAN;
  v_plan                RECORD;
  v_tables              JSONB;
  v_objects             JSONB;
BEGIN
  -- ── ⛔ THE BOOKING FEE UNLOCKS THE EVENT — IN SQL (2026-09-20) ────────────
  -- Mirrors the page gate #5738 put in front of this RPC's ONLY caller. The
  -- switch is `platform_settings.fee_unlocks_event_enforced`; while it is NULL
  -- or FALSE this call returns 'unlocked' and the line below is a no-op, so the
  -- function is byte-identical to today. `TRUE` is the `booked` argument
  -- because `resolveEventFeeGate` is called here with its default (booked),
  -- exactly as the page does.
  IF public.vendor_event_fee_gate_stage(p_event_id, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  SELECT ARRAY(
    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
    UNION
    SELECT public.current_vendor_ids()
  ) INTO v_profile_ids;
  IF v_profile_ids IS NULL OR COALESCE(array_length(v_profile_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'not_a_vendor' USING ERRCODE = '42501';
  END IF;

  -- Somebody who works their own clients opens this one when it is theirs.
  v_profile_ids := public.shops_that_open_this_client(v_profile_ids, p_event_id);

  SELECT ARRAY_AGG(DISTINCT ev.category::TEXT), ARRAY_AGG(ev.vendor_id)
  INTO v_booked_categories, v_my_event_vendor_ids
  FROM public.event_vendors ev
  WHERE ev.event_id = p_event_id
    AND ev.marketplace_vendor_id = ANY (v_profile_ids)
    AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');
  IF v_booked_categories IS NULL THEN
    RAISE EXCEPTION 'not_booked' USING ERRCODE = '42501';
  END IF;

  -- 🍽 Guests the couple marked "Not counted for" EVERY one of this supplier's booked services (20271302857885).
  v_not_counted := public.guests_not_counted_for_services(p_event_id, v_my_event_vendor_ids);

  v_floor_allowed := v_booked_categories && ARRAY[
    'venue', 'catering', 'cake_maker', 'mobile_bar', 'photobooth',
    'led_screens', 'lights_and_sound', 'reception_decor', 'florist',
    'photographer', 'videographer', 'host_emcee', 'band_dj',
    'string_quartet', 'choir', 'planner_coordinator',
    'gown_designer', 'suit_designer', 'makeup_artist', 'hair_stylist',
    'security',
    -- 🪑 seat_plan_opens_for_booths_performers_and_av (owner, 6 Nov 2026).
    'guest_booth', 'performers', 'av_production'
  ];
  IF NOT v_floor_allowed THEN
    RAISE EXCEPTION 'category_not_floor' USING ERRCODE = '42501';
  END IF;

  v_dietary_allowed := v_booked_categories
    && ARRAY['catering', 'cake_maker', 'mobile_bar', 'venue', 'planner_coordinator'];

  SELECT * INTO v_plan FROM public.event_floor_plan WHERE event_id = p_event_id;
  -- 🪑 suppliers_see_seats_on_the_day: the ONE seat rule, not the switch alone.
  IF NOT FOUND OR NOT public.guests_may_see_seats(p_event_id) THEN
    RAISE EXCEPTION 'not_published' USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(jsonb_agg(t ORDER BY (t ->> 'sort_order')::INT), '[]'::jsonb)
  INTO v_tables
  FROM (
    SELECT jsonb_build_object(
      'table_id', et.table_id,
      'label', et.table_label,
      'table_type', et.table_type::TEXT,
      'capacity', et.capacity,
      -- 🪑 A7-17: the chairs the hosts removed, so the supplier's "seated of seats" is the hosts' own (effectiveCapacity).
      'removed_seats', COALESCE(to_jsonb(et.removed_seats), '[]'::jsonb),
      -- 🔗 A7-16: the hosts' join (iteration 0008 linked tables), so a joined set reads under the group's name and its chairs
      -- are spaced as one chain — exactly as the hosts' plan draws it. Layout only: names no guest.
      'link_group_id', et.link_group_id,
      'link_group_label', et.link_group_label,
      'x', et.x_pos,
      'y', et.y_pos,
      'rotation_deg', et.rotation_deg,
      'sort_order', et.sort_order,
      'seated', (
        SELECT COUNT(*) FROM public.event_seat_assignments a
        WHERE a.table_id = et.table_id
      ),
      'meal_counts', CASE WHEN v_dietary_allowed THEN (
        SELECT COALESCE(jsonb_object_agg(m.pref, m.n), '{}'::jsonb)
        FROM (
          SELECT COALESCE(g.meal_preference::TEXT, 'unspecified') AS pref, COUNT(*) AS n
          FROM public.event_seat_assignments a
          JOIN public.guests g ON g.guest_id = a.guest_id AND g.deleted_at IS NULL AND g.entry_source <> 'self_added_unlisted' AND NOT g.passed_away AND g.represented_by_guest_id IS NULL AND g.guest_id <> ALL (v_not_counted)
          WHERE a.table_id = et.table_id
          GROUP BY COALESCE(g.meal_preference::TEXT, 'unspecified')
        ) m
      ) ELSE NULL END
    ) AS t
    FROM public.event_tables et
    WHERE et.event_id = p_event_id
  ) sub;

  -- Booths across the whole blueprint (reception + cocktail), zone-tagged; the
  -- caller's own booths flagged via their booked event_vendor ids.
  SELECT COALESCE(jsonb_agg(o ORDER BY (o ->> 'label')), '[]'::jsonb)
  INTO v_objects
  FROM (
    SELECT jsonb_build_object(
      'object_id', b.booth_id,
      'zone', b.zone,
      'object_type', b.booth_type,
      'label', b.label,
      'x', b.x_pos,
      'y', b.y_pos,
      -- 🏛 U12: the booth's own footprint (round is one size across: width_m), as the hosts' plan draws it.
      'shape', b.shape,
      'width_m', b.width_m,
      'length_m', b.length_m,
      'is_mine', b.event_vendor_id = ANY (v_my_event_vendor_ids),
      'vendor_name', (
        SELECT ev2.vendor_name FROM public.event_vendors ev2
        WHERE ev2.vendor_id = b.event_vendor_id
      )
    ) AS o
    FROM public.event_floor_booths b
    WHERE b.event_id = p_event_id
  ) sub;

  RETURN jsonb_build_object(
    'published_at', v_plan.published_at,
    'venue', jsonb_build_object(
      'width_m', v_plan.venue_width_m,
      'length_m', v_plan.venue_length_m
    ),
    'stage', jsonb_build_object(
      'x', v_plan.stage_x, 'y', v_plan.stage_y,
      'w', v_plan.stage_w, 'h', v_plan.stage_h
    ),
    'dance', CASE WHEN v_plan.dance_enabled THEN jsonb_build_object(
      'x', v_plan.dance_x, 'y', v_plan.dance_y,
      'w', v_plan.dance_w, 'h', v_plan.dance_h,
      -- 🏛 U12: a Round dance floor, and a Raised one with its height (venue part 4).
      'shape', v_plan.dance_shape,
      'raised', v_plan.dance_raised,
      'height_m', v_plan.dance_height_m
    ) ELSE NULL END,
    'entrance', CASE WHEN v_plan.entrance_enabled THEN jsonb_build_object(
      'x', v_plan.entrance_x, 'y', v_plan.entrance_y,
      -- 🏛 U12: the old Entrance as the couple set it — a door or a Walk-through of its depth, at its own width — for a
      -- plan that saved parts but never a door / tunnel list (the engine's readers draw it from these, as the A3 does).
      'kind', v_plan.entrance_kind,
      'depth_m', v_plan.entrance_depth_m,
      'width_m', v_plan.entrance_width_m
    ) ELSE NULL END,
    'service_entrance', CASE WHEN v_plan.service_entrance_enabled THEN jsonb_build_object(
      'x', v_plan.service_entrance_x, 'y', v_plan.service_entrance_y,
      -- 🏛 U12: the old Service door's own width (NULL = the standard width).
      'width_m', v_plan.service_entrance_width_m
    ) ELSE NULL END,
    'cocktail', CASE WHEN v_plan.cocktail_enabled THEN jsonb_build_object(
      'label', v_plan.cocktail_label,
      'x', v_plan.cocktail_x, 'y', v_plan.cocktail_y,
      'w', v_plan.cocktail_w, 'h', v_plan.cocktail_h,
      'venue', jsonb_build_object('width_m', v_plan.cocktail_width_m, 'length_m', v_plan.cocktail_length_m),
      'window', (
        SELECT jsonb_build_object('label', sb.label, 'start_at', sb.start_at, 'end_at', sb.end_at)
        FROM public.event_schedule_blocks sb
        WHERE sb.block_id = v_plan.cocktail_schedule_block_id
      )
    ) ELSE NULL END,
    -- 🏛 U12: the venue parts, as saved. NULL doors / tunnels = a plan that never saved a list (drawn as before).
    'doors', v_plan.doors,
    'tunnels', v_plan.tunnels,
    'hall_sections', v_plan.hall_sections,
    'standing', COALESCE(v_plan.standing_tables, '[]'::jsonb),
    'trusses', COALESCE(v_plan.trusses, '[]'::jsonb),
    'dietary_included', v_dietary_allowed,
    'tables', v_tables,
    'objects', v_objects
  );
END;
$function$;
