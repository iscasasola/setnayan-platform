-- The Event Hub of a day is for the people the shop gave that day to. Event Crew are asked the question the ranks that work
-- their own clients already answer (`clients_given_to_me`: the card they are on, the client in their name, the switch on
-- Hub, Crew, or a seat the hosts gave them). The shop's owner, its managers, Marketing, a Helper, the hosts and their
-- helpers read as before, and so does somebody who holds another seat on the event. Bodies as they were, only that
-- question added. Safe to run twice.

-- The event brief, the headcount, the catering numbers, the crew meals, the seat plan, the dietary answers, the call time
-- and the shop's booked days ask this one.
CREATE OR REPLACE FUNCTION public.client_is_open_to_me(p_vendor_profile_id uuid, p_event_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
           SELECT 1 FROM public.vendor_profiles vp
            WHERE vp.vendor_profile_id = p_vendor_profile_id AND vp.user_id = auth.uid())
      OR EXISTS (
           SELECT 1 FROM public.vendor_team_members tm
            WHERE tm.vendor_profile_id = p_vendor_profile_id
              AND tm.user_id = auth.uid()
              AND tm.deactivated_at IS NULL
              AND ((tm.role <> 'agent' AND tm.duty <> 'event_crew') OR p_event_id = ANY (public.clients_given_to_me(p_vendor_profile_id))));
$function$;
-- The run of show, the shot list, the tool rows, the songs, the guests' day requests and the booked coordinator's reads.
CREATE OR REPLACE FUNCTION public.current_vendor_booked_event_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- The owner, a manager and a seat that only looks: every booking of the shop.
  SELECT ev.event_id
    FROM public.event_vendors ev
   WHERE ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
     AND ev.marketplace_vendor_id IN (
       SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
       UNION
       SELECT tm.vendor_profile_id FROM public.vendor_team_members tm
        WHERE tm.user_id = auth.uid() AND tm.deactivated_at IS NULL AND tm.role <> 'agent' AND tm.duty <> 'event_crew'
     )
  UNION
  -- The rank 'agent' and Event Crew: the bookings of the clients they were given (`client_is_open_to_me`, for the whole list at once).
  SELECT ev.event_id
    FROM public.vendor_team_members tm
   CROSS JOIN LATERAL unnest(public.clients_given_to_me(tm.vendor_profile_id)) AS given(event_id)
    JOIN public.event_vendors ev ON ev.event_id = given.event_id AND ev.marketplace_vendor_id = tm.vendor_profile_id
   WHERE tm.user_id = auth.uid()
     AND tm.deactivated_at IS NULL
     AND (tm.role = 'agent' OR tm.duty = 'event_crew')
     AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');
$function$;
CREATE OR REPLACE FUNCTION public.clients_not_given_to_me()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH seats AS MATERIALIZED (
    SELECT tm.vendor_profile_id, public.clients_given_to_me(tm.vendor_profile_id) AS given
      FROM public.vendor_team_members tm
     WHERE tm.user_id = auth.uid()
       AND tm.deactivated_at IS NULL
       AND (tm.role = 'agent' OR tm.duty = 'event_crew')
       AND NOT EXISTS (SELECT 1 FROM public.vendor_profiles vp
                        WHERE vp.vendor_profile_id = tm.vendor_profile_id AND vp.user_id = auth.uid())
  ),
  of_the_shop AS (
    SELECT ev.event_id FROM seats s JOIN public.event_vendors ev ON ev.marketplace_vendor_id = s.vendor_profile_id
    UNION
    SELECT t.event_id FROM seats s JOIN public.chat_threads t ON t.vendor_profile_id = s.vendor_profile_id
  )
  SELECT c.event_id
    FROM of_the_shop c
   WHERE c.event_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM seats s WHERE c.event_id = ANY (s.given))
     AND c.event_id NOT IN (SELECT public.current_couple_event_ids())
     AND NOT EXISTS (SELECT 1 FROM public.event_moderators m
                      WHERE m.event_id = c.event_id AND m.user_id = auth.uid() AND m.accepted_at IS NOT NULL AND m.removed_at IS NULL)
     AND NOT EXISTS (
       SELECT 1
         FROM (SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
               UNION
               SELECT tm.vendor_profile_id FROM public.vendor_team_members tm
                WHERE tm.user_id = auth.uid() AND tm.deactivated_at IS NULL AND tm.role <> 'agent' AND tm.duty <> 'event_crew') o
        WHERE EXISTS (SELECT 1 FROM public.event_vendors ev WHERE ev.event_id = c.event_id AND ev.marketplace_vendor_id = o.vendor_profile_id)
           OR EXISTS (SELECT 1 FROM public.chat_threads t WHERE t.event_id = c.event_id AND t.vendor_profile_id = o.vendor_profile_id));
