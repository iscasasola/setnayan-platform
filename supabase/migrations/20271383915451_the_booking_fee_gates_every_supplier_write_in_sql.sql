-- ============================================================================
-- THE BOOKING FEE GATES EVERY SUPPLIER WRITE — IN SQL TOO (owner ruling 2026-09-20: the booking fee unlocks the event)
-- ============================================================================
-- PR #8949 made every supplier WRITE on an event refuse in the app while the shop's booking fee for that event is
-- unsettled (`eventFeeBlocksAction`). A page that refuses is not a gate (`seal_the_brief_in_sql`): the same writes
-- were still open to a direct call. This closes them in the database, with the SAME rule the app reads
-- (`vendor_event_fee_gate_stage`, the SQL twin of `resolveEventAccessStage`). Every guard is a no-op while
-- `platform_settings.fee_unlocks_event_enforced` is NULL/FALSE, and the rule FAILS OPEN on any read error.
--
--   1 · `vendor_event_fee_gate_stage_for_shop(event, shop, booked)` — the rule itself, for a NAMED shop. The body
--       is VERBATIM from 20271340632149 minus "which shop is the caller". `vendor_event_fee_gate_stage(event,
--       booked)` keeps its signature and answers exactly as before: it resolves the caller's shop (verbatim) and asks
--       the new function. One copy of the rule, two doors. Needed because a crew phone (auth.uid() = the crew
--       member, not a shop member) only knows its shop through its pass.
--   2 · `_cocktail_vendor_caps` — every supplier cocktail RPC passes through it (booths: upsert, move, delete; signs:
--       upsert, move, delete). Body VERBATIM from 20261221120000 plus the guard.
--   3 · `vendor_set_booth_poster` (verbatim from 20270829937902) and `vendor_set_booth_studio_content` (verbatim
--       from 20270928120000), plus the guard.
--   4 · `crew_seat_by_guest_qr` and `coordinator_seat_by_guest_qr` (verbatim from 20271370082367), plus the guard.
--   5 · `supplier_mark_schedule` (verbatim from 20271303409352): Confirm, Lock and Unlock wait for the fee. 'seen'
--       stays open: the chat's schedule-change card answers with it, and the conversation is never gated.
--       `supplier_ask_where` (verbatim from 20271308641275), plus the guard.
--   6 · The tables a supplier writes straight through RLS get a RESTRICTIVE write policy (ANDed with the shipped
--       permissive ones, which are untouched), through `caller_shop_fee_open(event, shop)`:
--         event_supplier_files (INSERT), event_supplier_story_shares (INSERT), supplier_event_wrap_ups (INSERT),
--         supplier_own_times (INSERT, UPDATE), vendor_event_album_shares (INSERT, UPDATE — sharing ON only;
--         turning it OFF stays open).
--       Taking something back (DELETE) is never gated. `caller_shop_fee_open` answers TRUE for anyone who is not a
--       member of that shop, so a host, a guest or an admin is never touched by a supplier's unpaid fee.
--
-- NOT here (said in the PR): reads (the calendar's `event_schedule_blocks` read — the brief already withholds the
-- timeline), and the finalization part RPCs (no event in the action; a product call).
-- ============================================================================

BEGIN;

