-- foyer signs keep their spot and the supplier sees the foyer
-- Created via `pnpm migration:new`. Prefix auto-allocated to sort AFTER every
-- existing migration. KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied):
--   • each CHECK is dropped and re-added by name
--   • CREATE OR REPLACE FUNCTION … (signatures unchanged, so every grant stays exactly as it was)
--
-- ============================================================================
-- THE FOYER BELOW THE HALL: A SIGN STAYS WHERE IT WAS PUT, AND THE SUPPLIER
-- SEES THE FOYER WITHOUT MOVING IT (seat plan, 7 Dec 2026)
-- ============================================================================
-- The owner, 6 Dec 2026, on the Cale-Ice plan: *"the elements on a room can be
-- dragged freely to another room"* and *"Still cannot move items in foyer"*. The
-- couple's editor now lets a sign (and the speakers) be dragged into the second
-- room (the cocktail area, the "Foyer" at Cale-Ice), which sits BELOW the hall,
-- at y past 100 % of the hall. Three things still pulled it back:
--
--   (1) `event_floor_signs.x_pos / y_pos` CHECK (0..100) — from
--       20261222000000_iteration_0008_cocktail_arrival_zone.sql. A sign saved at
--       y = 120 was refused by the database (the app clamped it to 100 first, so
--       it jumped back to the hall's bottom wall on Save). Widened here to
--       -80..180: the SAME band the cocktail room's centre (`cocktail_x/y`), a
--       cocktail booth (`parseBoothsPayload`) and every venue part
--       (`pctPlace` in lib/seat-plan-engine/venue-parts.ts) already use.
--   (2) `vendor_upsert_sign` / `vendor_move_sign` clamped a supplier's sign to
--       0..100 the same way. Same band now. Bodies otherwise VERBATIM from
--       20261222000000.
--
-- And the owner, 6 Dec 2026: *"they keep getting misplaced. rooms are locked by
-- venue."* The couple's editor already keeps no drag or resize on a room
-- (`roomsLocked` in seating-editor.tsx). The supplier's cocktail editor still
-- had both, and posted the room on every tap of its label:
--
--   (3) `vendor_set_cocktail_area` clamped the width to 96 %, so ONE TAP on a
--       full-width foyer (Cale-Ice: `cocktail_w` 100) shrank it to 96 %. The
--       app no longer calls it (the room drag, the resize grip and the
--       tap-to-save are gone, and the server action is no longer exported).
--       The database now refuses it too — `rooms_locked` — because a page that
--       hides a control is not a gate (`seal_the_brief_in_sql`). The caps check
--       still runs FIRST, so a stranger is refused exactly as before
--       (`not_a_vendor` / `not_booked` / `vendor_edit_off` / `not_arranger`).
--
--   (4) `get_vendor_cocktail_editor` sends what the supplier must see to place a
--       booth in that foyer: the saved doors (`doors` — a door on the foyer's
--       walls, and the hall's doors on the wall it shares with the foyer, whose
--       mouths a booth must keep clear), the free-standing pieces
--       (`standing_tables`, each with its kind: standing table, coffee table or
--       chair) and each booth's `shape` and size (`width_m`/`length_m`). Body
--       otherwise VERBATIM from 20271236283573_seal_the_brief_in_sql.sql,
--       INCLUDING its fee guard (`vendor_event_fee_gate_stage`) — dropping that
--       guard would re-open the hole that migration closed.
--
-- No new table, column, policy or grant: the Ugat map's claims are unchanged.
-- ============================================================================

BEGIN;

-- 1 ── a sign may stand in the second room (the cocktail_x/y band) ------------
ALTER TABLE public.event_floor_signs DROP CONSTRAINT IF EXISTS event_floor_signs_x_pos_check;
ALTER TABLE public.event_floor_signs
  ADD CONSTRAINT event_floor_signs_x_pos_check CHECK (x_pos BETWEEN -80 AND 180);
ALTER TABLE public.event_floor_signs DROP CONSTRAINT IF EXISTS event_floor_signs_y_pos_check;
ALTER TABLE public.event_floor_signs
  ADD CONSTRAINT event_floor_signs_y_pos_check CHECK (y_pos BETWEEN -80 AND 180);

COMMENT ON COLUMN public.event_floor_signs.x_pos IS
  'Percent of the hall canvas, left to right. -80..180, the cocktail room''s band: a sign may stand in the second room (the cocktail area), which can sit outside the hall.';
COMMENT ON COLUMN public.event_floor_signs.y_pos IS
  'Percent of the hall canvas, top to bottom. -80..180, the cocktail room''s band: a sign may stand in a foyer below the hall (y past 100).';

-- 2 ── the supplier's sign writers: the same band --------------------------
CREATE OR REPLACE FUNCTION public.vendor_upsert_sign(
  p_event_id UUID, p_sign_id UUID, p_label TEXT, p_x NUMERIC, p_y NUMERIC, p_rotation NUMERIC
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caps  RECORD;
  v_label TEXT;
  v_rot   NUMERIC;
  v_id    UUID;
BEGIN
  SELECT * INTO v_caps FROM public._cocktail_vendor_caps(p_event_id);
  IF NOT v_caps.can_arrange THEN
    RAISE EXCEPTION 'not_arranger' USING ERRCODE = '42501';
  END IF;
  v_label := COALESCE(NULLIF(left(btrim(p_label), 40), ''), 'Sign');
  v_rot := ((p_rotation % 360) + 360) % 360;

  IF p_sign_id IS NULL THEN
    IF (SELECT COUNT(*) FROM public.event_floor_signs WHERE event_id = p_event_id) >= 24 THEN
      RAISE EXCEPTION 'too_many_signs' USING ERRCODE = '23514';
    END IF;
    INSERT INTO public.event_floor_signs (event_id, label, x_pos, y_pos, rotation_deg, sort_order)
    VALUES (p_event_id, v_label,
            GREATEST(-80, LEAST(180, p_x)), GREATEST(-80, LEAST(180, p_y)), v_rot, 0)
    RETURNING sign_id INTO v_id;
    RETURN v_id;
  END IF;

  UPDATE public.event_floor_signs
  SET label = v_label,
      x_pos = GREATEST(-80, LEAST(180, p_x)),
      y_pos = GREATEST(-80, LEAST(180, p_y)),
      rotation_deg = v_rot,
      updated_at = NOW()
  WHERE sign_id = p_sign_id AND event_id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'sign_not_found' USING ERRCODE = 'P0002';
  END IF;
  RETURN p_sign_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.vendor_move_sign(
  p_event_id UUID, p_sign_id UUID, p_x NUMERIC, p_y NUMERIC, p_rotation NUMERIC
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caps RECORD;
BEGIN
  SELECT * INTO v_caps FROM public._cocktail_vendor_caps(p_event_id);
  IF NOT v_caps.can_arrange THEN
    RAISE EXCEPTION 'not_arranger' USING ERRCODE = '42501';
  END IF;
  UPDATE public.event_floor_signs
  SET x_pos = GREATEST(-80, LEAST(180, p_x)),
      y_pos = GREATEST(-80, LEAST(180, p_y)),
      rotation_deg = ((p_rotation % 360) + 360) % 360,
      updated_at = NOW()
  WHERE sign_id = p_sign_id AND event_id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'sign_not_found' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

-- 3 ── rooms are locked by the venue: a supplier never moves or resizes one ----
CREATE OR REPLACE FUNCTION public.vendor_set_cocktail_area(
  p_event_id UUID, p_x NUMERIC, p_y NUMERIC, p_w NUMERIC, p_h NUMERIC, p_label TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caps RECORD;
BEGIN
  -- The gate runs first, as it always did: a stranger is refused for who they are.
  SELECT * INTO v_caps FROM public._cocktail_vendor_caps(p_event_id);
  IF NOT v_caps.can_arrange THEN
    RAISE EXCEPTION 'not_arranger' USING ERRCODE = '42501';
  END IF;
  -- 🔒 Owner, 6 Dec 2026: "rooms are locked by venue". Nothing is written.
  RAISE EXCEPTION 'rooms_locked' USING ERRCODE = '42501';
END;
$$;

COMMENT ON FUNCTION public.vendor_set_cocktail_area(UUID, NUMERIC, NUMERIC, NUMERIC, NUMERIC, TEXT) IS
  'Retired 7 Dec 2026 (owner 6 Dec: "rooms are locked by venue"): always refuses with rooms_locked after the usual caps gate, and writes nothing. Only the venue''s own editor moves or sizes a room; the couple types its size in the Room size sheet.';

-- 4 ── get_vendor_cocktail_editor — the foyer's doors, pieces and booth shapes ----
-- Body VERBATIM from 20271236283573_seal_the_brief_in_sql.sql (fee guard kept), plus
-- `shape`/`width_m`/`length_m` on each booth and the plan's `doors` + `standing_tables`.
CREATE OR REPLACE FUNCTION public.get_vendor_cocktail_editor(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_caps  RECORD;
  v_plan  RECORD;
  v_tables JSONB;
  v_booths JSONB;
  v_signs  JSONB;
BEGIN
  -- ── ⛔ THE BOOKING FEE UNLOCKS THE EVENT — IN SQL (2026-09-20) ────────────
  -- Kept verbatim from 20271236283573: while `platform_settings.fee_unlocks_event_enforced`
  -- is NULL or FALSE this returns 'unlocked' and the line below is a no-op.
  IF public.vendor_event_fee_gate_stage(p_event_id, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_caps FROM public._cocktail_vendor_caps(p_event_id);
  SELECT * INTO v_plan FROM public.event_floor_plan WHERE event_id = p_event_id;

  SELECT COALESCE(jsonb_agg(t ORDER BY (t ->> 'sort_order')::INT), '[]'::jsonb)
  INTO v_tables
  FROM (
    SELECT jsonb_build_object(
      'table_id', et.table_id,
      'label', et.table_label,
      'table_type', et.table_type::TEXT,
      'capacity', et.capacity,
      'x', et.x_pos,
      'y', et.y_pos,
      'rotation_deg', et.rotation_deg,
      'sort_order', et.sort_order,
      'seated', (SELECT COUNT(*) FROM public.event_seat_assignments a WHERE a.table_id = et.table_id)
    ) AS t
    FROM public.event_tables et
    WHERE et.event_id = p_event_id
  ) sub;

  SELECT COALESCE(jsonb_agg(o ORDER BY (o ->> 'label')), '[]'::jsonb)
  INTO v_booths
  FROM (
    SELECT jsonb_build_object(
      'booth_id', b.booth_id,
      'booth_type', b.booth_type,
      'label', b.label,
      'offerings', b.offerings,
      'x', b.x_pos,
      'y', b.y_pos,
      'shape', b.shape,
      'width_m', b.width_m,
      'length_m', b.length_m,
      'is_mine', b.event_vendor_id = ANY (v_caps.my_ids),
      'vendor_name', (
        SELECT ev2.vendor_name FROM public.event_vendors ev2 WHERE ev2.vendor_id = b.event_vendor_id
      )
    ) AS o
    FROM public.event_floor_booths b
    WHERE b.event_id = p_event_id AND b.zone = 'cocktail'
  ) sub;

  SELECT COALESCE(jsonb_agg(s ORDER BY (s ->> 'sort_order')::INT), '[]'::jsonb)
  INTO v_signs
  FROM (
    SELECT jsonb_build_object(
      'sign_id', fs.sign_id,
      'label', fs.label,
      'x', fs.x_pos,
      'y', fs.y_pos,
      'rotation_deg', fs.rotation_deg,
      'sort_order', fs.sort_order
    ) AS s
    FROM public.event_floor_signs fs
    WHERE fs.event_id = p_event_id
  ) sub;

  RETURN jsonb_build_object(
    'can_arrange', v_caps.can_arrange,
    'can_booth', v_caps.can_booth,
    'venue', jsonb_build_object('width_m', v_plan.venue_width_m, 'length_m', v_plan.venue_length_m),
    'cocktail', jsonb_build_object(
      'label', v_plan.cocktail_label,
      'x', v_plan.cocktail_x, 'y', v_plan.cocktail_y,
      'w', v_plan.cocktail_w, 'h', v_plan.cocktail_h,
      'linked', v_plan.cocktail_linked
    ),
    'stage', jsonb_build_object('x', v_plan.stage_x, 'y', v_plan.stage_y, 'w', v_plan.stage_w, 'h', v_plan.stage_h),
    'dance', CASE WHEN v_plan.dance_enabled THEN jsonb_build_object(
      'x', v_plan.dance_x, 'y', v_plan.dance_y, 'w', v_plan.dance_w, 'h', v_plan.dance_h
    ) ELSE NULL END,
    'entrance', CASE WHEN v_plan.entrance_enabled THEN jsonb_build_object(
      'x', v_plan.entrance_x, 'y', v_plan.entrance_y
    ) ELSE NULL END,
    -- NULL = the plan never saved a door list (its doors are the entrance_* columns, read as before).
    'doors', v_plan.doors,
    'standing', COALESCE(v_plan.standing_tables, '[]'::jsonb),
    'tables', v_tables,
    'booths', v_booths,
    'signs', v_signs
  );
END;
$$;

COMMIT;
