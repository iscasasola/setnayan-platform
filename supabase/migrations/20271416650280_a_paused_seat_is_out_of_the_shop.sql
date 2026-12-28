-- A paused seat is not in the shop until it returns: the functions that ask which shop a person works for ask it too.
-- `current_vendor_ids()` holds the rule; a function that asks about its own caller now asks that, and one that asks
-- about somebody else carries the same condition. The shop's owner (`vendor_profiles.user_id`) is in every one of them
-- as before. Bodies as they were, only that condition added. Safe to run twice.

CREATE OR REPLACE FUNCTION public.current_vendor_booked_event_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT DISTINCT ev.event_id
  FROM public.event_vendors ev
  WHERE ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
    AND ev.marketplace_vendor_id IN (
      SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
      UNION
      SELECT public.current_vendor_ids()
    );
$function$;

CREATE OR REPLACE FUNCTION public.current_coordinator_booked_event_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH mine AS MATERIALIZED (
    SELECT ev.event_id, ev.vendor_id
      FROM public.event_vendors ev
      JOIN public.vendor_profiles vp
        ON vp.vendor_profile_id = ev.marketplace_vendor_id
     WHERE ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
       AND (
         vp.user_id = auth.uid()
         OR vp.vendor_profile_id IN (SELECT public.current_vendor_ids())
       )
  )
  SELECT DISTINCT m.event_id
    FROM mine m
   WHERE public.booking_is_a_coordinators(m.vendor_id);
$function$;

