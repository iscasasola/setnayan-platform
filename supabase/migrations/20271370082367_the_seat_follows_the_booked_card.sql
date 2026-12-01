-- the_seat_follows_the_booked_card
-- Created via `pnpm migration:new`. KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied).
-- ============================================================================
-- 🧭 THE COORDINATOR'S SEAT FOLLOWS THE CARD THE COUPLE BOOKED (owner 30 Nov 2026, verbatim: "Yes, seat follows card";
-- earlier: "a coordinator is a supplier").
--
-- MEASURED ON PROD (walkthrough 4, 30 Nov): a lights-and-sound shop (services = {lights_and_sound, lights_sound}) made
-- a `day_of_coordinator` service card, tapped "Not now" on "Add On-the-day coordinator to what you do?", and the
-- couple booked that card (event_vendors.service_id → the card, status 'contracted'). No coordinator seat opened and
-- nothing said so: every "is this a coordinator?" check asked ONLY the shop's own list
-- (`services_make_a_coordinator(vp.services)`), never the thing that was booked.
--
-- ── 1 · ONE FACT: `booking_is_a_coordinators(event_vendor_id)` ──────────────────────────────────────────────────
-- A booking (one `event_vendors` row) is a coordinator's when ANY of:
--   · the shop's own list is the coordinator trade (unchanged — a shop that lists coordinator is still one);
--   · the CARD that was booked is in a coordinator category: `event_vendors.service_id` → `vendor_services.category`
--     (the existing link, 20260604070000), and only a card OF THAT SHOP counts;
--   · a supplier with no shop on Setnayan: the couple's own category for the row (what lib/coordinator-grant.ts
--     already did for the emailed invite).
-- Every list is `services_make_a_coordinator` — one list, held to its TS twin by coordinator-trade-is-one-list.test.ts.
-- TS reads THIS function (`bookingIsACoordinators`, lib/coordinator-trade.ts, by RPC) — there is no second rule.
--
-- ── 2 · EVERY "BOOKED COORDINATOR" CHECK ASKS IT, PER BOOKED ROW ───────────────────────────────────────────────
-- Re-measured: the checks that mean "this shop's BOOKING on this event is the coordinator's":
--   current_coordinator_booked_event_ids · is_booked_coordinator_for (→ is_booked_coordinator) ·
--   supplier_proposes_only_for (else the card-booked coordinator's own seat is capped to "see and propose") ·
--   coordinator_seat_by_guest_qr · crew_seat_by_guest_qr · crew_schedule_door ·
--   host_agree_coordinator_access · chat_coordinator_agree_needed.
-- Each is re-stated with ONLY that predicate swapped; every other line is the latest definition, verbatim.
-- NOT changed, on purpose: `answer_claim_access_request` (keys on a claim record's own category, no booking yet),
-- `claim_ready_the_shop` (a shop's own list at claim time), and the one-time grant UPDATE of 20271357113669 (its
-- job is done). The money mask (`money_hidden_event_ids`, 20271333705710) keys on the coordinator MEMBERSHIP the seat
-- makes, so a seat opened by a card booking is masked exactly like any other — nothing to change there.
-- Closing is unchanged: `event_vendors_unbooked_closes_its_seat_trg` closes the seat stamped with the booking
-- (`opened_by_event_vendor_id`), whatever made it a coordinator's.
--
-- ── 3 · GUARDED BACKFILL ─────────────────────────────────────────────────────────────────────────────────────────
-- A booked coordinator's booking whose shop owner has NO seat row of any kind on the event gets the seat the app
-- would have opened (lib/coordinator-grant.ts `openForTheBookedShop`): accepted, the ruled grant (COORDINATOR_AREAS),
-- stamped with the booking, plus the same in-app notice. Never for: a host of the event; anybody who has or had a seat
-- there (a seat a host removed stays removed; UNIQUE (event_id, user_id) holds anyway).
-- 🔒 It honours the SAME gate the app does (lib/coordinator-grant.ts): while the Data Privacy control
-- `coordinator_consent_money` is ACTIVE, a seat opens only where the hosts RECORDED consent for that shop on that event
-- (a live `coordinator_access_consents` row) — owner 30 Nov 2026, "Consent when booking". A booking without consent
-- gets nothing; the hosts can still use the consent-gated "Promote your coordinator" form. Measured 30 Nov: the
-- control is active on prod, so this opens a seat only where such consent exists.
--
-- Never applied by hand — the pipeline's `db push --include-all` applies it.
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

-- ── 1 · the one fact ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.booking_is_a_coordinators(p_event_vendor_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT public.services_make_a_coordinator(vp.services)
        OR public.services_make_a_coordinator(ARRAY[vs.category::text])
        OR (ev.marketplace_vendor_id IS NULL AND public.services_make_a_coordinator(ARRAY[ev.category::text]))
      FROM public.event_vendors ev
      LEFT JOIN public.vendor_profiles vp ON vp.vendor_profile_id = ev.marketplace_vendor_id
      LEFT JOIN public.vendor_services vs
        ON vs.vendor_service_id = ev.service_id
       AND vs.vendor_profile_id = ev.marketplace_vendor_id
     WHERE ev.vendor_id = p_event_vendor_id
  ), FALSE);
$$;

COMMENT ON FUNCTION public.booking_is_a_coordinators(UUID) IS
  'THE coordinator-booking fact (owner 30 Nov 2026 "seat follows card"): one event_vendors row is a coordinator''s when the shop''s services are the coordinator trade, OR the booked card (service_id → vendor_services.category, a card of that shop) is, OR — no shop — the row''s own category is. Every list is services_make_a_coordinator. TS reads it by RPC (bookingIsACoordinators, lib/coordinator-trade.ts). Status is NOT part of it: callers ask "booked" themselves.';

REVOKE ALL ON FUNCTION public.booking_is_a_coordinators(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booking_is_a_coordinators(UUID) TO service_role;

-- ── 2 · every booked-coordinator check asks it ───────────────────────────────
CREATE OR REPLACE FUNCTION public.current_coordinator_booked_event_ids()
RETURNS SETOF UUID
LANGUAGE SQL SECURITY DEFINER STABLE
SET search_path = public
AS $$
  WITH mine AS MATERIALIZED (
    SELECT ev.event_id, ev.vendor_id
      FROM public.event_vendors ev
      JOIN public.vendor_profiles vp
        ON vp.vendor_profile_id = ev.marketplace_vendor_id
     WHERE ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
       AND (
         vp.user_id = auth.uid()
         OR EXISTS (
           SELECT 1 FROM public.vendor_team_members tm
           WHERE tm.vendor_profile_id = vp.vendor_profile_id
             AND tm.user_id = auth.uid()
         )
       )
  )
  SELECT DISTINCT m.event_id
    FROM mine m
   WHERE public.booking_is_a_coordinators(m.vendor_id);
$$;
COMMENT ON FUNCTION public.current_coordinator_booked_event_ids() IS
  'Events where the caller is the BOOKED COORDINATOR: a booking of their shop (owner or team member) that booking_is_a_coordinators — the shop''s list OR the booked card is the coordinator trade (owner 30 Nov 2026 "seat follows card"). The day-of requests inbox is theirs to triage, and they are not an event member, so current_event_ids() does not reach them.';

CREATE OR REPLACE FUNCTION public.is_booked_coordinator_for(p_event_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_event_id IS NOT NULL
     AND p_user_id IS NOT NULL
     AND EXISTS (
       SELECT 1
         FROM public.event_vendors ev
         JOIN public.vendor_profiles vp ON vp.vendor_profile_id = ev.marketplace_vendor_id
        WHERE ev.event_id = p_event_id
          AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
          AND (
            vp.user_id = p_user_id
            OR EXISTS (
              SELECT 1 FROM public.vendor_team_members tm
               WHERE tm.vendor_profile_id = vp.vendor_profile_id
                 AND tm.user_id = p_user_id
            )
          )
          AND public.booking_is_a_coordinators(ev.vendor_id)
     );
$$;

CREATE OR REPLACE FUNCTION public.supplier_proposes_only_for(p_event_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH shops AS (
    SELECT vp.vendor_profile_id
      FROM public.vendor_profiles vp
     WHERE vp.user_id = p_user_id
    UNION
    SELECT vp.vendor_profile_id
      FROM public.vendor_team_members tm
      JOIN public.vendor_profiles vp ON vp.vendor_profile_id = tm.vendor_profile_id
     WHERE tm.user_id = p_user_id
  ),
  booked AS (
    SELECT ev.vendor_id
      FROM shops s
      JOIN public.event_vendors ev ON ev.marketplace_vendor_id = s.vendor_profile_id
     WHERE ev.event_id = p_event_id
       AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
  )
  SELECT p_event_id IS NOT NULL
     AND p_user_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM booked)
     AND NOT EXISTS (SELECT 1 FROM booked b WHERE public.booking_is_a_coordinators(b.vendor_id))
     -- A HOST is never "a supplier who proposes", even when their own shop is booked on their own event (the groom's
     -- studio at his wedding, a co-host who runs the caterer): the hosts have the final say.
     AND NOT EXISTS (
       SELECT 1 FROM public.event_members em
        WHERE em.event_id = p_event_id AND em.user_id = p_user_id AND em.member_type = 'couple'
     );
$$;
COMMENT ON FUNCTION public.supplier_proposes_only_for(UUID, UUID) IS
  'True when p_user_id is a booked supplier on the event none of whose booked rows is a coordinator''s (booking_is_a_coordinators: the shop''s list or the booked card), and is not a host of it (owner 8 Nov 2026; card 30 Nov 2026). Such a supplier sees what they were granted and proposes changes; only hosts and the booked coordinator write. Internal — asked by moderator_area_level(_of) of the seat holder.';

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

CREATE OR REPLACE FUNCTION public.crew_schedule_door(p_event_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_shop   UUID;
  v_role   TEXT;
BEGIN
  -- 1 · an allowed, unexpired pass on THIS event — a Member's (a Helper's pass opens no schedule)
  SELECT p.vendor_profile_id, p.crew_role INTO v_shop, v_role
    FROM public.vendor_crew_passes p
    JOIN public.vendor_crew_codes c
      ON c.vendor_profile_id = p.vendor_profile_id AND c.event_id = p.event_id
   WHERE p.event_id = p_event_id
     AND p.crew_user_id = auth.uid()
     AND p.status = 'allowed'
     AND NOW() < c.ends_at
   LIMIT 1;
  IF v_shop IS NULL THEN
    RETURN 'no_crew_pass';
  END IF;
  IF v_role IS DISTINCT FROM 'member' THEN
    RETURN 'not_a_member';
  END IF;

  -- 2 · that shop is booked on THIS event, carrying the coordinator tile (the one shop that runs the programme)
  IF NOT EXISTS (
    SELECT 1 FROM public.event_vendors ev
      JOIN public.vendor_profiles vp ON vp.vendor_profile_id = ev.marketplace_vendor_id
     WHERE ev.event_id = p_event_id
       AND ev.marketplace_vendor_id = v_shop
       AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
       AND public.booking_is_a_coordinators(ev.vendor_id)
  ) THEN
    RETURN 'not_the_coordinator';
  END IF;

  RETURN 'ok';
END;
$$;

CREATE OR REPLACE FUNCTION public.host_agree_coordinator_access(p_event_id UUID, p_vendor_profile_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN 'unauthenticated';
  END IF;
  IF p_event_id NOT IN (SELECT public.current_couple_event_ids()) THEN
    RETURN 'not_a_host';
  END IF;
  SELECT business_name INTO v_name
    FROM public.vendor_profiles WHERE vendor_profile_id = p_vendor_profile_id;
  -- A coordinator by its own list (as before) OR by a coordinator card it has on this event (30 Nov 2026).
  IF v_name IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.event_vendors ev
        WHERE ev.event_id = p_event_id AND ev.marketplace_vendor_id = p_vendor_profile_id
          AND public.booking_is_a_coordinators(ev.vendor_id))
     AND NOT public.services_make_a_coordinator((SELECT vp.services FROM public.vendor_profiles vp
                                                  WHERE vp.vendor_profile_id = p_vendor_profile_id)) THEN
    RETURN 'not_a_coordinator';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.event_vendors
                  WHERE event_id = p_event_id AND marketplace_vendor_id = p_vendor_profile_id) THEN
    RETURN 'not_booked';
  END IF;
  IF EXISTS (SELECT 1 FROM public.coordinator_access_consents
              WHERE event_id = p_event_id AND vendor_profile_id = p_vendor_profile_id AND revoked_at IS NULL) THEN
    RETURN 'already';
  END IF;
  INSERT INTO public.coordinator_access_consents
    (event_id, vendor_profile_id, consented_by_user_id, coordinator_label, scope_version)
  VALUES (p_event_id, p_vendor_profile_id, auth.uid(), left(v_name, 120), 'supplier-proof-v1');
  PERFORM public.chat_record_post_line(p_event_id, p_vendor_profile_id,
    'Access agreed · ' || left(v_name, 80) || ' can now help build the whole event',
    'Access agreed · they can now help build the whole event');
  RETURN 'ok';
END;
$$;

CREATE OR REPLACE FUNCTION public.chat_coordinator_agree_needed(p_event_id UUID, p_vendor_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT EXISTS (SELECT 1 FROM public.event_vendors ev
                    WHERE ev.event_id = p_event_id AND ev.marketplace_vendor_id = p_vendor_profile_id
                      AND public.booking_is_a_coordinators(ev.vendor_id))
       AND NOT EXISTS (SELECT 1 FROM public.coordinator_access_consents c
                        WHERE c.event_id = p_event_id AND c.vendor_profile_id = p_vendor_profile_id
                          AND c.revoked_at IS NULL)
      FROM public.vendor_profiles vp
     WHERE vp.vendor_profile_id = p_vendor_profile_id
       AND (p_event_id IN (SELECT public.current_event_ids())
            OR p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
            OR p_vendor_profile_id IN (SELECT public.current_vendor_ids())
            OR public.is_admin())
  ), FALSE);
$$;

-- ── 3 · guarded backfill ─────────────────────────────────────────────────────
-- ▼ BACKFILL (tests/db/the-seat-follows-the-booked-card.db.test.ts re-runs exactly this block)
DO $backfill$
DECLARE
  v_opened INTEGER;
  v_gated  BOOLEAN := EXISTS (SELECT 1 FROM public.data_privacy_controls
                               WHERE control_key = 'coordinator_consent_money' AND status = 'active');
BEGIN

  WITH due AS (
    SELECT DISTINCT ON (ev.event_id, vp.user_id)
           ev.event_id, ev.vendor_id, vp.user_id AS owner_id, ev.vendor_name,
           NULLIF(lower(btrim(COALESCE(ev.contact_email, ''))), '') AS email,
           ev.lock_requested_by_user_id
      FROM public.event_vendors ev
      JOIN public.vendor_profiles vp ON vp.vendor_profile_id = ev.marketplace_vendor_id
     WHERE ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
       AND vp.user_id IS NOT NULL
       AND public.booking_is_a_coordinators(ev.vendor_id)
       AND NOT EXISTS (SELECT 1 FROM public.event_moderators m
                        WHERE m.event_id = ev.event_id AND m.user_id = vp.user_id)
       AND NOT EXISTS (SELECT 1 FROM public.event_members em
                        WHERE em.event_id = ev.event_id AND em.user_id = vp.user_id AND em.member_type = 'couple')
       -- Consent first: while the gate is active, only where the hosts RECORDED consent for this shop on this event.
       AND (NOT v_gated OR EXISTS (SELECT 1 FROM public.coordinator_access_consents c
                                    WHERE c.event_id = ev.event_id AND c.vendor_profile_id = ev.marketplace_vendor_id
                                      AND c.revoked_at IS NULL))
     ORDER BY ev.event_id, vp.user_id, ev.created_at
  ),
  opened AS (
    INSERT INTO public.event_moderators
      (event_id, user_id, role_subtype, display_label, permissions_json, invited_by_user_id,
       invitation_email, invitation_sent_at, accepted_at, opened_by_event_vendor_id)
    SELECT d.event_id, d.owner_id, 'wedding_planner_external', d.vendor_name,
           jsonb_build_object(
             'edit_all', true, 'checkout', false, 'invite_hosts', true, 'remove_hosts', false,
             'areas', jsonb_build_object(
               'guest_list', 'edit', 'seat_plan', 'edit', 'schedule', 'edit', 'vendors', 'edit',
               'invitations', 'edit', 'mood_board', 'edit', 'budget', 'view', 'payments', 'view',
               'photos', NULL)),
           d.lock_requested_by_user_id, d.email, NOW(), NOW(), d.vendor_id
      FROM due d
    ON CONFLICT DO NOTHING
    RETURNING event_id, user_id
  )
  -- The same words as coordinatorOpenedNotice (lib/coordinator-invite-notice.ts). In the app only, never email.
  INSERT INTO public.notifications (user_id, type, title, body, related_url, event_id)
  SELECT o.user_id,
         'coordinator_invited'::public.notification_type,
         left(format('You can now open %s', COALESCE(NULLIF(btrim(e.display_name), ''), 'A couple’s event')), 160),
         'You’re booked as their coordinator. Their dashboard is open to you — everything except Memories and paying.',
         '/dashboard/' || o.event_id::text,
         o.event_id
    FROM opened o
    JOIN public.events e ON e.event_id = o.event_id;
  GET DIAGNOSTICS v_opened = ROW_COUNT;
  RAISE NOTICE 'the_seat_follows_the_booked_card: % coordinator seat(s) opened (consent gate active: %)', v_opened, v_gated;
END
$backfill$;
-- ▲ BACKFILL

COMMIT;