$function$;
-- The same list for Event Crew alone: the rows below are read by the shop's other seats as before.
CREATE OR REPLACE FUNCTION public.crew_days_not_given_to_me()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT c.event_id
    FROM public.clients_not_given_to_me() AS c(event_id)
   WHERE EXISTS (SELECT 1 FROM public.vendor_team_members tm
                  WHERE tm.user_id = auth.uid() AND tm.deactivated_at IS NULL AND tm.duty = 'event_crew')
     AND NOT (SELECT public.is_admin())
     AND NOT EXISTS (
       SELECT 1 FROM public.vendor_team_members tm
        WHERE tm.user_id = auth.uid() AND tm.deactivated_at IS NULL AND tm.role = 'agent'
          AND (EXISTS (SELECT 1 FROM public.event_vendors ev WHERE ev.event_id = c.event_id AND ev.marketplace_vendor_id = tm.vendor_profile_id)
               OR EXISTS (SELECT 1 FROM public.chat_threads t WHERE t.event_id = c.event_id AND t.vendor_profile_id = tm.vendor_profile_id)));
$function$;
REVOKE ALL ON FUNCTION public.crew_days_not_given_to_me() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_days_not_given_to_me() TO authenticated, service_role;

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
    SELECT s.id FROM public.current_vendor_ids() AS s(id) WHERE p_event_id NOT IN (SELECT public.crew_days_not_given_to_me())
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
    SELECT s.id FROM public.current_vendor_ids() AS s(id) WHERE p_event_id NOT IN (SELECT public.crew_days_not_given_to_me())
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
-- The floor of a quote, from its newest body (20271399135817).
CREATE OR REPLACE FUNCTION public.paid_quote_floor_centavos(p_event_id uuid, p_vendor_profile_id uuid)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
           WHEN (SELECT public.chat_money_hidden(p_event_id, p_vendor_profile_id)) THEN NULL
           WHEN p_event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
             OR (p_vendor_profile_id IN (SELECT public.current_vendor_ids())
                 AND p_event_id NOT IN (SELECT public.crew_days_not_given_to_me()))
             OR p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
             OR (SELECT public.is_admin())
           THEN public.quote_floor_of(p_event_id, p_vendor_profile_id)
           ELSE NULL
         END;
