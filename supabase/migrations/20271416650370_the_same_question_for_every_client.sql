-- One question for every client of a shop: the reads that asked only "is this shop booked here?" now ask what the clients
-- list, the client's page and the brief ask (20271416650310, `client_is_open_to_me`). Only the rank 'agent' (Account
-- Manager, Branch Manager) is answered differently; the shop's owner, its managers, a seat that only looks, the hosts and
-- their helpers read as before. Bodies as they were, only that question added. Safe to run twice.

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
        WHERE tm.user_id = auth.uid() AND tm.deactivated_at IS NULL AND tm.role <> 'agent'
     )
  UNION
  -- The rank 'agent': the bookings of the clients they were given (`client_is_open_to_me`, for the whole list at once).
  SELECT ev.event_id
    FROM public.vendor_team_members tm
   CROSS JOIN LATERAL unnest(public.clients_given_to_me(tm.vendor_profile_id)) AS given(event_id)
    JOIN public.event_vendors ev ON ev.event_id = given.event_id AND ev.marketplace_vendor_id = tm.vendor_profile_id
   WHERE tm.user_id = auth.uid()
     AND tm.deactivated_at IS NULL
     AND tm.role = 'agent'
     AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');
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
       -- Their own clients, as above; and an event whose hosts gave this person a seat of their own stays as it was.
       AND (
         ev.event_id IN (SELECT public.current_vendor_booked_event_ids())
         OR ev.event_id IN (SELECT m.event_id FROM public.event_moderators m
                             WHERE m.user_id = auth.uid() AND m.accepted_at IS NOT NULL AND m.removed_at IS NULL)
       )
  )
  SELECT DISTINCT m.event_id
    FROM mine m
   WHERE public.booking_is_a_coordinators(m.vendor_id);
$function$;

CREATE OR REPLACE FUNCTION public.vendor_event_dietary_list(p_event_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_ids  UUID[];
  v_categories   TEXT[];
  v_booked_ids   UUID[];
  v_not_counted  UUID[];
  v_seats        BOOLEAN;
  v_rows         JSONB;
BEGIN
  -- 🔒 ALLERGIES ARE HEALTH DATA (controller 23 Nov 2026, DECISION_LOG): only the people who run the day read them —
  -- the shop's owner, and active team members whose role (`vendor_team_members.duty`, owner 19 Nov six roles) is
  -- Shop Manager, Branch Manager, Account Manager or Event Crew. Marketing and Helper are refused, exactly like a shop
  -- not booked here (42501), so the screen says it cannot show this rather than drawing an empty list.
  -- Reuses the six-roles helper `current_vendor_duty_ids` (active seats only), never a second rule. `duty` is NOT NULL
  -- since 20271351755368's backfill, so there is no legacy seat without one.
  -- An Account Manager and a Branch Manager read their own clients' (`client_is_open_to_me`, below).
  SELECT ARRAY(
    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
    UNION SELECT public.current_vendor_duty_ids('shop_manager')
    UNION SELECT public.current_vendor_duty_ids('branch_manager')
    UNION SELECT public.current_vendor_duty_ids('account_manager')
    UNION SELECT public.current_vendor_duty_ids('event_crew')
  ) INTO v_profile_ids;

  IF v_profile_ids IS NULL OR COALESCE(array_length(v_profile_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'not_a_vendor' USING ERRCODE = '42501';
  END IF;
  v_profile_ids := public.shops_that_open_this_client(v_profile_ids, p_event_id);

  SELECT ARRAY_AGG(DISTINCT ev.category::TEXT), ARRAY_AGG(ev.vendor_id)
  INTO v_categories, v_booked_ids
  FROM public.event_vendors ev
  WHERE ev.event_id = p_event_id
    AND ev.marketplace_vendor_id = ANY (v_profile_ids)
    AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');

  IF v_categories IS NULL THEN
    RAISE EXCEPTION 'not_booked' USING ERRCODE = '42501';
  END IF;

  IF NOT (v_categories && ARRAY['catering', 'cake_maker', 'mobile_bar']) THEN
    RETURN jsonb_build_object('allowed', FALSE, 'guests', '[]'::jsonb);
  END IF;

  v_not_counted := public.guests_not_counted_for_services(p_event_id, v_booked_ids);
  v_seats := COALESCE(public.guests_may_see_seats(p_event_id), FALSE);

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'guest_id', g.guest_id,
           'name', COALESCE(NULLIF(btrim(g.display_name), ''), btrim(concat_ws(' ', g.first_name, g.last_name))),
           'meal', NULLIF(g.meal_preference::TEXT, 'no_preference'),
           'dietary', NULLIF(btrim(g.dietary_restrictions), ''),
           'table', CASE WHEN v_seats THEN t.table_label END
         ) ORDER BY (NULLIF(btrim(g.dietary_restrictions), '') IS NULL), t.table_label NULLS LAST, g.first_name, g.last_name), '[]'::jsonb)
  INTO v_rows
  FROM public.guests g
  LEFT JOIN public.event_seat_assignments a ON a.event_id = g.event_id AND a.guest_id = g.guest_id
  LEFT JOIN public.event_tables t ON t.table_id = a.table_id
  WHERE g.event_id = p_event_id
    AND g.deleted_at IS NULL
    AND g.entry_source <> 'self_added_unlisted'
    AND NOT g.passed_away
    AND g.represented_by_guest_id IS NULL
    AND g.guest_id <> ALL (v_not_counted)
    AND g.rsvp_status = 'attending'
    AND (NULLIF(btrim(g.dietary_restrictions), '') IS NOT NULL OR COALESCE(g.meal_preference::TEXT, 'no_preference') <> 'no_preference');

  RETURN jsonb_build_object('allowed', TRUE, 'guests', v_rows);