CREATE OR REPLACE FUNCTION public.get_vendor_event_brief(p_event_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_ids       UUID[];
  v_booked_categories TEXT[];
  v_my_categories     TEXT[];
  v_my_booked_ids     UUID[];
  v_not_counted       UUID[];
  v_lock_request      JSONB;
  v_stage             TEXT;
  v_dietary_allowed   BOOLEAN;
  v_event             RECORD;
  v_pax               JSONB;
  v_dietary           JSONB;
  v_timeline          JSONB;
  v_seat_plan         JSONB;
  v_share_budget      BOOLEAN;
  v_budget_band       JSONB;
  v_finalized         BOOLEAN;
  v_vendor_roster     JSONB;
  v_hosts           JSONB;
  v_payload           JSONB;
  v_fee_stage         TEXT;
  v_withheld          TEXT[];
BEGIN
  -- 1 · Resolve the caller's vendor org(s): profile owner or team member.
  SELECT ARRAY(
    SELECT vp.vendor_profile_id
    FROM public.vendor_profiles vp
    WHERE vp.user_id = auth.uid()
    UNION
    SELECT public.current_vendor_ids()
  ) INTO v_profile_ids;

  IF v_profile_ids IS NULL OR COALESCE(array_length(v_profile_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'not_a_vendor' USING ERRCODE = '42501';
  END IF;

  -- 2 · Stage gate. The LABEL still distinguishes the rungs (callers gate
  -- behaviour on 'booked'); the PAYLOAD no longer does.
  SELECT ARRAY_AGG(DISTINCT ev.category::TEXT), ARRAY_AGG(ev.vendor_id)
  INTO v_booked_categories, v_my_booked_ids
  FROM public.event_vendors ev
  WHERE ev.event_id = p_event_id
    AND ev.marketplace_vendor_id = ANY (v_profile_ids)
    AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');

  IF v_booked_categories IS NOT NULL THEN
    v_stage := 'booked';
  ELSIF EXISTS (
    -- The couple has ASKED and this supplier has not answered.
    SELECT 1 FROM public.event_vendors ev
    WHERE ev.event_id = p_event_id
      AND ev.marketplace_vendor_id = ANY (v_profile_ids)
      AND ev.lock_request_state = 'pending'
      AND ev.archived_at IS NULL
  ) THEN
    v_stage := 'requested';
  ELSIF EXISTS (
    -- An accepted thread (unchanged from before — archived or not), or a
    -- pending one that is still live.
    SELECT 1 FROM public.chat_threads t
    WHERE t.event_id = p_event_id
      AND t.vendor_profile_id = ANY (v_profile_ids)
      AND (
        t.inquiry_status = 'accepted'
        OR (t.inquiry_status = 'pending' AND t.archived_at IS NULL)
      )
  ) OR EXISTS (
    -- Any live link row for this org on this event: considering, shortlisted,
    -- or an ask that was declined / lapsed. Archived = the couple removed them.
    SELECT 1 FROM public.event_vendors ev
    WHERE ev.event_id = p_event_id
      AND ev.marketplace_vendor_id = ANY (v_profile_ids)
      AND ev.archived_at IS NULL
  ) THEN
    v_stage := 'inquiry';
  ELSE
    RAISE EXCEPTION 'not_booked' USING ERRCODE = '42501';
  END IF;

  -- The categories this org is on the event under. Booked → the locked rows
  -- (unchanged). Before agreement → every link row for this org + event, as
  -- the pre-agreement payload has always derived them.
  IF v_stage = 'booked' THEN
    v_my_categories := v_booked_categories;
  ELSE
    SELECT ARRAY_AGG(DISTINCT ev.category::TEXT) INTO v_my_categories
    FROM public.event_vendors ev
    WHERE ev.event_id = p_event_id
      AND ev.marketplace_vendor_id = ANY (v_profile_ids);
  END IF;

  SELECT e.display_name, e.event_date, e.venue_name, e.venue_address, e.region,
         e.ceremony_type, e.role_palette,
         e.monogram_text, e.monogram_color, e.monogram_font_key,
         e.monogram_frame_key, e.monogram_custom_svg, e.share_budget_band,
         e.guest_count_locked_at, e.guest_list_edit_deadline, e.headcount_basis
  INTO v_event
  FROM public.events e
  WHERE e.event_id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'event_not_found' USING ERRCODE = 'P0002';
  END IF;

  v_share_budget := COALESCE(v_event.share_budget_band, FALSE);

  -- 🍽 Guests the couple marked "Not counted for" EVERY one of this supplier's BOOKED services (20271302857885).
  -- Before agreement nothing is booked, so nobody is left out (the guest card lists booked services only).
  v_not_counted := public.guests_not_counted_for_services(p_event_id, v_my_booked_ids);

  -- ==========================================================================
  -- FINALIZED FLAG — mirrors `guestListIsClosed()` in
  -- apps/web/lib/guest-list-closed.ts EXACTLY: finalized means the HOST pressed
  -- Finalize (the stamp is written). No date finalizes anything any more
  -- (owner 2026-09-30, "i must click a finalize to finalize it").
  -- ==========================================================================
  v_finalized := (v_event.guest_count_locked_at IS NOT NULL);

  -- 3 · Pax counts (every rung — quote inputs). Soft-deleted rows excluded.
  -- 'finalized' added alongside the counts — a state flag over data already
  -- exposed, never a new number.
  SELECT jsonb_build_object(
    'invited',   COUNT(*),
    'attending', COUNT(*) FILTER (WHERE g.rsvp_status = 'attending'),
    'maybe',     COUNT(*) FILTER (WHERE g.rsvp_status = 'maybe'),
    -- "No reply" = invited and not answered (owner 2026-12-02) — `awaitsReply`, never a guest still to invite.
    'pending',   COUNT(*) FILTER (WHERE g.rsvp_status = 'pending'
                                    AND g.invitation_sent_at IS NOT NULL
                                    AND COALESCE(g.role::text, '') NOT IN ('bride', 'groom', 'celebrant')),
    -- "To invite" = not answered and never sent an invitation, never the couple — `isToInvite`. Handed so the supplier's
    -- Numbers sheet still adds up (Coming + Maybe + No reply + To invite + Can't come) now that "No reply" leaves them out.
    'to_invite', COUNT(*) FILTER (WHERE g.rsvp_status = 'pending'
                                    AND g.invitation_sent_at IS NULL
                                    AND COALESCE(g.role::text, '') NOT IN ('bride', 'groom', 'celebrant')),
    'declined',  COUNT(*) FILTER (WHERE g.rsvp_status = 'declined'),
    'finalized', v_finalized,
    -- A6-48: which guests the hosts count (events.headcount_basis — the number a supplier's pax follows). Suppliers
    -- cannot read `events`, so the brief says it; the app counts it with `headcountForBasis` (lib/guests.ts).
    'headcount_basis', COALESCE(v_event.headcount_basis, 'attending')
  ) INTO v_pax
  FROM public.guests g
  WHERE g.event_id = p_event_id AND g.deleted_at IS NULL AND g.entry_source <> 'self_added_unlisted' AND NOT g.passed_away AND g.represented_by_guest_id IS NULL AND g.guest_id <> ALL (v_not_counted);

  -- ==========================================================================
  -- BUDGET BAND — arithmetic byte-for-byte 20271213732174 (see that migration
  -- and 20270508637171 for the band derivation). Gated on share_budget_band.
  -- ==========================================================================
  IF v_share_budget THEN
    DECLARE
      v_categories TEXT[];
      v_alloc_php  BIGINT;
      v_step       BIGINT;
      v_lo         BIGINT;
      v_hi         BIGINT;
    BEGIN
      v_categories := v_my_categories;

      IF v_categories IS NOT NULL AND array_length(v_categories, 1) > 0 THEN
        -- Sum the couple's LATEST-snapshot allocation across the plan-group
        -- leaf(ies) that the vendor's category(ies) map to. The reverse map
        -- (vendor_category → plan_group leaf id) is the canonical one from
        -- lib/wedding-plan-groups.ts PLAN_GROUP.categories, inlined as a VALUES
        -- lookup so this stays a single, self-contained SECURITY DEFINER fn.
        WITH cat_to_leaf(category, plan_group) AS (
          VALUES
            ('religious_venue',        'ceremony_venue'),
            ('church_fees',            'ceremony_venue'),
            ('venue',                  'reception_venue'),
            ('planner_coordinator',    'coordinator'),
            ('officiant',              'officiant'),
            ('catering',               'catering'),
            ('crew_meals',             'crew_meals'),
            ('photographer',           'photography'),
            ('videographer',           'photography'),
            ('gown_designer',          'attire'),
            ('suit_designer',          'attire'),
            ('makeup_artist',          'hair_makeup'),
            ('hair_stylist',           'hair_makeup'),
            ('florist',                'florals_decor'),
            ('reception_decor',        'florals_decor'),
            ('band_dj',                'music_entertainment'),
            ('string_quartet',         'music_entertainment'),
            ('choir',                  'music_entertainment'),
            ('host_emcee',             'host_mc'),
            ('lights_and_sound',       'lights_sound'),
            ('led_screens',            'led_background'),
            ('mobile_bar',             'cocktail_booths'),
            ('photobooth',             'photobooth'),
            ('cake_maker',             'cake'),
            ('transportation',         'bridal_car'),
            ('transportation',         'logistics'),
            ('rings',                  'rings'),
            ('invitations_stationery', 'invitations_stationery'),
            ('security',               'logistics'),
            ('gifts_and_giveaways',    'logistics'),
            ('misc',                   'logistics')
        ),
        latest AS (
          -- The couple's most recent saved plan snapshot for this event.
          SELECT bad.snapshot_id
          FROM public.budget_allocation_decisions bad
          WHERE bad.event_id = p_event_id
          ORDER BY bad.recorded_at DESC
          LIMIT 1
        ),
        matched_leaves AS (
          -- DISTINCT so a leaf shared by two of the vendor's categories (e.g. a
          -- photo+video vendor both mapping to 'photography') is counted ONCE.
          SELECT DISTINCT c2l.plan_group
          FROM cat_to_leaf c2l
          WHERE c2l.category = ANY (v_categories)
        )
        SELECT COALESCE(SUM(bad.final_amount_php), 0)::BIGINT INTO v_alloc_php
        FROM public.budget_allocation_decisions bad
        JOIN latest l ON bad.snapshot_id = l.snapshot_id
        JOIN matched_leaves ml ON bad.canonical_service = ml.plan_group
        WHERE bad.event_id = p_event_id
          AND bad.final_amount_php IS NOT NULL
          AND bad.final_amount_php > 0;

        IF v_alloc_php IS NOT NULL AND v_alloc_php > 0 THEN
          -- step = 20% of alloc, rounded to nearest ₱5,000, floored at ₱5,000.
          v_step := GREATEST(
            (ROUND((v_alloc_php * 0.20) / 5000.0) * 5000)::BIGINT,
            5000::BIGINT
          );
          -- lo/hi bracket alloc strictly (alloc never lands on a boundary).
          v_lo := ((CEIL(v_alloc_php::NUMERIC / v_step) - 1) * v_step)::BIGINT;
          v_hi := ((FLOOR(v_alloc_php::NUMERIC / v_step) + 1) * v_step)::BIGINT;
          IF v_lo < 0 THEN v_lo := 0; END IF;
          v_budget_band := jsonb_build_object(
            'lo_centavos', v_lo * 100,
            'hi_centavos', v_hi * 100
          );
        END IF;
      END IF;
    END;
  END IF;

  -- The ask envelope: facts about the supplier's own row only. 'requested' only.
  IF v_stage = 'requested' THEN
    SELECT jsonb_build_object(
      'event_vendor_id', ev.vendor_id,
      'category',        ev.category::TEXT,
      'requested_at',    ev.lock_requested_at,
      'expires_at',      ev.lock_request_expires_at
    ) INTO v_lock_request
    FROM public.event_vendors ev
    WHERE ev.event_id = p_event_id
      AND ev.marketplace_vendor_id = ANY (v_profile_ids)
      AND ev.lock_request_state = 'pending'
      AND ev.archived_at IS NULL
    ORDER BY ev.lock_requested_at NULLS LAST
    LIMIT 1;
  END IF;

  -- Dietary counts: food-relevant categories + coordinator only (§ 7 matrix),
  -- on the categories this org is on the event under, at every rung.
  v_dietary_allowed := COALESCE(
    v_my_categories && ARRAY['catering', 'cake_maker', 'mobile_bar', 'venue', 'planner_coordinator'],
    FALSE
  );

  -- 4 · Dietary/meal rollup (attending guests only; counts, never names).
  IF v_dietary_allowed THEN
    SELECT jsonb_build_object(
      'meal_counts', COALESCE(jsonb_object_agg(m.pref, m.n) FILTER (WHERE m.pref IS NOT NULL), '{}'::jsonb),
      'restriction_notes', (
        SELECT COUNT(*) FROM public.guests g2
        WHERE g2.event_id = p_event_id AND g2.deleted_at IS NULL AND g2.entry_source <> 'self_added_unlisted' AND NOT g2.passed_away AND g2.represented_by_guest_id IS NULL AND g2.guest_id <> ALL (v_not_counted)
          AND g2.rsvp_status = 'attending'
          AND NULLIF(TRIM(g2.dietary_restrictions), '') IS NOT NULL
      )
    ) INTO v_dietary
    FROM (
      SELECT g.meal_preference::TEXT AS pref, COUNT(*) AS n
      FROM public.guests g
      WHERE g.event_id = p_event_id AND g.deleted_at IS NULL AND g.entry_source <> 'self_added_unlisted' AND NOT g.passed_away AND g.represented_by_guest_id IS NULL AND g.guest_id <> ALL (v_not_counted)
        AND g.rsvp_status = 'attending'
      GROUP BY g.meal_preference
    ) m;
  END IF;

  -- 5 · Day-of timeline: every rung since 20271235469220;
  -- couple-private `notes` excluded.
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'label', b.label,
      'block_type', b.block_type,
      'start_at', b.start_at,
      'end_at', b.end_at,
      'location', b.location
    ) ORDER BY b.start_at NULLS LAST, b.sort_order
  ), '[]'::jsonb) INTO v_timeline
  FROM public.event_schedule_blocks b
  WHERE b.event_id = p_event_id
    -- A coordinator's unreleased prep is visible to the coordinator ONLY
    -- (20270901120000: "excluded from couple/public/booked-vendor reads").
    -- This SECURITY DEFINER select never applied that, so booked suppliers
    -- could read staged lines through the brief. Closed here for every rung,
    -- before the door widens to suppliers who have not agreed to anything.
    AND b.visibility <> 'coordinator_only';

  -- 6 · Seat plan: publication status + size, never the layout itself
  -- (the read-only viewer is Phase 4).
  SELECT jsonb_build_object(
    -- 🪑 suppliers_see_seats_on_the_day: the ONE seat rule, not the switch alone.
    'published', public.guests_may_see_seats(p_event_id),
    'published_at', fp.published_at,
    'table_count', (SELECT COUNT(*) FROM public.event_tables t WHERE t.event_id = p_event_id),
    'assigned_guests', (SELECT COUNT(*) FROM public.event_seat_assignments a WHERE a.event_id = p_event_id)
  ) INTO v_seat_plan
  FROM public.event_floor_plan fp
  WHERE fp.event_id = p_event_id;

  IF v_seat_plan IS NULL THEN
    v_seat_plan := jsonb_build_object(
      'published', FALSE,
      'published_at', NULL,
      'table_count', (SELECT COUNT(*) FROM public.event_tables t WHERE t.event_id = p_event_id),
      'assigned_guests', (SELECT COUNT(*) FROM public.event_seat_assignments a WHERE a.event_id = p_event_id)
    );
  END IF;

  -- 7 · Vendor roster — the OTHER vendors locked on this event, name +
  -- category only. Same locked-status vocabulary the stage gate above already
  -- uses. The caller's own row(s) are excluded (they already know their own
  -- booking); non-marketplace vendors (marketplace_vendor_id NULL) are
  -- included, since they are still "another vendor locked on this event".
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object('vendor_name', r.vendor_name, 'category', r.category)
    ORDER BY r.category, r.vendor_name
  ), '[]'::jsonb) INTO v_vendor_roster
  FROM (
    SELECT DISTINCT ev.category::TEXT AS category,
           COALESCE(ev.vendor_name, 'Vendor') AS vendor_name
    FROM public.event_vendors ev
    WHERE ev.event_id = p_event_id
      AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
      AND (ev.marketplace_vendor_id IS NULL OR ev.marketplace_vendor_id <> ALL (v_profile_ids))
  ) r;

  v_hosts := public.event_chat_hosts(p_event_id);

  v_payload := jsonb_build_object(
    'stage', v_stage,
    'event', jsonb_build_object(
      'display_name', v_event.display_name,
      'event_date', v_event.event_date,
      'venue_name', v_event.venue_name,
      'venue_address', v_event.venue_address,
      'region', v_event.region,
      'ceremony_type', v_event.ceremony_type
    ),
    'booked_categories', COALESCE(to_jsonb(v_my_categories), '[]'::jsonb),
    'pax', v_pax,
    'dietary', v_dietary,  -- NULL when the caller's categories aren't food-relevant
    'budget_band', v_budget_band,
    'palette', COALESCE(v_event.role_palette, '{}'::jsonb),
    -- attire_guide: SHAPE-PRESERVING CONSTANT. See 20271198063551's header.
    'attire_guide', '{}'::jsonb,
    'monogram', jsonb_build_object(
      'text', v_event.monogram_text,
      'color', v_event.monogram_color,
      'font_key', v_event.monogram_font_key,
      'frame_key', v_event.monogram_frame_key,
      'custom_svg', v_event.monogram_custom_svg
    ),
    'timeline', v_timeline,
    'seat_plan', v_seat_plan,
    'vendor_roster', v_vendor_roster,
    'hosts', v_hosts
  );

  -- Before agreement: the ask envelope is added (null at 'inquiry'), and the
  -- vendor ROSTER is removed. The roster names OTHER shops; the owner granted
  -- a pre-agreement supplier the locked CATEGORIES (2026-09-08), not who holds
  -- them, and this change carries no other shop's data. Booked payload
  -- unchanged: roster present, no lock_request key.
  IF v_stage <> 'booked' THEN
    v_payload := (v_payload - 'vendor_roster')
      || jsonb_build_object('lock_request', v_lock_request);
  END IF;


  -- ==========================================================================
  -- ⛔ THE BOOKING FEE UNLOCKS THE EVENT — THE FIELD RULE, IN SQL (2026-09-20)
  -- ==========================================================================
  -- `redactBriefForStage` (apps/web/lib/event-access-stage.ts) narrows exactly
  -- these five fields for a supplier whose booking fee is not settled. Until
  -- now it narrowed them ON THE PAGE, and this SECURITY DEFINER function handed
  -- every one of them to anybody who called the RPC from their own browser
  -- session. The rule now lives here too, and the two are driven from ONE table
  -- of cases in `apps/web/tests/db/the-brief-is-sealed-in-sql.db.test.ts`.
  --
  -- 🔑 EVERY REDACTION IS SHAPE-PRESERVING, so a withheld field looks EXACTLY
  -- like a wedding with nothing planned. That is why `withheld` is added to the
  -- payload: the narrowing announces itself, and the screen can say "withheld"
  -- instead of drawing an empty wedding. The key is ABSENT when nothing was
  -- narrowed, so an unenforced payload is byte-identical to yesterday's.
  v_fee_stage := public.vendor_event_fee_gate_stage(p_event_id, v_stage = 'booked');

  IF v_fee_stage <> 'unlocked' THEN
    v_withheld := ARRAY[]::TEXT[];

    -- venue — `VENUE_WHILE_QUOTING = 'area_only'`. `region` and `ceremony_type`
    -- survive: the AREA is a stage-1 pricing input, the exact address is not.
    IF jsonb_typeof(v_payload #> '{event,venue_name}') <> 'null'
       OR jsonb_typeof(v_payload #> '{event,venue_address}') <> 'null' THEN
      v_withheld := v_withheld || 'venue'::TEXT;
    END IF;
    v_payload := jsonb_set(
      jsonb_set(v_payload, '{event,venue_name}', 'null'::jsonb, TRUE),
      '{event,venue_address}', 'null'::jsonb, TRUE);

    -- dietary (meal counts)
    IF jsonb_typeof(v_payload -> 'dietary') <> 'null' THEN
      v_withheld := v_withheld || 'dietary'::TEXT;
    END IF;
    v_payload := jsonb_set(v_payload, '{dietary}', 'null'::jsonb, TRUE);

    -- the day-of timeline
    IF jsonb_typeof(v_payload -> 'timeline') = 'array'
       AND jsonb_array_length(v_payload -> 'timeline') > 0 THEN
      v_withheld := v_withheld || 'timeline'::TEXT;
    END IF;
    v_payload := jsonb_set(v_payload, '{timeline}', '[]'::jsonb, TRUE);

    -- seat-plan status + size
    IF COALESCE((v_payload #>> '{seat_plan,table_count}')::BIGINT, 0) > 0
       OR COALESCE((v_payload #>> '{seat_plan,assigned_guests}')::BIGINT, 0) > 0 THEN
      v_withheld := v_withheld || 'seat_plan'::TEXT;
    END IF;
    v_payload := jsonb_set(v_payload, '{seat_plan}', jsonb_build_object(
      'published', FALSE,
      'published_at', NULL,
      'table_count', 0,
      'assigned_guests', 0
    ), TRUE);

    -- the couple's monogram
    IF EXISTS (
      SELECT 1 FROM jsonb_each_text(v_payload -> 'monogram') AS m(k, v)
      WHERE m.v IS NOT NULL AND m.v <> ''
    ) THEN
      v_withheld := v_withheld || 'monogram'::TEXT;
    END IF;
    v_payload := jsonb_set(v_payload, '{monogram}', jsonb_build_object(
      'text', NULL,
      'color', NULL,
      'font_key', NULL,
      'frame_key', NULL,
      'custom_svg', NULL
    ), TRUE);

    v_payload := v_payload || jsonb_build_object('withheld', to_jsonb(v_withheld));
  END IF;

  RETURN v_payload;
END;
$function$;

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
          SELECT g.meal_preference::TEXT AS pref, COUNT(*) AS n
          FROM public.event_seat_assignments a
          JOIN public.guests g ON g.guest_id = a.guest_id AND g.deleted_at IS NULL AND g.entry_source <> 'self_added_unlisted' AND NOT g.passed_away AND g.represented_by_guest_id IS NULL AND g.guest_id <> ALL (v_not_counted)
          WHERE a.table_id = et.table_id
          GROUP BY g.meal_preference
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

CREATE OR REPLACE FUNCTION public.get_vendor_catering_metrics(p_event_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_ids       UUID[];
  v_booked_categories TEXT[];
  v_my_event_vendor_ids UUID[];
  v_not_counted       UUID[];
  v_event_date        DATE;
  v_confirmed         INTEGER;
  v_maybe             INTEGER;
  v_pending           INTEGER;
  v_declined          INTEGER;
  v_invited           INTEGER;
  v_meal_counts       JSONB;
  v_per_block         JSONB;
  v_as_of             TIMESTAMPTZ;
  v_restrictions      INTEGER;
  v_is_final          BOOLEAN;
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

  -- Caller's vendor org(s): profile owner or team member (same resolution
  -- as get_vendor_event_brief).
  SELECT ARRAY(
    SELECT vp.vendor_profile_id
    FROM public.vendor_profiles vp
    WHERE vp.user_id = auth.uid()
    UNION
    SELECT public.current_vendor_ids()
  ) INTO v_profile_ids;

  IF v_profile_ids IS NULL OR COALESCE(array_length(v_profile_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'not_a_vendor' USING ERRCODE = '42501';
  END IF;

  -- Booked gate (access keys on BOOKED status).
  SELECT ARRAY_AGG(DISTINCT ev.category::TEXT), ARRAY_AGG(ev.vendor_id)
  INTO v_booked_categories, v_my_event_vendor_ids
  FROM public.event_vendors ev
  WHERE ev.event_id = p_event_id
    AND ev.marketplace_vendor_id = ANY (v_profile_ids)
    AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');

  IF v_booked_categories IS NULL THEN
    RAISE EXCEPTION 'not_booked' USING ERRCODE = '42501';
  END IF;

  -- Food-category gate — same matrix as the Brief's dietary section.
  IF NOT (v_booked_categories
          && ARRAY['catering', 'cake_maker', 'mobile_bar', 'venue', 'planner_coordinator']) THEN
    RAISE EXCEPTION 'not_food_relevant' USING ERRCODE = '42501';
  END IF;

  -- 🍽 Guests the couple marked "Not counted for" EVERY one of this supplier's booked services (20271302857885).
  v_not_counted := public.guests_not_counted_for_services(p_event_id, v_my_event_vendor_ids);

  SELECT e.event_date INTO v_event_date
  FROM public.events e WHERE e.event_id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'event_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- One pass over guests: counts only, soft-deleted rows excluded.
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE g.rsvp_status = 'attending'),
    COUNT(*) FILTER (WHERE g.rsvp_status = 'maybe'),
    COUNT(*) FILTER (WHERE g.rsvp_status = 'pending'),
    COUNT(*) FILTER (WHERE g.rsvp_status = 'declined'),
    MAX(g.rsvp_responded_at)
  INTO v_invited, v_confirmed, v_maybe, v_pending, v_declined, v_as_of
  FROM public.guests g
  WHERE g.event_id = p_event_id AND g.deleted_at IS NULL AND g.entry_source <> 'self_added_unlisted' AND NOT g.passed_away AND g.represented_by_guest_id IS NULL AND g.guest_id <> ALL (v_not_counted);

  -- Meal mix of attending guests (NULL preference surfaces as 'unspecified'
  -- so the caterer sees the gap instead of a silently short total).
  SELECT COALESCE(jsonb_object_agg(m.pref, m.n), '{}'::jsonb) INTO v_meal_counts
  FROM (
    SELECT COALESCE(g.meal_preference::TEXT, 'unspecified') AS pref, COUNT(*) AS n
    FROM public.guests g
    WHERE g.event_id = p_event_id AND g.deleted_at IS NULL AND g.entry_source <> 'self_added_unlisted' AND NOT g.passed_away AND g.represented_by_guest_id IS NULL AND g.guest_id <> ALL (v_not_counted)
      AND g.rsvp_status = 'attending'
    GROUP BY COALESCE(g.meal_preference::TEXT, 'unspecified')
  ) m;

  -- Per-block pax: cocktail pax ≠ dinner pax. invited_to_blocks is a TEXT[]
  -- on guests; all three scenarios per block so portion rules can apply
  -- their headcount basis consistently.
  SELECT COALESCE(jsonb_object_agg(b.block, jsonb_build_object(
           'confirmed', b.confirmed,
           'expected',  b.confirmed + b.maybe,
           'ceiling',   b.confirmed + b.maybe + b.pending
         )), '{}'::jsonb) INTO v_per_block
  FROM (
    SELECT u.block,
           COUNT(*) FILTER (WHERE g.rsvp_status = 'attending') AS confirmed,
           COUNT(*) FILTER (WHERE g.rsvp_status = 'maybe')     AS maybe,
           COUNT(*) FILTER (WHERE g.rsvp_status = 'pending')   AS pending
    FROM public.guests g, UNNEST(g.invited_to_blocks) AS u(block)
    WHERE g.event_id = p_event_id AND g.deleted_at IS NULL AND g.entry_source <> 'self_added_unlisted' AND NOT g.passed_away AND g.represented_by_guest_id IS NULL AND g.guest_id <> ALL (v_not_counted)
    GROUP BY u.block
  ) b;

  SELECT COUNT(*) INTO v_restrictions
  FROM public.guests g
  WHERE g.event_id = p_event_id AND g.deleted_at IS NULL AND g.entry_source <> 'self_added_unlisted' AND NOT g.passed_away AND g.represented_by_guest_id IS NULL AND g.guest_id <> ALL (v_not_counted)
    AND g.rsvp_status = 'attending'
    AND NULLIF(TRIM(g.dietary_restrictions), '') IS NOT NULL;

  -- FINAL when nobody is pending/maybe, or the event is ≤ 7 days out (the
  -- working assumption every PH caterer already uses for final pax).
  v_is_final := (v_pending + v_maybe = 0)
                OR (v_event_date IS NOT NULL AND v_event_date - CURRENT_DATE <= 7);

  RETURN jsonb_build_object(
    'as_of', v_as_of,
    'event_date', v_event_date,
    'finality', jsonb_build_object(
      'is_provisional', NOT v_is_final,
      'responded_pct', CASE WHEN v_invited = 0 THEN 0
                            ELSE ROUND((v_invited - v_pending)::NUMERIC / v_invited, 2) END,
      'pending', v_pending,
      'maybe', v_maybe
    ),
    'headcount_scenarios', jsonb_build_object(
      'confirmed', v_confirmed,
      'expected',  v_confirmed + v_maybe,
      'ceiling',   v_confirmed + v_maybe + v_pending
    ),
    'invited', v_invited,
    'declined', v_declined,
    'meal_counts', v_meal_counts,
    'per_block_headcount', v_per_block,
    'dietary_restriction_count', v_restrictions
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_vendor_crew_meals(p_event_id uuid)
 RETURNS TABLE(vendor_name text, category text, meals integer, from_listing boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_ids       UUID[];
  v_booked_categories TEXT[];
BEGIN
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

  SELECT ARRAY_AGG(DISTINCT ev.category::TEXT) INTO v_booked_categories
    FROM public.event_vendors ev
   WHERE ev.event_id = p_event_id
     AND ev.marketplace_vendor_id = ANY (v_profile_ids)
     AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');
  IF v_booked_categories IS NULL THEN
    RAISE EXCEPTION 'not_booked' USING ERRCODE = '42501';
  END IF;
  IF NOT (v_booked_categories && ARRAY['catering', 'crew_meals', 'cake_maker', 'mobile_bar', 'venue', 'planner_coordinator']) THEN
    RAISE EXCEPTION 'not_food_relevant' USING ERRCODE = '42501';
  END IF;

  -- Every BOOKED supplier whose crew the event feeds, with the host's number — or, left blank, the supplier's own
  -- listing (said, so the caterer knows it is the supplier's and not the host's). A crew of 0 is not a meal.
  RETURN QUERY
    SELECT x.vendor_name, x.category, x.meals, x.from_listing
      FROM (
        SELECT ev.vendor_name::TEXT AS vendor_name,
               ev.category::TEXT    AS category,
               COALESCE(
                 ev.crew_size,
                 (SELECT max(vs.crew_size) FROM public.vendor_services vs
                   WHERE vs.vendor_profile_id = ev.marketplace_vendor_id AND vs.crew_size IS NOT NULL)
               )::INTEGER          AS meals,
               (ev.crew_size IS NULL) AS from_listing
          FROM public.event_vendors ev
         WHERE ev.event_id = p_event_id
           AND ev.crew_meal_covered IS TRUE
           AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
      ) x
     WHERE COALESCE(x.meals, 0) > 0
     ORDER BY x.category, x.vendor_name;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_vendor_headcount_rule(p_event_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_profile_ids UUID[];
  v_booked      UUID[];
  v_first       UUID;
  v_category    TEXT;
  v_mode        TEXT;
  v_roles       public.guest_role[];
  v_groups      UUID[];
  v_chapters    UUID[];
BEGIN
  SELECT ARRAY(
    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
    UNION
    SELECT public.current_vendor_ids()
  ) INTO v_profile_ids;
  IF COALESCE(array_length(v_profile_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'not_a_vendor' USING ERRCODE = '42501';
  END IF;

  SELECT ARRAY_AGG(ev.vendor_id ORDER BY ev.vendor_id)
    INTO v_booked
    FROM public.event_vendors ev
   WHERE ev.event_id = p_event_id
     AND ev.marketplace_vendor_id = ANY (v_profile_ids)
     AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');
  IF v_booked IS NULL THEN
    RAISE EXCEPTION 'not_booked' USING ERRCODE = '42501';
  END IF;

  -- The per-head booking whose rule is told (a shop holds one booking per event).
  SELECT ev.vendor_id, ev.category::TEXT INTO v_first, v_category
    FROM public.event_vendors ev
   WHERE ev.vendor_id = ANY (v_booked) AND public.event_vendor_counts_per_head(ev.vendor_id)
   ORDER BY ev.vendor_id
   LIMIT 1;
  IF v_first IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT cr.mode, cr.roles, cr.group_ids, cr.chapter_ids INTO v_mode, v_roles, v_groups, v_chapters
    FROM public.event_vendor_count_rules cr WHERE cr.event_vendor_id = v_first;

  RETURN public.event_vendor_headcount(p_event_id, v_booked) || jsonb_build_object(
    'category', v_category,
    'mode', COALESCE(v_mode, 'all'),
    'roles', to_jsonb(COALESCE(v_roles, ARRAY[]::public.guest_role[])),
    -- The groups' LABELS (the couple's words, "Kids") — never who is in them.
    'groups', COALESCE((
      SELECT jsonb_agg(gg.label ORDER BY gg.label)
        FROM public.guest_groups gg
       WHERE gg.event_id = p_event_id AND gg.group_id = ANY (COALESCE(v_groups, ARRAY[]::UUID[]))
    ), '[]'::jsonb),
    -- The parts the service serves, by NAME (the couple's chapters) — never who is in them.
    'chapters', COALESCE((
      SELECT jsonb_agg(b.label ORDER BY b.start_at)
        FROM public.event_schedule_blocks b
       WHERE b.event_id = p_event_id
         AND b.block_id = ANY (public.event_vendor_chapter_ids(p_event_id, COALESCE(v_chapters, ARRAY[]::UUID[])))
    ), '[]'::jsonb)
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_vendor_booked_service_categories(p_event_id uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_ids UUID[];
  v_categories  TEXT[];
BEGIN
  -- Identity, resolved exactly as get_vendor_event_brief does: the profile
  -- owner OR a team member. One idiom, so the two can never disagree about who
  -- the caller is.
  SELECT ARRAY(
    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
    UNION
    SELECT public.current_vendor_ids()
  ) INTO v_profile_ids;

  -- Not a vendor at all -> nothing, rather than an exception. This feeds a
  -- REFINEMENT (which desks to offer), never a gate, so a silent empty is the
  -- correct degradation: the caller falls back to the booking's summary
  -- category, which is exactly today's behaviour.
  IF v_profile_ids IS NULL OR COALESCE(array_length(v_profile_ids, 1), 0) = 0 THEN
    RETURN ARRAY[]::TEXT[];
  END IF;

  -- The caller's OWN booking on this event, at the same booked-stage bar the
  -- brief uses. A shortlisted-but-unbooked link must not confer a desk.
  SELECT ARRAY_AGG(DISTINCT vs.category)
    INTO v_categories
    FROM public.event_vendors ev
    JOIN public.vendor_services vs
      ON vs.vendor_service_id = ANY (ev.requested_service_ids)
   WHERE ev.event_id = p_event_id
     AND ev.marketplace_vendor_id = ANY (v_profile_ids)
     AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
     AND vs.vendor_profile_id = ANY (v_profile_ids)   -- belt: only their own services
     AND vs.category IS NOT NULL
     AND btrim(vs.category) <> '';

  RETURN COALESCE(v_categories, ARRAY[]::TEXT[]);
END;
$function$;

CREATE OR REPLACE FUNCTION public._cocktail_vendor_caps(p_event_id uuid)
 RETURNS TABLE(my_ids uuid[], can_arrange boolean, can_booth boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_ids UUID[];
  v_cats        TEXT[];
  v_my          UUID[];
  v_plan        RECORD;
BEGIN
  SELECT ARRAY(
    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
    UNION
    SELECT public.current_vendor_ids()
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
$function$;

CREATE OR REPLACE FUNCTION public.coordinator_seat_by_guest_qr(p_event_id uuid, p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    SELECT public.current_vendor_ids()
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
END $function$;

CREATE OR REPLACE FUNCTION public.vendor_set_booth_poster(p_event_id uuid, p_poster_ref text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_ids UUID[];
  v_profile_id  UUID;
  v_ref         TEXT;
  v_event_date  DATE;
BEGIN
  SELECT ARRAY(
    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
    UNION
    SELECT public.current_vendor_ids()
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
$function$;

CREATE OR REPLACE FUNCTION public.vendor_set_booth_studio_content(p_event_id uuid, p_content jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_ids UUID[];
  v_profile_id  UUID;
  v_content     JSONB;
BEGIN
  SELECT ARRAY(
    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
    UNION
    SELECT public.current_vendor_ids()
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
$function$;

CREATE OR REPLACE FUNCTION public.vendor_customer_source_counts(p_vendor_profile_id uuid)
 RETURNS TABLE(in_house bigint, imported bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
BEGIN
  -- Ownership gate: only the vendor's owner OR a team member may read their own
  -- customer-source counts (DEFINER bypasses event_vendors couple-RLS).
  IF NOT EXISTS (
    SELECT 1
    FROM public.vendor_profiles vp
    WHERE vp.vendor_profile_id = p_vendor_profile_id
      AND (
        vp.user_id = auth.uid()
        OR vp.vendor_profile_id IN (SELECT public.current_vendor_ids())
      )
  ) THEN
    RETURN QUERY SELECT 0::BIGINT, 0::BIGINT;
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    -- In-house: linked, not a QR import. Counts distinct events so a couple who
    -- shortlisted the vendor for two categories still counts once.
    COUNT(DISTINCT ev.event_id)
      FILTER (WHERE ev.source IS DISTINCT FROM 'vendor_invite')::BIGINT AS in_house,
    -- Import: linked via the vendor's invite QR.
    COUNT(DISTINCT ev.event_id)
      FILTER (WHERE ev.source = 'vendor_invite')::BIGINT AS imported
  FROM public.event_vendors ev
  JOIN public.events e
    ON e.event_id = ev.event_id
   AND e.archived = FALSE
  WHERE (
    ev.marketplace_vendor_id = p_vendor_profile_id
    OR ev.linked_vendor_profile_id = p_vendor_profile_id
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.crew_pass_request(p_token text, p_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid UUID := auth.uid();
  v_code public.vendor_crew_codes%ROWTYPE;
  v_name TEXT := btrim(COALESCE(p_name, ''));
  v_pass public.vendor_crew_passes%ROWTYPE;
  v_waiting INT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_signed_in' USING ERRCODE = '42501';
  END IF;
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{32}$' THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  SELECT * INTO v_code FROM public.vendor_crew_codes WHERE token = p_token;
  IF NOT FOUND OR NOT public.crew_shop_is_booked(v_code.vendor_profile_id, v_code.event_id) THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  IF NOW() >= v_code.ends_at THEN
    RETURN jsonb_build_object('status', 'ended');
  END IF;
  IF v_code.vendor_profile_id IN (
       SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = v_uid
       UNION
       SELECT public.current_vendor_ids()) THEN
    RETURN jsonb_build_object('status', 'team', 'event_id', v_code.event_id);
  END IF;

  SELECT * INTO v_pass FROM public.vendor_crew_passes
   WHERE vendor_profile_id = v_code.vendor_profile_id AND event_id = v_code.event_id AND crew_user_id = v_uid;
  IF FOUND THEN
    IF v_pass.status = 'waiting' AND char_length(v_name) BETWEEN 1 AND 60 AND v_name <> v_pass.display_name THEN
      UPDATE public.vendor_crew_passes SET display_name = v_name WHERE pass_id = v_pass.pass_id;
    END IF;
    RETURN jsonb_build_object('status', v_pass.status, 'event_id', v_code.event_id, 'crew_role', v_pass.crew_role);
  END IF;

  IF char_length(v_name) NOT BETWEEN 1 AND 60 THEN
    RETURN jsonb_build_object('status', 'needs_name');
  END IF;
  -- A forwarded QR cannot flood the shop's Allow list.
  SELECT COUNT(*) INTO v_waiting FROM public.vendor_crew_passes
   WHERE vendor_profile_id = v_code.vendor_profile_id AND event_id = v_code.event_id AND status = 'waiting';
  IF v_waiting >= 30 THEN
    RETURN jsonb_build_object('status', 'full');
  END IF;
  INSERT INTO public.vendor_crew_passes (vendor_profile_id, event_id, crew_user_id, display_name)
  VALUES (v_code.vendor_profile_id, v_code.event_id, v_uid, v_name);
  RETURN jsonb_build_object('status', 'waiting', 'event_id', v_code.event_id, 'crew_role', 'helper');
END $function$;

CREATE OR REPLACE FUNCTION public.vendor_event_fee_gate_stage(p_event_id uuid, p_booked boolean)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      WHERE tm.user_id = auth.uid() AND tm.deactivated_at IS NULL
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
$function$;

CREATE OR REPLACE FUNCTION public.is_booked_coordinator_for(p_event_id uuid, p_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT p_event_id IS NOT NULL
     AND p_user_id IS NOT NULL
     AND EXISTS (
       SELECT 1
         FROM (SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = p_user_id
               UNION ALL
               SELECT tm.vendor_profile_id FROM public.vendor_team_members tm WHERE tm.user_id = p_user_id AND tm.deactivated_at IS NULL) mine
         JOIN public.event_vendors ev
           ON ev.event_id = p_event_id AND ev.marketplace_vendor_id = mine.vendor_profile_id
        WHERE ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
          AND public.booking_is_a_coordinators(ev.vendor_id)
     );
$function$;

CREATE OR REPLACE FUNCTION public.papic_chapter_person_in(p_block_id uuid, p_guest_id uuid, p_user_id uuid, p_one_by_one boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_event   UUID;
  v_vendors UUID[];
  v_guest   UUID := p_guest_id;
  v_role    TEXT;
BEGIN
  SELECT b.event_id, b.responsible_vendor_ids INTO v_event, v_vendors
    FROM public.event_schedule_blocks b
   WHERE b.block_id = p_block_id AND b.parent_block_id IS NULL;
  IF v_event IS NULL THEN
    RETURN FALSE;
  END IF;

  -- A signed-in person who is a guest of this event speaks for that guest.
  IF v_guest IS NULL AND p_user_id IS NOT NULL THEN
    SELECT em.guest_id INTO v_guest
      FROM public.event_members em
     WHERE em.event_id = v_event AND em.user_id = p_user_id AND em.guest_id IS NOT NULL
     LIMIT 1;
  END IF;
  -- A guest of ANOTHER event (or removed from this one) is nobody here.
  IF v_guest IS NOT NULL THEN
    SELECT g.role INTO v_role FROM public.guests g
     WHERE g.guest_id = v_guest AND g.event_id = v_event AND g.deleted_at IS NULL AND g.entry_source <> 'self_added_unlisted';
    IF NOT FOUND THEN
      v_guest := NULL;
    END IF;
  END IF;

  -- Named on a task of the chapter or of one of its moments.
  IF EXISTS (
    SELECT 1
      FROM public.event_schedule_tasks t
      JOIN public.event_schedule_blocks b ON b.block_id = t.block_id
     WHERE (b.block_id = p_block_id OR b.parent_block_id = p_block_id)
       AND (
         -- one by one: the person …
         (v_guest IS NOT NULL AND t.guest_id = v_guest)
         -- … or the booked supplier they work for
         OR (p_user_id IS NOT NULL AND t.vendor_id IN (
               SELECT ev.vendor_id FROM public.event_vendors ev
                WHERE ev.event_id = v_event
                  AND ev.marketplace_vendor_id IN (
                    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = p_user_id
                    UNION
                    SELECT tm.vendor_profile_id FROM public.vendor_team_members tm WHERE tm.user_id = p_user_id AND tm.deactivated_at IS NULL
                  )))
         -- People in this chapter also counts a group they are in, and their role.
         OR (NOT p_one_by_one AND v_guest IS NOT NULL AND (
               t.group_id IN (SELECT m.group_id FROM public.guest_group_memberships m WHERE m.guest_id = v_guest)
               OR (t.role IS NOT NULL AND v_role IS NOT NULL AND lower(btrim(t.role)) = lower(btrim(v_role)))
             ))
       )
  ) THEN
    RETURN TRUE;
  END IF;

  -- The chapter's own supplier tags (responsible_vendor_ids) — a supplier on the chapter is one by one.
  IF p_user_id IS NOT NULL AND COALESCE(array_length(v_vendors, 1), 0) > 0 AND EXISTS (
    SELECT 1 FROM public.event_vendors ev
     WHERE ev.event_id = v_event AND ev.vendor_id = ANY (v_vendors)
       AND ev.marketplace_vendor_id IN (
         SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = p_user_id
         UNION
         SELECT tm.vendor_profile_id FROM public.vendor_team_members tm WHERE tm.user_id = p_user_id AND tm.deactivated_at IS NULL
       )
  ) THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.article_shop_of(p_user_id uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT coalesce(
    (SELECT vp.vendor_profile_id FROM public.vendor_profiles vp
      WHERE vp.user_id = p_user_id ORDER BY vp.created_at LIMIT 1),
    (SELECT tm.vendor_profile_id FROM public.vendor_team_members tm
      WHERE tm.user_id = p_user_id AND tm.deactivated_at IS NULL ORDER BY tm.created_at LIMIT 1)
  )
$function$;

CREATE OR REPLACE FUNCTION public.chat_message_recipient_ids(p_thread_id uuid, p_event_id uuid, p_vendor_profile_id uuid, p_sender uuid, p_recipient uuid)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- A private line: its one reader.
  SELECT p_recipient
   WHERE p_recipient IS NOT NULL
     AND p_recipient IS DISTINCT FROM p_sender
  UNION
  -- A shared line: everyone whose unread count it moves.
  SELECT r.user_id FROM (
    SELECT ctm.user_id
      FROM public.chat_thread_members ctm
     WHERE ctm.thread_id = p_thread_id
       AND ctm.left_at IS NULL
    UNION
    SELECT c FROM public.chat_coordinator_ids(p_event_id) AS c
    UNION
    SELECT vp.user_id
      FROM public.vendor_profiles vp
     WHERE vp.vendor_profile_id = p_vendor_profile_id
       AND vp.user_id IS NOT NULL
    UNION
    SELECT vtm.user_id
      FROM public.vendor_team_members vtm
     WHERE vtm.vendor_profile_id = p_vendor_profile_id
       AND vtm.role IN ('owner', 'admin')
       AND vtm.deactivated_at IS NULL
  ) r
  WHERE p_recipient IS NULL
    AND r.user_id IS NOT NULL
    AND r.user_id IS DISTINCT FROM p_sender;
$function$;

CREATE OR REPLACE FUNCTION public.offer_creator_reach_hold(p_vendor_profile_id uuid, p_creator_user_id uuid, p_creator_rate_terms text, p_audience_rate_terms text DEFAULT NULL::text, p_reach_tokens integer DEFAULT 1, p_expires_at timestamp with time zone DEFAULT (now() + '14 days'::interval))
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_actor      UUID := auth.uid();
  v_founder    UUID;
  v_is_founder BOOLEAN;
  v_tier       TEXT;
  v_offer_id   UUID;
  v_terms      TEXT := NULLIF(btrim(COALESCE(p_creator_rate_terms, '')), '');
BEGIN
  -- Answering-member gate (identical shape to unlock_vendor_event_hold).
  IF NOT EXISTS (
    SELECT 1 FROM public.vendor_team_members tm
    WHERE tm.vendor_profile_id = p_vendor_profile_id
      AND tm.user_id = v_actor
      AND tm.role IN ('owner', 'admin', 'agent')
       AND (tm.deactivated_at IS NULL OR EXISTS (SELECT 1 FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = tm.vendor_profile_id AND vp.user_id = tm.user_id))
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN: caller is not an answering member of this vendor';
  END IF;

  IF v_terms IS NULL THEN
    RAISE EXCEPTION 'MISSING_TERMS: a creator-rate discount is required';
  END IF;

  SELECT user_id, tier_state INTO v_founder, v_tier
    FROM public.vendor_profiles WHERE vendor_profile_id = p_vendor_profile_id;
  v_is_founder := (v_actor = v_founder);

  -- EVERY PAID SIZE (owner 2026-11-22, DECISION_LOG "SUPPLIER PLANS MIRROR ICLOUD+: SAME FEATURES IN EVERY
  -- SIZE"; was Pro and up, 2026-07-16). The send is free, but it is still a paid-size capability. The error code
  -- keeps its name: the app maps it.
  IF v_tier IS NULL OR v_tier NOT IN ('solo', 'pro', 'enterprise', 'custom') THEN
    RAISE EXCEPTION 'TIER_BELOW_PRO_NO_REACH: creator offers are a Pro-and-up feature';
  END IF;

  -- Self-offer guard: a vendor founder can't offer to their own creator profile.
  IF p_creator_user_id = v_founder THEN
    RAISE EXCEPTION 'SELF_OFFER: you cannot send a discount offer to yourself';
  END IF;

  -- Eligibility: the target is a creator (>=1 PUBLISHED chapter) on a PUBLIC
  -- profile. Derived, user-native definition (no is_creator flag).
  IF NOT EXISTS (
    SELECT 1
      FROM public.creator_chapters c
      JOIN public.users u ON u.user_id = c.user_id
     WHERE c.user_id = p_creator_user_id
       AND c.status = 'published'
       AND u.public_profile_enabled = TRUE
  ) THEN
    RAISE EXCEPTION 'NOT_A_CREATOR: target has no published chapter on a public profile';
  END IF;

  -- Creator solicitation opt-out (RA-10173 must-plan). The browse hides
  -- opted-out creators; this is the server-side floor beneath it.
  IF EXISTS (
    SELECT 1 FROM public.users u
     WHERE u.user_id = p_creator_user_id
       AND u.creator_accepts_offers = FALSE
  ) THEN
    RAISE EXCEPTION 'CREATOR_OFFERS_OFF: this creator is not accepting vendor offers';
  END IF;

  -- One outstanding offer at a time (also enforced by the partial unique index).
  -- ⚠ THIS IS NOW THE ONLY THING RATIONING SENDS. The token cost used to be the
  -- economic brake; with the send free, this guard and the Pro-and-up gate are
  -- what stop a vendor blanketing every creator. Do not relax either.
  IF EXISTS (
    SELECT 1 FROM public.vendor_creator_offers
     WHERE vendor_id = p_vendor_profile_id
       AND creator_user_id = p_creator_user_id
       AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'OFFER_PENDING: you already have an outstanding offer to this creator';
  END IF;

  -- Open the offer. reach_tokens_held = 0 and escrowed_at stays NULL: nothing
  -- was charged, so the sweep must not refund and respond must not settle.
  INSERT INTO public.vendor_creator_offers
    (vendor_id, creator_user_id, creator_rate_terms, audience_rate_terms,
     status, reach_tokens_held, holder_user_id, is_founder_draw, expires_at)
  VALUES
    (p_vendor_profile_id, p_creator_user_id, v_terms,
     NULLIF(btrim(COALESCE(p_audience_rate_terms, '')), ''),
     'pending', 0, v_actor, v_is_founder, p_expires_at)
  RETURNING vendor_creator_offers.offer_id INTO v_offer_id;

  RETURN jsonb_build_object(
    'ok', true, 'escrowed', false, 'offer_id', v_offer_id,
    'tokens_charged', 0, 'creator_user_id', p_creator_user_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.unlock_vendor_event_free(p_vendor_profile_id uuid, p_event_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_region     TEXT;
  v_tokens     INT;
  v_band       SMALLINT;
  v_tier       TEXT;
  v_already    BOOLEAN;
  v_rowcount   INT;
  v_paid       BOOLEAN;
  v_actor      UUID := auth.uid();
  v_founder    UUID;
  v_seat_comp  BOOLEAN;
BEGIN
  -- (a) Answering member gate — UNCHANGED from unlock_vendor_event.
  IF NOT EXISTS (
    SELECT 1 FROM public.vendor_team_members tm
    WHERE tm.vendor_profile_id = p_vendor_profile_id
      AND tm.user_id = v_actor
      AND tm.role IN ('owner', 'admin', 'agent')
       AND (tm.deactivated_at IS NULL OR EXISTS (SELECT 1 FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = tm.vendor_profile_id AND vp.user_id = tm.user_id))
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN: caller is not an answering member of this vendor';
  END IF;

  SELECT user_id INTO v_founder FROM public.vendor_profiles
    WHERE vendor_profile_id = p_vendor_profile_id;

  SELECT EXISTS (
    SELECT 1 FROM public.vendor_event_unlocks
    WHERE vendor_profile_id = p_vendor_profile_id AND event_id = p_event_id
  ) INTO v_already;
  IF v_already THEN
    RETURN jsonb_build_object('charged', false, 'already', true, 'tokens', 0);
  END IF;

  SELECT tier_state INTO v_tier FROM public.vendor_profiles
    WHERE vendor_profile_id = p_vendor_profile_id;

  -- ↓↓↓ REMOVED vs unlock_vendor_event: the TIER_FREE_NO_INAPP raise. A free
  -- vendor is allowed to answer here (that is the whole point of this variant).

  -- Founder-seat comp — UNCHANGED.
  v_seat_comp := public.event_host_holds_founder_seat(p_event_id);

  -- ↓↓↓ REMOVED vs unlock_vendor_event: the VERIFIED_WEEKLY_LIMIT block. No
  -- 10/rolling-week cap on the free-answer path ("free unlimited inquiries").

  v_paid := (v_tier IN ('verified', 'solo', 'pro', 'enterprise'));

  SELECT region INTO v_region FROM public.events WHERE event_id = p_event_id;
  IF v_paid THEN
    SELECT r.burn_band
      INTO v_band
      FROM public.regions r
     WHERE lower(COALESCE(NULLIF(v_region, ''), '')) = lower(r.slug)
        OR lower(COALESCE(NULLIF(v_region, ''), '')) = lower(r.psgc_code)
        OR r.aliases @> ARRAY[lower(COALESCE(NULLIF(v_region, ''), ''))]
     LIMIT 1;
    IF v_band IS NULL THEN
      v_band := 1;
    END IF;
    v_tokens := v_band;
  ELSE
    v_tokens := 0;
    v_band := NULL;
  END IF;

  IF v_seat_comp THEN
    v_tokens := 0;
  END IF;

  -- Answering is FREE (packs retired) — force the burn to zero for every tier,
  -- exactly as unlock_vendor_event does.
  v_tokens := 0;

  INSERT INTO public.vendor_event_unlocks
    (vendor_profile_id, event_id, tokens_burned, region_slug, band, comp_reason)
  VALUES
    (p_vendor_profile_id, p_event_id, v_tokens, v_region, v_band,
     CASE WHEN v_seat_comp THEN 'founder' END)
  ON CONFLICT (vendor_profile_id, event_id) DO NOTHING;

  GET DIAGNOSTICS v_rowcount = ROW_COUNT;
  IF v_rowcount = 0 THEN
    RETURN jsonb_build_object('charged', false, 'already', true, 'tokens', 0);
  END IF;

  -- Burn path retained but unreachable (v_tokens is always 0) — kept identical to
  -- unlock_vendor_event so the two stay in lock-step.
  IF v_paid AND v_tokens > 0 THEN
    IF v_actor = v_founder THEN
      PERFORM public.consume_vendor_assets_per_voucher(
        p_vendor_profile_id, v_tokens, 'INQUIRY_UNLOCK', p_event_id,
        jsonb_build_object('region', v_region, 'band', v_band, 'tier', v_tier)
      );
    ELSE
      PERFORM public.consume_member_purchased_tokens(
        p_vendor_profile_id, v_actor, v_tokens, 'INQUIRY_UNLOCK', p_event_id,
        jsonb_build_object('region', v_region, 'band', v_band, 'tier', v_tier)
      );
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.chat_threads t
       WHERE t.vendor_profile_id = p_vendor_profile_id
         AND t.event_id = p_event_id
         AND t.referring_chapter_id IS NOT NULL
    ) THEN
      UPDATE public.token_redemptions_log
         SET spend_source = 'lead_unlock'
       WHERE vendor_id = p_vendor_profile_id
         AND service_code = 'INQUIRY_UNLOCK'
         AND related_event_id = p_event_id
         AND spend_source IS NULL;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'charged', (v_paid AND v_tokens > 0), 'already', false, 'tokens', v_tokens,
    'region', v_region, 'band', v_band, 'tier', v_tier,
    'founder_comp', v_seat_comp);
END;
$function$;

CREATE OR REPLACE FUNCTION public.unlock_vendor_event_hold(p_vendor_profile_id uuid, p_event_id uuid, p_thread_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_region     TEXT;
  v_tokens     INT;
  v_band       SMALLINT;
  v_tier       TEXT;
  v_already    BOOLEAN;
  v_week_count INT;
  v_rowcount   INT;
  v_paid       BOOLEAN;
  v_actor      UUID := auth.uid();
  v_founder    UUID;
  v_avail      INT;
  v_held       INT;
  v_is_founder BOOLEAN;
  v_seat_comp  BOOLEAN;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.vendor_team_members tm
    WHERE tm.vendor_profile_id = p_vendor_profile_id
      AND tm.user_id = v_actor
      AND tm.role IN ('owner', 'admin', 'agent')
       AND (tm.deactivated_at IS NULL OR EXISTS (SELECT 1 FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = tm.vendor_profile_id AND vp.user_id = tm.user_id))
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN: caller is not an answering member of this vendor';
  END IF;

  SELECT user_id INTO v_founder FROM public.vendor_profiles
    WHERE vendor_profile_id = p_vendor_profile_id;
  v_is_founder := (v_actor = v_founder);

  SELECT EXISTS (
    SELECT 1 FROM public.vendor_event_unlocks
    WHERE vendor_profile_id = p_vendor_profile_id AND event_id = p_event_id
  ) INTO v_already;
  IF v_already THEN
    RETURN jsonb_build_object('charged', false, 'held', false, 'already', true, 'tokens', 0);
  END IF;

  SELECT tier_state INTO v_tier FROM public.vendor_profiles
    WHERE vendor_profile_id = p_vendor_profile_id;
  IF v_tier IS NULL OR v_tier = 'free' THEN
    RAISE EXCEPTION 'TIER_FREE_NO_INAPP: free vendors cannot accept in-app inquiries';
  END IF;

  -- Founder-seat comp (platform founder ≠ v_is_founder, the vendor-team founder).
  v_seat_comp := public.event_host_holds_founder_seat(p_event_id);

  IF v_tier = 'verified' AND NOT v_seat_comp THEN
    SELECT COUNT(*) INTO v_week_count
      FROM public.vendor_event_unlocks
     WHERE vendor_profile_id = p_vendor_profile_id
       AND unlocked_at > NOW() - INTERVAL '7 days'
       AND comp_reason IS NULL;
    IF v_week_count >= 10 THEN
      RAISE EXCEPTION 'VERIFIED_WEEKLY_LIMIT: verified vendors can answer up to 10 in-app inquiries per week';
    END IF;
  END IF;

  v_paid := (v_tier IN ('verified', 'solo', 'pro', 'enterprise'));

  SELECT region INTO v_region FROM public.events WHERE event_id = p_event_id;
  IF v_paid THEN
    SELECT r.burn_band INTO v_band
      FROM public.regions r
     WHERE lower(COALESCE(NULLIF(v_region, ''), '')) = lower(r.slug)
        OR lower(COALESCE(NULLIF(v_region, ''), '')) = lower(r.psgc_code)
        OR r.aliases @> ARRAY[lower(COALESCE(NULLIF(v_region, ''), ''))]
     LIMIT 1;
    IF v_band IS NULL THEN v_band := 1; END IF;
    v_tokens := v_band;
  ELSE
    v_tokens := 0;
    v_band := NULL;
  END IF;

  IF v_seat_comp THEN
    v_tokens := 0;
  END IF;

  -- Reservation — FIX 1: lock the wallet row FOR UPDATE so a concurrent accept by
  -- the same holder serializes here (reads this actor's held sum only AFTER the
  -- lock, so it sees a committed concurrent hold) → no over-hold past the balance.
  -- A founder-seat comp reserves nothing (v_tokens = 0 short-circuits here).
  IF v_paid AND v_tokens > 0 THEN
    IF v_is_founder THEN
      PERFORM public.evaluate_earned_token_expiry(p_vendor_profile_id);
      SELECT COALESCE(earned_tokens, 0) + COALESCE(purchased_tokens, 0) INTO v_avail
        FROM public.vendor_wallets WHERE vendor_id = p_vendor_profile_id FOR UPDATE;
    ELSE
      SELECT COALESCE(purchased_tokens, 0) INTO v_avail
        FROM public.vendor_member_token_wallets
       WHERE vendor_id = p_vendor_profile_id AND user_id = v_actor FOR UPDATE;
    END IF;
    v_avail := COALESCE(v_avail, 0);

    SELECT COALESCE(SUM(tokens), 0) INTO v_held
      FROM public.lead_token_holds
     WHERE vendor_profile_id = p_vendor_profile_id
       AND holder_user_id = v_actor
       AND status = 'held';

    IF (v_avail - v_held) < v_tokens THEN
      RAISE EXCEPTION 'INSUFFICIENT_WALLET_BALANCES: need % tokens · available % · % already held',
        v_tokens, v_avail, v_held;
    END IF;
  END IF;

  INSERT INTO public.vendor_event_unlocks
    (vendor_profile_id, event_id, tokens_burned, region_slug, band, comp_reason)
  VALUES
    (p_vendor_profile_id, p_event_id, 0, v_region, v_band,
     CASE WHEN v_seat_comp THEN 'founder' END)
  ON CONFLICT (vendor_profile_id, event_id) DO NOTHING;

  GET DIAGNOSTICS v_rowcount = ROW_COUNT;
  IF v_rowcount = 0 THEN
    RETURN jsonb_build_object('charged', false, 'held', false, 'already', true, 'tokens', 0);
  END IF;

  IF v_seat_comp THEN
    RETURN jsonb_build_object(
      'charged', false, 'held', false, 'already', false, 'tokens', 0,
      'region', v_region, 'band', v_band, 'tier', v_tier,
      'founder_comp', true);
  END IF;

  INSERT INTO public.lead_token_holds
    (vendor_profile_id, event_id, thread_id, holder_user_id, is_founder_draw,
     tokens, band, region, tier, status)
  VALUES
    (p_vendor_profile_id, p_event_id, p_thread_id, v_actor, v_is_founder,
     v_tokens, v_band, v_region, v_tier, 'held')
  ON CONFLICT (vendor_profile_id, event_id) DO NOTHING;

  RETURN jsonb_build_object(
    'charged', false, 'held', true, 'already', false, 'tokens', v_tokens,
    'region', v_region, 'band', v_band, 'tier', v_tier);
END;
$function$;

CREATE OR REPLACE FUNCTION public.vendor_cancel_admin_motion(p_motion_id uuid)
 RETURNS vendor_admin_motions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_actor UUID := auth.uid();
  m       public.vendor_admin_motions;
BEGIN
  SELECT * INTO m FROM public.vendor_admin_motions WHERE motion_id = p_motion_id;
  IF m.motion_id IS NULL THEN RAISE EXCEPTION 'MOTION_NOT_FOUND'; END IF;
  IF m.status <> 'open' THEN RETURN m; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.vendor_team_members
       WHERE vendor_profile_id = m.vendor_profile_id AND user_id = v_actor AND role = 'admin' AND (deactivated_at IS NULL OR EXISTS (SELECT 1 FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = m.vendor_profile_id AND vp.user_id = v_actor))) THEN
    RAISE EXCEPTION 'NOT_VENDOR_ADMIN';
  END IF;
  UPDATE public.vendor_admin_motions SET status = 'cancelled', resolved_at = now()
    WHERE motion_id = p_motion_id RETURNING * INTO m;
  RETURN m;
END;
$function$;

CREATE OR REPLACE FUNCTION public.vendor_vote_admin_motion(p_motion_id uuid, p_approve boolean)
 RETURNS vendor_admin_motions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_actor UUID := auth.uid();
  m       public.vendor_admin_motions;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  SELECT * INTO m FROM public.vendor_admin_motions WHERE motion_id = p_motion_id;
  IF m.motion_id IS NULL THEN RAISE EXCEPTION 'MOTION_NOT_FOUND'; END IF;
  IF m.status <> 'open' THEN RAISE EXCEPTION 'MOTION_CLOSED'; END IF;
  IF v_actor = m.target_user_id THEN RAISE EXCEPTION 'TARGET_CANNOT_VOTE'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.vendor_team_members
       WHERE vendor_profile_id = m.vendor_profile_id AND user_id = v_actor AND role = 'admin' AND (deactivated_at IS NULL OR EXISTS (SELECT 1 FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = m.vendor_profile_id AND vp.user_id = v_actor))) THEN
    RAISE EXCEPTION 'NOT_VENDOR_ADMIN';
  END IF;

  INSERT INTO public.vendor_admin_motion_votes (motion_id, voter_user_id, approve)
  VALUES (p_motion_id, v_actor, p_approve)
  ON CONFLICT (motion_id, voter_user_id) DO UPDATE SET approve = EXCLUDED.approve, voted_at = now();

  RETURN public._resolve_vendor_admin_motion(p_motion_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.vendor_propose_admin_motion(p_vendor_profile_id uuid, p_target_user_id uuid, p_kind text DEFAULT 'demote'::text, p_new_role text DEFAULT 'agent'::text)
 RETURNS vendor_admin_motions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_actor         UUID := auth.uid();
  v_target_member UUID;
  m               public.vendor_admin_motions;
BEGIN
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOT_AUTHENTICATED'; END IF;
  IF p_kind NOT IN ('demote', 'remove') THEN RAISE EXCEPTION 'BAD_KIND'; END IF;
  IF p_kind = 'demote' AND p_new_role NOT IN ('agent', 'viewer') THEN
    RAISE EXCEPTION 'BAD_NEW_ROLE: demote target must be agent or viewer';
  END IF;
  IF p_target_user_id = v_actor THEN
    RAISE EXCEPTION 'CANNOT_TARGET_SELF: use step-down to leave the admin role';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.vendor_team_members
       WHERE vendor_profile_id = p_vendor_profile_id AND user_id = v_actor AND role = 'admin' AND (deactivated_at IS NULL OR EXISTS (SELECT 1 FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = p_vendor_profile_id AND vp.user_id = v_actor))) THEN
    RAISE EXCEPTION 'NOT_VENDOR_ADMIN';
  END IF;
  SELECT vendor_team_member_id INTO v_target_member FROM public.vendor_team_members
    WHERE vendor_profile_id = p_vendor_profile_id AND user_id = p_target_user_id AND role = 'admin';
  IF v_target_member IS NULL THEN
    RAISE EXCEPTION 'TARGET_NOT_ADMIN: only an admin can be put to a vote';
  END IF;
  IF EXISTS (SELECT 1 FROM public.vendor_admin_motions
       WHERE vendor_profile_id = p_vendor_profile_id AND target_user_id = p_target_user_id AND status = 'open') THEN
    RAISE EXCEPTION 'MOTION_ALREADY_OPEN';
  END IF;

  INSERT INTO public.vendor_admin_motions
    (vendor_profile_id, target_user_id, target_member_id, kind, new_role, proposed_by)
  VALUES (p_vendor_profile_id, p_target_user_id, v_target_member, p_kind,
          CASE WHEN p_kind = 'demote' THEN p_new_role::public.vendor_team_role
               ELSE 'agent'::public.vendor_team_role END,
          v_actor)
  RETURNING * INTO m;

  INSERT INTO public.vendor_admin_motion_votes (motion_id, voter_user_id, approve)
  VALUES (m.motion_id, v_actor, true);

  RETURN public._resolve_vendor_admin_motion(m.motion_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public._resolve_vendor_admin_motion(p_motion_id uuid)
 RETURNS vendor_admin_motions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  m           public.vendor_admin_motions;
  v_others    INT;
  v_needed    INT;
  v_approvals INT;
  v_rejections INT;
BEGIN
  SELECT * INTO m FROM public.vendor_admin_motions WHERE motion_id = p_motion_id FOR UPDATE;
  IF m.motion_id IS NULL OR m.status <> 'open' THEN
    RETURN m;
  END IF;

  SELECT count(*) INTO v_others FROM public.vendor_team_members
    WHERE vendor_profile_id = m.vendor_profile_id AND role = 'admin'
      AND user_id <> m.target_user_id
      AND (vendor_team_members.deactivated_at IS NULL OR EXISTS (SELECT 1 FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = m.vendor_profile_id AND vp.user_id = vendor_team_members.user_id));
  IF v_others < 1 THEN
    RETURN m;  -- target is the only admin; floor blocks — leave open
  END IF;

  v_needed := (v_others / 2) + 1;  -- integer division → strict majority

  SELECT count(*) FILTER (WHERE v.approve), count(*) FILTER (WHERE NOT v.approve)
    INTO v_approvals, v_rejections
  FROM public.vendor_admin_motion_votes v
  JOIN public.vendor_team_members tm
    ON tm.user_id = v.voter_user_id
   AND tm.vendor_profile_id = m.vendor_profile_id
   AND tm.role = 'admin'
   AND (tm.deactivated_at IS NULL OR EXISTS (SELECT 1 FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = m.vendor_profile_id AND vp.user_id = tm.user_id))
  WHERE v.motion_id = m.motion_id
    AND v.voter_user_id <> m.target_user_id;

  IF v_approvals >= v_needed THEN
    PERFORM set_config('app.vendor_admin_change_approved', 'true', true);
    IF m.kind = 'remove' THEN
      DELETE FROM public.vendor_team_members
        WHERE vendor_profile_id = m.vendor_profile_id AND user_id = m.target_user_id;
    ELSE
      UPDATE public.vendor_team_members
        SET role = m.new_role, updated_at = now()
        WHERE vendor_profile_id = m.vendor_profile_id AND user_id = m.target_user_id;
    END IF;
    PERFORM set_config('app.vendor_admin_change_approved', 'false', true);
    UPDATE public.vendor_admin_motions SET status = 'executed', resolved_at = now()
      WHERE motion_id = m.motion_id RETURNING * INTO m;
  ELSIF v_rejections > (v_others - v_needed) THEN
    UPDATE public.vendor_admin_motions SET status = 'rejected', resolved_at = now()
      WHERE motion_id = m.motion_id RETURNING * INTO m;
  END IF;

  RETURN m;
END;
$function$;

DROP POLICY IF EXISTS event_vendor_booth_posters_vendor_read ON public.event_vendor_booth_posters;
CREATE POLICY event_vendor_booth_posters_vendor_read ON public.event_vendor_booth_posters
  FOR SELECT
  USING (
    (SELECT public.is_admin())
    OR vendor_profile_id IN (
      SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = (SELECT auth.uid())
      UNION
      SELECT public.current_vendor_ids()
    )
  );

DROP POLICY IF EXISTS crew_devices_vendor_team_read ON public.registered_crew_devices;
CREATE POLICY crew_devices_vendor_team_read ON public.registered_crew_devices
  FOR SELECT
  USING (vendor_profile_id IN (SELECT public.current_vendor_ids()));