$function$;
CREATE OR REPLACE FUNCTION public.chat_is_in_thread(p_thread_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT p_thread_id IN (SELECT public.current_thread_ids())
      OR EXISTS (SELECT 1 FROM public.chat_threads t
                  WHERE t.thread_id = p_thread_id
                    AND (t.vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
                         OR (t.vendor_profile_id IN (SELECT public.current_vendor_ids())
                             AND t.event_id NOT IN (SELECT public.crew_days_not_given_to_me()))));
$function$;
-- A day the shop closed by hand can hold a client's name: Event Crew see the day as taken.
CREATE OR REPLACE FUNCTION public.shop_closed_days(p_vendor_profile_id uuid)
 RETURNS TABLE(block_id uuid, vendor_profile_id uuid, pool_id uuid, block_source text, block_label text, client_name text, client_contact text, client_note text, client_time time without time zone, blocked_at timestamp with time zone, blocked_until timestamp with time zone, repeat_rule text, repeat_until date, day_part text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_runs  BOOLEAN;
  v_names BOOLEAN;
BEGIN
  PERFORM public.assert_reads_shop_days(p_vendor_profile_id);
  v_runs := COALESCE(auth.role() = 'service_role', FALSE)
         OR p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids());
  v_names := v_runs OR EXISTS (
    SELECT 1 FROM public.vendor_team_members tm
     WHERE tm.vendor_profile_id = p_vendor_profile_id
       AND tm.user_id = auth.uid()
       AND tm.deactivated_at IS NULL
       AND tm.role <> 'agent'
       AND tm.duty <> 'event_crew');
  RETURN QUERY
  SELECT b.block_id, b.vendor_profile_id, b.pool_id, b.block_source,
         CASE WHEN v_names THEN b.block_label ELSE 'Unavailable' END,
         CASE WHEN v_names THEN b.client_name END,
         CASE WHEN v_runs THEN b.client_contact END,
         CASE WHEN v_runs THEN b.client_note END,
         b.client_time, b.blocked_at, b.blocked_until, b.repeat_rule, b.repeat_until, b.day_part
    FROM public.vendor_calendar_blocks b
   WHERE b.vendor_profile_id = p_vendor_profile_id;
END;
$function$;
-- Rows of one event any seat of the shop could read by the shop alone.
DROP POLICY IF EXISTS event_date_change_answers_crew_given_days ON public.event_date_change_answers;
CREATE POLICY event_date_change_answers_crew_given_days ON public.event_date_change_answers
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())))
  WITH CHECK (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())));

DROP POLICY IF EXISTS coordinator_access_consents_crew_given_days ON public.coordinator_access_consents;
CREATE POLICY coordinator_access_consents_crew_given_days ON public.coordinator_access_consents
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())))
  WITH CHECK (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())));

DROP POLICY IF EXISTS editorial_vendor_media_crew_given_days ON public.editorial_vendor_media;
CREATE POLICY editorial_vendor_media_crew_given_days ON public.editorial_vendor_media
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())))
  WITH CHECK (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())));

DROP POLICY IF EXISTS event_supplier_story_shares_crew_given_days ON public.event_supplier_story_shares;
CREATE POLICY event_supplier_story_shares_crew_given_days ON public.event_supplier_story_shares
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())))
  WITH CHECK (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())));

DROP POLICY IF EXISTS event_vendor_booth_posters_crew_given_days ON public.event_vendor_booth_posters;
CREATE POLICY event_vendor_booth_posters_crew_given_days ON public.event_vendor_booth_posters
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())))
  WITH CHECK (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())));

DROP POLICY IF EXISTS registered_crew_devices_crew_given_days ON public.registered_crew_devices;
CREATE POLICY registered_crew_devices_crew_given_days ON public.registered_crew_devices
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())))
  WITH CHECK (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())));

DROP POLICY IF EXISTS supplier_event_wrap_ups_crew_given_days ON public.supplier_event_wrap_ups;
CREATE POLICY supplier_event_wrap_ups_crew_given_days ON public.supplier_event_wrap_ups
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())))
  WITH CHECK (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())));

DROP POLICY IF EXISTS vendor_block_scripts_crew_given_days ON public.vendor_block_scripts;
CREATE POLICY vendor_block_scripts_crew_given_days ON public.vendor_block_scripts
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())))
  WITH CHECK (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())));

DROP POLICY IF EXISTS vendor_dayof_configs_crew_given_days ON public.vendor_dayof_configs;
CREATE POLICY vendor_dayof_configs_crew_given_days ON public.vendor_dayof_configs
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())))
  WITH CHECK (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())));

DROP POLICY IF EXISTS vendor_event_sets_crew_given_days ON public.vendor_event_sets;
CREATE POLICY vendor_event_sets_crew_given_days ON public.vendor_event_sets
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())))
  WITH CHECK (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())));

DROP POLICY IF EXISTS vendor_guest_reviews_crew_given_days ON public.vendor_guest_reviews;
CREATE POLICY vendor_guest_reviews_crew_given_days ON public.vendor_guest_reviews
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())))
  WITH CHECK (NOT (event_id IN (SELECT public.crew_days_not_given_to_me())));