-- 1 ── the rule, for a named shop ───────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.vendor_event_fee_gate_stage_for_shop(
  p_event_id          UUID,
  p_vendor_profile_id UUID,
  p_booked            BOOLEAN
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_enforced BOOLEAN;
  v_profile  UUID;
  v_status   TEXT;
  v_open     TEXT;
BEGIN
  v_open := CASE WHEN COALESCE(p_booked, TRUE) THEN 'unlocked' ELSE 'quoting' END;

  BEGIN
    SELECT ps.fee_unlocks_event_enforced INTO v_enforced
    FROM public.platform_settings ps
    WHERE ps.id = 1;
  EXCEPTION WHEN OTHERS THEN
    RETURN 'unlocked';
  END;
  IF COALESCE(v_enforced, FALSE) IS NOT TRUE THEN
    RETURN 'unlocked';
  END IF;

  v_profile := p_vendor_profile_id;
  IF v_profile IS NULL OR p_event_id IS NULL THEN
    RETURN 'unlocked';
  END IF;

  BEGIN
    SELECT c.status INTO v_status
    FROM public.booking_fee_charges c
    WHERE c.vendor_profile_id = v_profile
      AND c.event_id = p_event_id
      -- ⟵ CHANGED: a voided former booking's charge decides nothing.
      AND c.status <> 'cancelled_unbilled'
      -- ⟵ CHANGED (owner 2026-10-13): neither does a STALE amendment top-up.
      -- `booking_fee_rederive_lock_fee` is the only writer of `expired`, and it
      -- writes it to a pending amendment delta it is VOIDING (the total moved
      -- again). Read as "still owed" it locked a booking over a bill that no
      -- longer exists.
      AND NOT (c.kind = 'amendment_delta' AND c.status = 'expired')
      -- ⟵ HELD (owner 2026-11-12 #1 + #4): a top-up is HELD, not owed, up to and including its due day (the event
      -- day). It decides nothing until the day after — no gate before then.
      AND NOT public.booking_fee_top_up_is_held(c.kind, c.status, c.expires_at)
    ORDER BY (c.status IN ('pending', 'failed', 'expired')) DESC, c.created_at DESC
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    RETURN v_open;
  END;

  -- ⟵ CHANGED: no charge at all. Not booked ⇒ still quoting (nothing is owed
  -- and nothing beyond a quote is theirs). BOOKED ⇒ no handshake has made the
  -- fee, so the rest of the event waits for it (`{ kind: 'none' }` in the TS
  -- rule, which now answers the same).
  IF v_status IS NULL THEN
    RETURN CASE WHEN COALESCE(p_booked, TRUE) THEN 'booked_fee_due' ELSE 'quoting' END;
  END IF;

  IF v_status NOT IN ('pending', 'failed', 'expired') THEN
    RETURN v_open;
  END IF;

  RETURN 'booked_fee_due';
END;
$$;

REVOKE ALL ON FUNCTION public.vendor_event_fee_gate_stage_for_shop(UUID, UUID, BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.vendor_event_fee_gate_stage_for_shop(UUID, UUID, BOOLEAN) FROM anon;
REVOKE ALL ON FUNCTION public.vendor_event_fee_gate_stage_for_shop(UUID, UUID, BOOLEAN) FROM authenticated;

COMMENT ON FUNCTION public.vendor_event_fee_gate_stage_for_shop(UUID, UUID, BOOLEAN) IS
  'THE BOOKING FEE UNLOCKS THE EVENT, for a NAMED shop (20271383915451). The rule of vendor_event_fee_gate_stage (body verbatim from 20271340632149) without resolving the caller. Returns ''unlocked'' | ''booked_fee_due'' | ''quoting''. NULL/FALSE platform_settings.fee_unlocks_event_enforced returns ''unlocked''. FAILS OPEN on every read error and on a NULL shop or event. INTERNAL: no role holds EXECUTE.';

-- … and the caller's door into it: same signature, same answers.
CREATE OR REPLACE FUNCTION public.vendor_event_fee_gate_stage(
  p_event_id UUID,
  p_booked   BOOLEAN
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_profile  UUID;
BEGIN
  BEGIN
    SELECT vp.vendor_profile_id INTO v_profile
    FROM public.vendor_profiles vp
    WHERE vp.user_id = auth.uid()
    LIMIT 1;

    IF v_profile IS NULL THEN
      SELECT tm.vendor_profile_id INTO v_profile
      FROM public.vendor_team_members tm
      WHERE tm.user_id = auth.uid()
      ORDER BY tm.created_at
      LIMIT 1;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RETURN 'unlocked';
  END;
  IF v_profile IS NULL THEN
    RETURN 'unlocked';
  END IF;

  RETURN public.vendor_event_fee_gate_stage_for_shop(p_event_id, v_profile, p_booked);
END;
$$;

REVOKE ALL ON FUNCTION public.vendor_event_fee_gate_stage(UUID, BOOLEAN) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.vendor_event_fee_gate_stage(UUID, BOOLEAN) FROM anon;
REVOKE ALL ON FUNCTION public.vendor_event_fee_gate_stage(UUID, BOOLEAN) FROM authenticated;

COMMENT ON FUNCTION public.vendor_event_fee_gate_stage(UUID, BOOLEAN) IS
  'THE BOOKING FEE UNLOCKS THE EVENT, in SQL — `resolveEventAccessStage` from apps/web/lib/event-access-stage.ts. Returns ''unlocked'' | ''booked_fee_due'' | ''quoting''. Resolves the CALLER''s shop (owner first, then the oldest team membership) and asks vendor_event_fee_gate_stage_for_shop (since 20271383915451; the rule lives there, once). Switched by platform_settings.fee_unlocks_event_enforced: NULL/FALSE returns ''unlocked'' always. FAILS OPEN on every read error and on no resolvable shop. INTERNAL: no role holds EXECUTE.';

-- 2 ── the cocktail room (every supplier cocktail RPC) ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._cocktail_vendor_caps(p_event_id UUID)
RETURNS TABLE(my_ids UUID[], can_arrange BOOLEAN, can_booth BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_profile_ids UUID[];
  v_cats        TEXT[];
  v_my          UUID[];
  v_plan        RECORD;
BEGIN
  SELECT ARRAY(
    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
    UNION
    SELECT tm.vendor_profile_id FROM public.vendor_team_members tm WHERE tm.user_id = auth.uid()
  ) INTO v_profile_ids;
  IF v_profile_ids IS NULL OR COALESCE(array_length(v_profile_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'not_a_vendor' USING ERRCODE = '42501';
  END IF;

  SELECT ARRAY_AGG(DISTINCT ev.category::TEXT), ARRAY_AGG(ev.vendor_id)
  INTO v_cats, v_my
  FROM public.event_vendors ev
  WHERE ev.event_id = p_event_id
    AND ev.marketplace_vendor_id = ANY (v_profile_ids)
    AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');
  IF v_cats IS NULL THEN
    RAISE EXCEPTION 'not_booked' USING ERRCODE = '42501';
  END IF;

  -- ⛔ THE BOOKING FEE UNLOCKS THE EVENT, in SQL too (20271383915451): the same door as get_vendor_cocktail_editor.
  -- While platform_settings.fee_unlocks_event_enforced is NULL/FALSE this is a no-op.
  IF public.vendor_event_fee_gate_stage(p_event_id, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_plan FROM public.event_floor_plan WHERE event_id = p_event_id;
  IF NOT FOUND OR NOT v_plan.cocktail_enabled OR NOT v_plan.cocktail_vendor_edit THEN
    RAISE EXCEPTION 'vendor_edit_off' USING ERRCODE = '42501';
  END IF;

  my_ids := v_my;
  can_arrange := v_cats && ARRAY[
    'reception_decor', 'florist', 'planner_coordinator', 'lights_and_sound', 'led_screens'
  ];
  can_booth := v_cats && ARRAY[
    'photobooth', 'mobile_bar', 'cake_maker', 'band_dj', 'string_quartet', 'choir', 'host_emcee'
  ];
  IF NOT can_arrange AND NOT can_booth THEN
    RAISE EXCEPTION 'category_not_cocktail' USING ERRCODE = '42501';
  END IF;
  RETURN NEXT;
END;
$$;

-- 3 ── the booth poster and its studio content ───────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.vendor_set_booth_poster(
  p_event_id UUID,
  p_poster_ref TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile_ids UUID[];
  v_profile_id  UUID;
  v_ref         TEXT;
  v_event_date  DATE;
BEGIN
  SELECT ARRAY(
    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
    UNION
    SELECT tm.vendor_profile_id FROM public.vendor_team_members tm WHERE tm.user_id = auth.uid()
  ) INTO v_profile_ids;
  IF v_profile_ids IS NULL OR COALESCE(array_length(v_profile_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'not_a_vendor' USING ERRCODE = '42501';
  END IF;

  -- Booked on THIS event — same status set the cocktail gate uses.
  SELECT ev.marketplace_vendor_id INTO v_profile_id
  FROM public.event_vendors ev
  WHERE ev.event_id = p_event_id
    AND ev.marketplace_vendor_id = ANY (v_profile_ids)
    AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
  LIMIT 1;
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_booked' USING ERRCODE = '42501';
  END IF;

  -- ⛔ THE BOOKING FEE UNLOCKS THE EVENT, in SQL too (20271383915451): this shop's fee for this event.
  -- While platform_settings.fee_unlocks_event_enforced is NULL/FALSE this is a no-op.
  IF public.vendor_event_fee_gate_stage_for_shop(p_event_id, v_profile_id, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  -- T-24h FREEZE (owner 2026-07-21). Vendor-authored booth surfaces lock a day
  -- out. Two reasons, and the second is the important one:
  --   1. it stops a poster being swapped mid-reception, when guests are already
  --      walking the room and the couple could not possibly notice;
  --   2. it IS the couple's review window — what appears in their wedding is
  --      settled 24h ahead, which is why no approval queue is needed.
  -- Compared in Asia/Manila civil time (PH-first product, matching the schedule
  -- pools convention): the freeze begins at the start of the day BEFORE the
  -- event date. A dateless event never freezes.
  SELECT e.event_date INTO v_event_date FROM public.events e WHERE e.event_id = p_event_id;
  IF v_event_date IS NOT NULL
     AND (v_event_date - INTERVAL '1 day')
         <= (NOW() AT TIME ZONE 'Asia/Manila') THEN
    RAISE EXCEPTION 'booth_frozen' USING ERRCODE = '42501';
  END IF;

  v_ref := NULLIF(btrim(COALESCE(p_poster_ref, '')), '');

  IF v_ref IS NULL THEN
    DELETE FROM public.event_vendor_booth_posters
    WHERE event_id = p_event_id AND vendor_profile_id = v_profile_id;
    RETURN;
  END IF;

  IF char_length(v_ref) > 500 THEN
    RAISE EXCEPTION 'poster_ref_too_long' USING ERRCODE = '22001';
  END IF;

  INSERT INTO public.event_vendor_booth_posters
    (event_id, vendor_profile_id, poster_ref, updated_by)
  VALUES (p_event_id, v_profile_id, v_ref, auth.uid())
  ON CONFLICT (event_id, vendor_profile_id) DO UPDATE
    SET poster_ref = EXCLUDED.poster_ref,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW();
END;
$$;

CREATE OR REPLACE FUNCTION public.vendor_set_booth_studio_content(
  p_event_id UUID,
  p_content  JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile_ids UUID[];
  v_profile_id  UUID;
  v_content     JSONB;
BEGIN
  SELECT ARRAY(
    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
    UNION
    SELECT tm.vendor_profile_id FROM public.vendor_team_members tm WHERE tm.user_id = auth.uid()
  ) INTO v_profile_ids;
  IF v_profile_ids IS NULL OR COALESCE(array_length(v_profile_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'not_a_vendor' USING ERRCODE = '42501';
  END IF;

  SELECT ev.marketplace_vendor_id INTO v_profile_id
  FROM public.event_vendors ev
  WHERE ev.event_id = p_event_id
    AND ev.marketplace_vendor_id = ANY (v_profile_ids)
    AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
  LIMIT 1;
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_booked' USING ERRCODE = '42501';
  END IF;

  -- ⛔ THE BOOKING FEE UNLOCKS THE EVENT, in SQL too (20271383915451): this shop's fee for this event.
  -- While platform_settings.fee_unlocks_event_enforced is NULL/FALSE this is a no-op.
  IF public.vendor_event_fee_gate_stage_for_shop(p_event_id, v_profile_id, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  -- Only a JSON OBJECT is meaningful content; anything else clears it.
  v_content := CASE WHEN jsonb_typeof(p_content) = 'object' AND p_content <> '{}'::jsonb
                    THEN p_content ELSE NULL END;

  -- Guard against oversized blobs (the client fields are short; the readers cap
  -- them again). 2 KB is generous for headline/offer/price/accent.
  IF v_content IS NOT NULL AND char_length(v_content::text) > 2000 THEN
    RAISE EXCEPTION 'poster_content_too_large' USING ERRCODE = '22001';
  END IF;

  IF v_content IS NULL THEN
    -- Clearing content: null it, then drop the row if nothing else remains.
    UPDATE public.event_vendor_booth_posters
      SET poster_content = NULL, updated_by = auth.uid(), updated_at = NOW()
      WHERE event_id = p_event_id AND vendor_profile_id = v_profile_id;
    DELETE FROM public.event_vendor_booth_posters
      WHERE event_id = p_event_id AND vendor_profile_id = v_profile_id
        AND poster_ref IS NULL AND poster_content IS NULL;
    RETURN;
  END IF;

  INSERT INTO public.event_vendor_booth_posters
    (event_id, vendor_profile_id, poster_content, updated_by)
  VALUES (p_event_id, v_profile_id, v_content, auth.uid())
  ON CONFLICT (event_id, vendor_profile_id) DO UPDATE
    SET poster_content = EXCLUDED.poster_content,
        updated_by     = EXCLUDED.updated_by,
        updated_at     = NOW();
END;
$$;

-- 4 ── a seat by the guest's QR: the crew phone and the coordinator ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.crew_seat_by_guest_qr(p_event_id UUID, p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_shop UUID;
  v_issuer UUID;
  v_guest_id UUID;
  v_table_label TEXT;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{32}$' THEN
    RETURN jsonb_build_object('found', FALSE);
  END IF;

  -- 1 · an allowed, unexpired pass on THIS event
  SELECT p.vendor_profile_id, c.created_by INTO v_shop, v_issuer
    FROM public.vendor_crew_passes p
    JOIN public.vendor_crew_codes c
      ON c.vendor_profile_id = p.vendor_profile_id AND c.event_id = p.event_id
   WHERE p.event_id = p_event_id
     AND p.crew_user_id = auth.uid()
     AND p.status = 'allowed'
     AND NOW() < c.ends_at
   LIMIT 1;
  IF v_shop IS NULL THEN
    RAISE EXCEPTION 'no_crew_pass' USING ERRCODE = '42501';
  END IF;

  -- 2 + 3 · that shop is booked on THIS event, carrying the coordinator tile
  IF NOT EXISTS (
    SELECT 1 FROM public.event_vendors ev
      JOIN public.vendor_profiles vp ON vp.vendor_profile_id = ev.marketplace_vendor_id
     WHERE ev.event_id = p_event_id
       AND ev.marketplace_vendor_id = v_shop
       AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
       AND public.booking_is_a_coordinators(ev.vendor_id)
  ) THEN
    RAISE EXCEPTION 'not_the_coordinator' USING ERRCODE = '42501';
  END IF;

  -- ⛔ THE BOOKING FEE UNLOCKS THE EVENT, in SQL too (20271383915451): this shop's fee for this event.
  -- While platform_settings.fee_unlocks_event_enforced is NULL/FALSE this is a no-op.
  IF public.vendor_event_fee_gate_stage_for_shop(p_event_id, v_shop, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  -- 4 · the hosts shared the seat plan with the person who issued the crew QR
  IF v_issuer IS NULL OR public.moderator_area_level_of(p_event_id, v_issuer, 'seat_plan') IS NULL THEN
    RAISE EXCEPTION 'seat_plan_not_shared' USING ERRCODE = '42501';
  END IF;

  -- 5 · guests may see their seats now — the ONE seat rule
  IF NOT public.guests_may_see_seats(p_event_id) THEN
    RAISE EXCEPTION 'not_published' USING ERRCODE = 'P0002';
  END IF;

  SELECT g.guest_id INTO v_guest_id
    FROM public.guests g
   WHERE g.qr_token = p_token AND g.event_id = p_event_id AND g.deleted_at IS NULL;
  IF v_guest_id IS NULL THEN
    RETURN jsonb_build_object('found', FALSE);
  END IF;

  SELECT et.table_label INTO v_table_label
    FROM public.event_seat_assignments a
    JOIN public.event_tables et ON et.table_id = a.table_id
   WHERE a.event_id = p_event_id AND a.guest_id = v_guest_id;

  RETURN jsonb_build_object('found', TRUE, 'table_label', v_table_label);
END $$;

CREATE OR REPLACE FUNCTION public.coordinator_seat_by_guest_qr(
  p_event_id UUID,
  p_token    TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_profile_ids UUID[];
  v_is_coordinator BOOLEAN;
  v_guest_id UUID;
  v_table_label TEXT;
BEGIN
  -- A token is 32 lowercase hex chars (encode(gen_random_bytes(16),'hex')).
  -- Reject anything else before touching a table.
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{32}$' THEN
    RETURN jsonb_build_object('found', FALSE);
  END IF;

  -- 1 · a vendor identity
  SELECT ARRAY(
    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
    UNION
    SELECT tm.vendor_profile_id FROM public.vendor_team_members tm WHERE tm.user_id = auth.uid()
  ) INTO v_profile_ids;
  IF v_profile_ids IS NULL OR COALESCE(array_length(v_profile_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'not_a_vendor' USING ERRCODE = '42501';
  END IF;

  -- 2 + 3 · booked on THIS event, carrying the coordinator tile
  SELECT EXISTS (
    SELECT 1
    FROM public.event_vendors ev
    JOIN public.vendor_profiles vp ON vp.vendor_profile_id = ev.marketplace_vendor_id
    WHERE ev.event_id = p_event_id
      AND ev.marketplace_vendor_id = ANY (v_profile_ids)
      AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
      AND public.booking_is_a_coordinators(ev.vendor_id)
  ) INTO v_is_coordinator;
  IF NOT v_is_coordinator THEN
    RAISE EXCEPTION 'not_the_coordinator' USING ERRCODE = '42501';
  END IF;

  -- ⛔ THE BOOKING FEE UNLOCKS THE EVENT, in SQL too (20271383915451): the same door as get_vendor_cocktail_editor.
  -- While platform_settings.fee_unlocks_event_enforced is NULL/FALSE this is a no-op.
  IF public.vendor_event_fee_gate_stage(p_event_id, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  -- 4 · THE HOST MUST HAVE SHARED THE SEAT PLAN. This is the owner's rule
  --     (2026-07-27) that booking alone grants nothing: the host picks which
  --     areas a coordinator gets, and revoking the area closes this function
  --     immediately. 'view' suffices — this call never writes.
  IF public.moderator_area_level(p_event_id, 'seat_plan') IS NULL THEN
    RAISE EXCEPTION 'seat_plan_not_shared' USING ERRCODE = '42501';
  END IF;

  -- 5 · guests may see their seats (seats_show_on_the_day): the event's day,
  --     or earlier by the couple's show-early switch — the ONE seat rule.
  IF NOT public.guests_may_see_seats(p_event_id) THEN
    RAISE EXCEPTION 'not_published' USING ERRCODE = 'P0002';
  END IF;

  -- The guest must belong to THIS event. A card from another wedding resolves
  -- to nothing here, which is what makes 'not_this_event' honest.
  SELECT g.guest_id INTO v_guest_id
  FROM public.guests g
  WHERE g.qr_token = p_token
    AND g.event_id = p_event_id
    AND g.deleted_at IS NULL;

  IF v_guest_id IS NULL THEN
    RETURN jsonb_build_object('found', FALSE);
  END IF;

  SELECT et.table_label INTO v_table_label
  FROM public.event_seat_assignments a
  JOIN public.event_tables et ON et.table_id = a.table_id
  WHERE a.event_id = p_event_id AND a.guest_id = v_guest_id;

  -- found=TRUE with a NULL label = on the list, no seat on the published plan.
  RETURN jsonb_build_object('found', TRUE, 'table_label', v_table_label);
END $$;

-- 5 ── the schedule ─────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.supplier_mark_schedule(p_event_id UUID, p_mark TEXT)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_vp    UUID;
  v_day   DATE;
  v_today DATE := (NOW() AT TIME ZONE 'Asia/Manila')::date;
  v_now   TIMESTAMPTZ := NOW();
BEGIN
  IF p_mark NOT IN ('seen', 'confirm', 'lock', 'unlock') THEN
    RAISE EXCEPTION 'Unknown mark.' USING ERRCODE = '22023';
  END IF;
  IF p_event_id IS NULL OR p_event_id NOT IN (SELECT public.current_vendor_booked_event_ids()) THEN
    RAISE EXCEPTION 'Only a supplier booked on this event can do that.' USING ERRCODE = '42501';
  END IF;

  -- The caller's own supplier org on this event (the booked one; owner or team member).
  SELECT ev.marketplace_vendor_id INTO v_vp
    FROM public.event_vendors ev
   WHERE ev.event_id = p_event_id
     AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
     AND ev.marketplace_vendor_id IN (SELECT public.current_vendor_profile_ids())
   ORDER BY ev.created_at
   LIMIT 1;
  IF v_vp IS NULL THEN
    RAISE EXCEPTION 'Only a supplier booked on this event can do that.' USING ERRCODE = '42501';
  END IF;

  -- ⛔ THE BOOKING FEE UNLOCKS THE EVENT, in SQL too (20271383915451): this shop's fee for this event.
  -- 'seen' stays open: the chat's schedule-change card answers with it, and the conversation is never gated.
  -- While platform_settings.fee_unlocks_event_enforced is NULL/FALSE this is a no-op.
  IF p_mark <> 'seen' AND public.vendor_event_fee_gate_stage_for_shop(p_event_id, v_vp, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  -- 🔒 Lock / unlock: only `locked_at` moves; Seen and Confirm are left as they were.
  IF p_mark IN ('lock', 'unlock') THEN
    INSERT INTO public.event_supplier_schedule_marks AS m (event_id, vendor_profile_id, locked_at)
    VALUES (p_event_id, v_vp, CASE WHEN p_mark = 'lock' THEN v_now END)
    ON CONFLICT (event_id, vendor_profile_id) DO UPDATE
       SET locked_at = CASE WHEN p_mark = 'lock' THEN v_now END;
    RETURN v_now;
  END IF;

  IF p_mark = 'confirm' THEN
    SELECT e.event_date INTO v_day FROM public.events e WHERE e.event_id = p_event_id;
    IF v_day IS NULL OR v_today < v_day - 7 OR v_today > v_day THEN
      RAISE EXCEPTION 'Confirm my times opens one week before the event.' USING ERRCODE = '22023';
    END IF;
  END IF;

  INSERT INTO public.event_supplier_schedule_marks AS m (event_id, vendor_profile_id, seen_at, confirmed_at)
  VALUES (p_event_id, v_vp, v_now, CASE WHEN p_mark = 'confirm' THEN v_now END)
  ON CONFLICT (event_id, vendor_profile_id) DO UPDATE
     SET seen_at      = v_now,
         confirmed_at = CASE WHEN p_mark = 'confirm' THEN v_now ELSE m.confirmed_at END;

  RETURN v_now;
END;
$$;

CREATE OR REPLACE FUNCTION public.supplier_ask_where(p_vendor_id UUID, p_block_ids UUID[], p_note TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid   UUID := auth.uid();
  v_ev    public.event_vendors%ROWTYPE;
  v_ids   UUID[];
  v_names TEXT;
  v_shop  TEXT;
  v_id    UUID;
BEGIN
  SELECT * INTO v_ev FROM public.event_vendors WHERE vendor_id = p_vendor_id FOR UPDATE;
  -- Only the booked shop itself (owner or team). A stranger cannot tell "not yours" from "not there".
  IF NOT FOUND OR v_uid IS NULL OR v_ev.marketplace_vendor_id IS NULL
     OR NOT (v_ev.marketplace_vendor_id IN (SELECT public.current_vendor_profile_ids()))
     OR v_ev.archived_at IS NOT NULL
     OR v_ev.status::text NOT IN ('contracted', 'deposit_paid', 'delivered', 'complete') THEN
    RAISE EXCEPTION 'whereask:not_yours: only the booked supplier can ask for their chapters' USING ERRCODE = '42501';
  END IF;

  -- ⛔ THE BOOKING FEE UNLOCKS THE EVENT, in SQL too (20271383915451): this shop's fee for this event.
  -- While platform_settings.fee_unlocks_event_enforced is NULL/FALSE this is a no-op.
  IF public.vendor_event_fee_gate_stage_for_shop(v_ev.event_id, v_ev.marketplace_vendor_id, TRUE) <> 'unlocked' THEN
    RAISE EXCEPTION 'fee_unsettled' USING ERRCODE = '42501';
  END IF;

  v_ids := public.supplier_where_ask_checked(v_ev, p_block_ids);
  v_names := public.supplier_where_names(v_ids);
  SELECT NULLIF(btrim(vp.business_name), '') INTO v_shop
    FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = v_ev.marketplace_vendor_id;

  -- A re-pick replaces their own request still waiting.
  UPDATE public.event_schedule_suggestions
     SET status = 'withdrawn', resolved_at = now()
   WHERE where_vendor_id = v_ev.vendor_id AND kind = 'where' AND direction = 'to_host' AND status = 'open';

  INSERT INTO public.event_schedule_suggestions
    (event_id, vendor_profile_id, suggested_by_user_id, suggested_by_name, kind, direction, where_vendor_id,
     proposed_block_ids, note, status)
  VALUES
    (v_ev.event_id, v_ev.marketplace_vendor_id, v_uid, COALESCE(v_shop, NULLIF(btrim(v_ev.vendor_name), '')), 'where',
     'to_host', v_ev.vendor_id, v_ids,
     left(COALESCE(NULLIF(btrim(p_note), ''), format('Asks to work %s', v_names)), 1000), 'open')
  RETURNING suggestion_id INTO v_id;

  RETURN jsonb_build_object('suggestion_id', v_id, 'event_id', v_ev.event_id, 'names', v_names);
END;
$$;

-- 6 ── the tables a supplier writes through RLS ─────────────────────────────────────────────────────────────────────
-- TRUE unless the caller is a member of p_vendor_profile_id AND that shop's fee for p_event_id is unsettled. It
-- answers only about the caller's own shop (anyone else gets TRUE and learns nothing).
CREATE OR REPLACE FUNCTION public.caller_shop_fee_open(p_event_id UUID, p_vendor_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
  IF p_event_id IS NULL OR p_vendor_profile_id IS NULL OR auth.uid() IS NULL THEN
    RETURN TRUE;
  END IF;
  IF NOT (
    p_vendor_profile_id IN (SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid())
    OR p_vendor_profile_id IN (SELECT public.current_vendor_ids())
  ) THEN
    RETURN TRUE;
  END IF;
  RETURN public.vendor_event_fee_gate_stage_for_shop(p_event_id, p_vendor_profile_id, TRUE) = 'unlocked';
EXCEPTION WHEN OTHERS THEN
  RETURN TRUE;   -- fails open, like the rule
END;
$$;

REVOKE ALL ON FUNCTION public.caller_shop_fee_open(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.caller_shop_fee_open(UUID, UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.caller_shop_fee_open(UUID, UUID) TO authenticated;

COMMENT ON FUNCTION public.caller_shop_fee_open(UUID, UUID) IS
  'RLS door for THE BOOKING FEE UNLOCKS THE EVENT (20271383915451). FALSE only when the caller is a member (owner or any active team seat) of p_vendor_profile_id AND vendor_event_fee_gate_stage_for_shop says that shop''s fee for p_event_id is unsettled. TRUE for everyone else, on NULL input, and on any error (fails open). Read by the RESTRICTIVE *_fee_gate write policies.';

DROP POLICY IF EXISTS event_supplier_files_fee_gate_insert ON public.event_supplier_files;
CREATE POLICY event_supplier_files_fee_gate_insert
  ON public.event_supplier_files
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.caller_shop_fee_open(event_id, vendor_profile_id));

DROP POLICY IF EXISTS event_supplier_story_shares_fee_gate_insert ON public.event_supplier_story_shares;
CREATE POLICY event_supplier_story_shares_fee_gate_insert
  ON public.event_supplier_story_shares
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.caller_shop_fee_open(event_id, vendor_profile_id));

DROP POLICY IF EXISTS supplier_event_wrap_ups_fee_gate_insert ON public.supplier_event_wrap_ups;
CREATE POLICY supplier_event_wrap_ups_fee_gate_insert
  ON public.supplier_event_wrap_ups
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.caller_shop_fee_open(event_id, vendor_profile_id));

DROP POLICY IF EXISTS supplier_own_times_fee_gate_insert ON public.supplier_own_times;
CREATE POLICY supplier_own_times_fee_gate_insert
  ON public.supplier_own_times
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.caller_shop_fee_open(event_id, vendor_profile_id));

DROP POLICY IF EXISTS supplier_own_times_fee_gate_update ON public.supplier_own_times;
CREATE POLICY supplier_own_times_fee_gate_update
  ON public.supplier_own_times
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (TRUE)
  WITH CHECK (public.caller_shop_fee_open(event_id, vendor_profile_id));

-- Sharing the album ON waits for the fee; turning it OFF never does.
DROP POLICY IF EXISTS vendor_event_album_shares_fee_gate_insert ON public.vendor_event_album_shares;
CREATE POLICY vendor_event_album_shares_fee_gate_insert
  ON public.vendor_event_album_shares
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT shared OR public.caller_shop_fee_open(event_id, vendor_profile_id));

DROP POLICY IF EXISTS vendor_event_album_shares_fee_gate_update ON public.vendor_event_album_shares;
CREATE POLICY vendor_event_album_shares_fee_gate_update
  ON public.vendor_event_album_shares
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (TRUE)
  WITH CHECK (NOT shared OR public.caller_shop_fee_open(event_id, vendor_profile_id));

COMMIT;
