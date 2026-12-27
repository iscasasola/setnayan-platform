-- Functions that write are run by whom they were made for: grants say so by name, and nothing about what they do changes.
--   Called by the server only (service_role), or by another function that runs as its owner:
--     guest_link_capture · guest_unlink_capture · claim_anon_mint_slot · refresh_identity_clusters       (the server's own client)
--     _resolve_vendor_admin_motion     (vendor_propose_admin_motion · vendor_vote_admin_motion, both SECURITY DEFINER)
--     generate_screen_name_for_vendor  (the vendor_profiles trigger's function · remint_fallback_screen_name, both SECURITY DEFINER)
--   Called by the supplier pages signed in: sweep_vendor_tier_expiry.
--
-- And `event_real_guest_count` (20271361301072) counts guests who have been accepted; the rest of it is unchanged. It is read by
-- `vendor_event_proof_route` only: a trust number, never a price.
-- Idempotent. No table, column, row or policy changes.

REVOKE ALL ON FUNCTION public.guest_link_capture(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guest_link_capture(uuid, text, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.guest_unlink_capture(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guest_unlink_capture(uuid, text, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.claim_anon_mint_slot(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_anon_mint_slot(text, integer, integer) TO service_role;
REVOKE ALL ON FUNCTION public.refresh_identity_clusters() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_identity_clusters() TO service_role;
REVOKE ALL ON FUNCTION public._resolve_vendor_admin_motion(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._resolve_vendor_admin_motion(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.generate_screen_name_for_vendor(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_screen_name_for_vendor(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.sweep_vendor_tier_expiry(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sweep_vendor_tier_expiry(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.event_real_guest_count(p_event_id uuid, p_vendor_profile_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH own_emails AS (
    -- The shop's owner and team, and the event's own hosts: none of them is a guest of the celebration.
    SELECT lower(u.email) AS email
      FROM public.vendor_profiles vp
      JOIN public.users u ON u.user_id = vp.user_id
     WHERE vp.vendor_profile_id = p_vendor_profile_id
    UNION
    SELECT lower(u.email)
      FROM public.vendor_team_members vtm
      JOIN public.users u ON u.user_id = vtm.user_id
     WHERE vtm.vendor_profile_id = p_vendor_profile_id
    UNION
    SELECT lower(u.email)
      FROM public.event_members em
      JOIN public.users u ON u.user_id = em.user_id
     WHERE em.event_id = p_event_id
       AND em.member_type = 'couple'
  )
  SELECT count(DISTINCT COALESCE(NULLIF(lower(btrim(g.email)), ''), g.guest_id::TEXT))::INTEGER
    FROM public.guests g
   WHERE g.event_id = p_event_id
     AND g.deleted_at IS NULL
     AND g.entry_source <> 'self_added_unlisted'
     AND (
       (g.rsvp_responded_at IS NOT NULL AND g.rsvp_status::TEXT <> 'pending')
       OR EXISTS (
         SELECT 1 FROM public.papic_guest_captures c
          WHERE c.guest_id = g.guest_id
            AND c.event_id = p_event_id
       )
     )
     AND (g.email IS NULL OR lower(btrim(g.email)) NOT IN (SELECT email FROM own_emails WHERE email IS NOT NULL));
$function$;

-- A guest's code is read for somebody who is on the list. Whoever still asks to join is not on it yet, so their code
-- answers as one this event does not hold: "found: false" at the table finder, "guest_not_found" at the photo tag.
-- Each function is its newest definition with one condition added; who may run them does not change.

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
   WHERE g.qr_token = p_token AND g.event_id = p_event_id AND g.deleted_at IS NULL
     AND g.entry_source <> 'self_added_unlisted';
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
    AND g.deleted_at IS NULL
    AND g.entry_source <> 'self_added_unlisted';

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

CREATE OR REPLACE FUNCTION public.papic_tag_capture(
  p_token       TEXT,
  p_photo_id    UUID,
  p_guest_token TEXT DEFAULT NULL,
  p_table_ref   TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cap             CONSTANT INT := 100000; -- runaway-write backstop, NOT a product limit
  v_seat_id         UUID;
  v_event_id        UUID;
  v_current         INT;
  v_remaining       INT;
  v_guest_id        UUID;
  v_name            TEXT;
  v_table_id        UUID;
  v_table_label     TEXT;
  v_total_at_table  INT;
  v_candidate_count INT;
  v_added           INT;
  v_names           JSONB;
BEGIN
  -- AUTH: the seat is the capability. Resolve it ONLY when the caller is its
  -- claimer and it isn't revoked — this single read is both lookup + authz.
  SELECT s.seat_id, s.event_id
    INTO v_seat_id, v_event_id
  FROM public.paparazzi_seats s
  WHERE s.claim_qr_token = btrim(COALESCE(p_token, ''))
    AND s.claimer_user_id = auth.uid()
    AND s.revoked_at IS NULL
  LIMIT 1;

  IF v_seat_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_your_seat');
  END IF;

  -- OWNERSHIP: the photo must be one of THIS seat's captures.
  PERFORM 1
  FROM public.papic_photos p
  WHERE p.photo_id = p_photo_id
    AND p.paparazzi_seat_id = v_seat_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_your_photo');
  END IF;

  SELECT count(*) INTO v_current
  FROM public.photo_tags
  WHERE source_table = 'papic_photos' AND source_id = p_photo_id
    AND removed_at IS NULL;
  v_remaining := v_cap - v_current;

  -- ---- Individual QR → one guest -------------------------------------------
  IF p_guest_token IS NOT NULL AND btrim(p_guest_token) <> '' THEN
    SELECT g.guest_id,
           COALESCE(NULLIF(btrim(g.display_name), ''),
                    btrim(g.first_name || ' ' || g.last_name))
      INTO v_guest_id, v_name
    FROM public.guests g
    WHERE g.event_id = v_event_id
      AND lower(g.qr_token) = lower(btrim(p_guest_token))
      AND g.deleted_at IS NULL
      AND g.entry_source <> 'self_added_unlisted'
    LIMIT 1;

    IF v_guest_id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'error', 'guest_not_found');
    END IF;

    -- Already on this photo — a no-op success (idempotent re-scan).
    IF EXISTS (
      SELECT 1 FROM public.photo_tags
      WHERE source_table = 'papic_photos' AND source_id = p_photo_id
        AND guest_id = v_guest_id
    ) THEN
      RETURN jsonb_build_object(
        'ok', true, 'kind', 'guest', 'added', 0, 'already', true,
        'names', jsonb_build_array(v_name),
        'tag_count', v_current, 'cap_reached', v_current >= v_cap
      );
    END IF;

    IF v_remaining < 1 THEN
      RETURN jsonb_build_object(
        'ok', false, 'error', 'cap_reached', 'tag_count', v_current
      );
    END IF;

    INSERT INTO public.photo_tags (event_id, source_table, source_id, guest_id, source)
    VALUES (v_event_id, 'papic_photos', p_photo_id, v_guest_id, 'individual_qr')
    ON CONFLICT (source_table, source_id, guest_id) DO NOTHING;

    RETURN jsonb_build_object(
      'ok', true, 'kind', 'guest', 'added', 1,
      'names', jsonb_build_array(v_name),
      'tag_count', v_current + 1, 'cap_reached', (v_current + 1) >= v_cap
    );
  END IF;

  -- ---- Table QR → fan out to seated guests (cap-aware, alphabetized) --------
  IF p_table_ref IS NOT NULL AND btrim(p_table_ref) <> '' THEN
    SELECT t.table_id, t.table_label
      INTO v_table_id, v_table_label
    FROM public.event_tables t
    WHERE t.event_id = v_event_id
      AND (
        upper(t.public_id) = upper(btrim(p_table_ref))
        OR lower(t.qr_token) = lower(btrim(p_table_ref))
      )
    LIMIT 1;

    IF v_table_id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'error', 'table_not_found');
    END IF;

    WITH seated AS (
      SELECT g.guest_id,
             COALESCE(NULLIF(btrim(g.display_name), ''),
                      btrim(g.first_name || ' ' || g.last_name)) AS name
      FROM public.event_seat_assignments a
      JOIN public.guests g
        ON g.guest_id = a.guest_id
       AND g.deleted_at IS NULL
       AND g.entry_source <> 'self_added_unlisted'
      WHERE a.event_id = v_event_id
        AND a.table_id = v_table_id
    ),
    candidates AS (
      -- Guests not already tagged on this photo, alphabetized; the cap then
      -- truncates the tail (corpus: "alphabetize … and truncate").
      SELECT s.guest_id, s.name,
             row_number() OVER (ORDER BY s.name, s.guest_id) AS rn
      FROM seated s
      WHERE NOT EXISTS (
        SELECT 1 FROM public.photo_tags pt
        WHERE pt.source_table = 'papic_photos'
          AND pt.source_id = p_photo_id
          AND pt.guest_id = s.guest_id
      )
    ),
    to_add AS (
      SELECT guest_id, name FROM candidates WHERE rn <= GREATEST(v_remaining, 0)
    ),
    ins AS (
      INSERT INTO public.photo_tags (event_id, source_table, source_id, guest_id, source)
      SELECT v_event_id, 'papic_photos', p_photo_id, guest_id, 'table_qr'
      FROM to_add
      ON CONFLICT (source_table, source_id, guest_id) DO NOTHING
      RETURNING guest_id
    )
    SELECT
      (SELECT count(*)::int FROM seated),
      (SELECT count(*)::int FROM candidates),
      (SELECT count(*)::int FROM ins),
      (SELECT COALESCE(jsonb_agg(name ORDER BY name), '[]'::jsonb) FROM to_add)
    INTO v_total_at_table, v_candidate_count, v_added, v_names;

    RETURN jsonb_build_object(
      'ok', true, 'kind', 'table', 'table_label', v_table_label,
      'added', v_added, 'names', v_names,
      'total_at_table', v_total_at_table,
      'truncated', (v_candidate_count > GREATEST(v_remaining, 0)),
      'tag_count', v_current + v_added,
      'cap_reached', (v_current + v_added) >= v_cap
    );
  END IF;

  RETURN jsonb_build_object('ok', false, 'error', 'no_target');
END;
$$;