END $function$;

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
  v_profile_ids := public.shops_that_open_this_client(v_profile_ids, p_event_id);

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
  v_profile_ids := public.shops_that_open_this_client(v_profile_ids, p_event_id);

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

CREATE OR REPLACE FUNCTION public.chat_call_time_for(p_event_id uuid, p_vendor_profile_id uuid)
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH me AS (
    SELECT ev.vendor_id
      FROM public.event_vendors ev
     WHERE ev.event_id = p_event_id
       AND ev.marketplace_vendor_id = p_vendor_profile_id
  ),
  allowed AS (
    SELECT 1 WHERE (p_event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
                    AND (p_event_id IN (SELECT public.current_couple_event_ids())
                         OR p_event_id NOT IN (SELECT public.current_moderator_event_ids())
                         OR public.moderator_area_level(p_event_id, 'schedule') IS NOT NULL))
                OR p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
                OR public.client_is_open_to_me(p_vendor_profile_id, p_event_id)
                OR public.is_admin()
  ),
  tba AS (
    SELECT b.block_id FROM public.event_schedule_blocks b
     WHERE b.event_id = p_event_id AND b.parent_block_id IS NULL AND b.time_tba IS TRUE
  )
  SELECT min(b.start_at)
    FROM public.event_schedule_blocks b
   WHERE EXISTS (SELECT 1 FROM allowed)
     AND b.event_id = p_event_id
     AND b.start_at IS NOT NULL
     AND b.time_tba IS NOT TRUE
     AND (b.parent_block_id IS NULL OR b.parent_block_id NOT IN (SELECT block_id FROM tba))
     AND b.responsible_vendor_ids && ARRAY(SELECT vendor_id FROM me);
$function$;

-- The clients of this person's shops that are somebody else's on the team: closed unless another shop of theirs opens
-- the event, or they are one of its hosts or helpers. Empty for the owner, a manager, a seat that only looks, and the hosts.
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
       AND tm.role = 'agent'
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
                WHERE tm.user_id = auth.uid() AND tm.deactivated_at IS NULL AND tm.role <> 'agent') o
        WHERE EXISTS (SELECT 1 FROM public.event_vendors ev WHERE ev.event_id = c.event_id AND ev.marketplace_vendor_id = o.vendor_profile_id)
           OR EXISTS (SELECT 1 FROM public.chat_threads t WHERE t.event_id = c.event_id AND t.vendor_profile_id = o.vendor_profile_id));
$function$;
REVOKE ALL ON FUNCTION public.clients_not_given_to_me() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clients_not_given_to_me() TO authenticated, service_role;

-- The questions, forms and preparations of a client, for the shop's people.
DROP POLICY IF EXISTS event_question_requests_own_clients_only ON public.event_question_requests;
CREATE POLICY event_question_requests_own_clients_only ON public.event_question_requests AS RESTRICTIVE FOR ALL TO authenticated
  USING (event_id NOT IN (SELECT public.clients_not_given_to_me()))
  WITH CHECK (event_id NOT IN (SELECT public.clients_not_given_to_me()));

DROP POLICY IF EXISTS event_form_sends_own_clients_only ON public.event_form_sends;
CREATE POLICY event_form_sends_own_clients_only ON public.event_form_sends AS RESTRICTIVE FOR ALL TO authenticated
  USING (event_id NOT IN (SELECT public.clients_not_given_to_me()))
  WITH CHECK (event_id NOT IN (SELECT public.clients_not_given_to_me()));

DROP POLICY IF EXISTS event_preparation_items_own_clients_only ON public.event_preparation_items;
CREATE POLICY event_preparation_items_own_clients_only ON public.event_preparation_items AS RESTRICTIVE FOR ALL TO authenticated
  USING (event_id NOT IN (SELECT public.clients_not_given_to_me()))
  WITH CHECK (event_id NOT IN (SELECT public.clients_not_given_to_me()));
