-- The team role decides who changes a shop's lists on the event day.
--
-- Reading stays as it is; a shop's sets are read by its whole team, as its other lists of the day. Changing the day's
-- lists asks one question, the one the app already asks (`dayReach`):
-- whoever may change this client, Event Crew given this event, or anybody on the team the shop switched on for this one
-- event (vendor_event_access_grants). Account and Branch Managers also choose which tools are on for the events given to
-- them. Additive and idempotent; no row is touched.

CREATE OR REPLACE FUNCTION public.may_work_the_day(p_vendor_profile_id uuid, p_event_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    public.may_change_client(p_vendor_profile_id, p_event_id)
    OR EXISTS (
      SELECT 1 FROM public.vendor_team_members tm
       WHERE tm.vendor_profile_id = p_vendor_profile_id
         AND tm.user_id = auth.uid()
         AND tm.deactivated_at IS NULL
         AND ((tm.duty = 'event_crew' AND p_event_id = ANY (public.clients_given_to_me(p_vendor_profile_id)))
              OR EXISTS (
                SELECT 1 FROM public.vendor_event_access_grants g
                 WHERE g.vendor_profile_id = p_vendor_profile_id
                   AND g.event_id = p_event_id
                   AND g.grantee_user_id = auth.uid()
                   AND g.revoked_at IS NULL))),
    false);
$$;
COMMENT ON FUNCTION public.may_work_the_day(uuid, uuid) IS
  'May the caller change this shop''s lists on this event''s day: whoever may change the client, Event Crew given the event, or a teammate the shop switched on for it.';

-- The same question where the row names no shop: the events booked with a shop for which the caller works the day, and
-- those among them where that shop is the event's coordinator.
CREATE OR REPLACE FUNCTION public.my_booked_day_event_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT DISTINCT ev.event_id
    FROM public.event_vendors ev
   WHERE ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
     AND (ev.marketplace_vendor_id IN (SELECT public.current_vendor_profile_ids())
          OR ev.marketplace_vendor_id IN (SELECT public.current_vendor_ids()))
     AND public.may_work_the_day(ev.marketplace_vendor_id, ev.event_id);
$$;
COMMENT ON FUNCTION public.my_booked_day_event_ids() IS
  'Events booked with a shop for which the caller works the day (may_work_the_day). current_vendor_booked_event_ids is the wider set that may read.';

CREATE OR REPLACE FUNCTION public.my_coordinated_day_event_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH mine AS MATERIALIZED (
    SELECT ev.event_id, ev.vendor_id
      FROM public.event_vendors ev
     WHERE ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
       AND (ev.marketplace_vendor_id IN (SELECT public.current_vendor_profile_ids())
            OR ev.marketplace_vendor_id IN (SELECT public.current_vendor_ids()))
       AND public.may_work_the_day(ev.marketplace_vendor_id, ev.event_id)
  )
  SELECT DISTINCT m.event_id FROM mine m WHERE public.booking_is_a_coordinators(m.vendor_id);
$$;
COMMENT ON FUNCTION public.my_coordinated_day_event_ids() IS
  'Events whose booked coordinator is a shop for which the caller works the day. current_coordinator_booked_event_ids is the wider set that may read.';

-- A shop's sets for an event: whoever works that day for that shop, and whomever that shop switched on for the event, also
-- without a seat of their own there (an act's player). A paused seat waits: the switch works again when the seat does.
CREATE OR REPLACE FUNCTION public.may_change_the_sets(p_vendor_profile_id uuid, p_event_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    public.is_admin()
    OR public.may_work_the_day(p_vendor_profile_id, p_event_id)
    OR (EXISTS (
          SELECT 1 FROM public.vendor_event_access_grants g
           WHERE g.vendor_profile_id = p_vendor_profile_id
             AND g.event_id = p_event_id
             AND g.grantee_user_id = auth.uid()
             AND g.revoked_at IS NULL)
        AND NOT EXISTS (
          SELECT 1 FROM public.vendor_team_members tm
           WHERE tm.vendor_profile_id = p_vendor_profile_id
             AND tm.user_id = auth.uid()
             AND tm.deactivated_at IS NOT NULL)),
    false);
$$;
COMMENT ON FUNCTION public.may_change_the_sets(uuid, uuid) IS
  'May the caller change this shop''s sets for this event: may_work_the_day, or switched on for the event by that shop.';

REVOKE ALL ON FUNCTION public.may_change_the_sets(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.may_change_the_sets(uuid, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.may_work_the_day(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_booked_day_event_ids() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_coordinated_day_event_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.may_work_the_day(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_booked_day_event_ids() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_coordinated_day_event_ids() TO authenticated, service_role;

-- 1. The hub tools' rows (counts, scores, ticks), the shot list and the script: the shop's own lists.
DROP POLICY IF EXISTS vendor_hub_tool_entries_the_role_works_the_day_insert ON public.vendor_hub_tool_entries;
CREATE POLICY vendor_hub_tool_entries_the_role_works_the_day_insert ON public.vendor_hub_tool_entries
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.may_work_the_day(vendor_profile_id, event_id));
DROP POLICY IF EXISTS vendor_hub_tool_entries_the_role_works_the_day_update ON public.vendor_hub_tool_entries;
CREATE POLICY vendor_hub_tool_entries_the_role_works_the_day_update ON public.vendor_hub_tool_entries
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.may_work_the_day(vendor_profile_id, event_id))
  WITH CHECK (public.may_work_the_day(vendor_profile_id, event_id));
DROP POLICY IF EXISTS vendor_hub_tool_entries_the_role_works_the_day_delete ON public.vendor_hub_tool_entries;
CREATE POLICY vendor_hub_tool_entries_the_role_works_the_day_delete ON public.vendor_hub_tool_entries
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (public.may_work_the_day(vendor_profile_id, event_id));

DROP POLICY IF EXISTS event_shot_list_items_the_role_works_the_day_insert ON public.event_shot_list_items;
CREATE POLICY event_shot_list_items_the_role_works_the_day_insert ON public.event_shot_list_items
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.may_work_the_day(vendor_profile_id, event_id));
DROP POLICY IF EXISTS event_shot_list_items_the_role_works_the_day_update ON public.event_shot_list_items;
CREATE POLICY event_shot_list_items_the_role_works_the_day_update ON public.event_shot_list_items
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.may_work_the_day(vendor_profile_id, event_id))
  WITH CHECK (public.may_work_the_day(vendor_profile_id, event_id));
DROP POLICY IF EXISTS event_shot_list_items_the_role_works_the_day_delete ON public.event_shot_list_items;
CREATE POLICY event_shot_list_items_the_role_works_the_day_delete ON public.event_shot_list_items
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (public.may_work_the_day(vendor_profile_id, event_id));

DROP POLICY IF EXISTS vendor_block_scripts_the_role_works_the_day_insert ON public.vendor_block_scripts;
CREATE POLICY vendor_block_scripts_the_role_works_the_day_insert ON public.vendor_block_scripts
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (((SELECT public.is_admin()) OR public.may_work_the_day(vendor_profile_id, event_id)));
DROP POLICY IF EXISTS vendor_block_scripts_the_role_works_the_day_update ON public.vendor_block_scripts;
CREATE POLICY vendor_block_scripts_the_role_works_the_day_update ON public.vendor_block_scripts
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (((SELECT public.is_admin()) OR public.may_work_the_day(vendor_profile_id, event_id)))
  WITH CHECK (((SELECT public.is_admin()) OR public.may_work_the_day(vendor_profile_id, event_id)));
DROP POLICY IF EXISTS vendor_block_scripts_the_role_works_the_day_delete ON public.vendor_block_scripts;
CREATE POLICY vendor_block_scripts_the_role_works_the_day_delete ON public.vendor_block_scripts
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (((SELECT public.is_admin()) OR public.may_work_the_day(vendor_profile_id, event_id)));

-- The photos a shop adds to an event's story: taken away by whoever may change the client, or by the one who added them.
DROP POLICY IF EXISTS editorial_vendor_media_the_role_works_the_day_delete ON public.editorial_vendor_media;
CREATE POLICY editorial_vendor_media_the_role_works_the_day_delete ON public.editorial_vendor_media
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((SELECT public.is_admin())
    OR public.may_change_client(vendor_profile_id, event_id)
    OR (created_by = (SELECT auth.uid()) AND public.may_work_the_day(vendor_profile_id, event_id)));

-- An event is wrapped up by whoever may change the client.
DROP POLICY IF EXISTS supplier_event_wrap_ups_the_role_works_the_day_insert ON public.supplier_event_wrap_ups;
CREATE POLICY supplier_event_wrap_ups_the_role_works_the_day_insert ON public.supplier_event_wrap_ups
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.may_change_client(vendor_profile_id, event_id));

-- The sets and their songs: one policy for everything becomes one for reading (the shop's own team, as its other lists
-- of the day, and whoever may change them) and three for changing. The couple's own policy is as it was.
DROP POLICY IF EXISTS vendor_event_sets_act_manage ON public.vendor_event_sets;
DROP POLICY IF EXISTS vendor_event_sets_act_read ON public.vendor_event_sets;
CREATE POLICY vendor_event_sets_act_read ON public.vendor_event_sets
  FOR SELECT TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_ids())
    OR public.may_change_the_sets(vendor_profile_id, event_id));
DROP POLICY IF EXISTS vendor_event_sets_the_day_insert ON public.vendor_event_sets;
CREATE POLICY vendor_event_sets_the_day_insert ON public.vendor_event_sets
  FOR INSERT TO authenticated
  WITH CHECK (public.may_change_the_sets(vendor_profile_id, event_id));
DROP POLICY IF EXISTS vendor_event_sets_the_day_update ON public.vendor_event_sets;
CREATE POLICY vendor_event_sets_the_day_update ON public.vendor_event_sets
  FOR UPDATE TO authenticated
  USING (public.may_change_the_sets(vendor_profile_id, event_id))
  WITH CHECK (public.may_change_the_sets(vendor_profile_id, event_id));
DROP POLICY IF EXISTS vendor_event_sets_the_day_delete ON public.vendor_event_sets;
CREATE POLICY vendor_event_sets_the_day_delete ON public.vendor_event_sets
  FOR DELETE TO authenticated
  USING (public.may_change_the_sets(vendor_profile_id, event_id));
DROP POLICY IF EXISTS vendor_event_set_songs_act_manage ON public.vendor_event_set_songs;
DROP POLICY IF EXISTS vendor_event_set_songs_act_read ON public.vendor_event_set_songs;
CREATE POLICY vendor_event_set_songs_act_read ON public.vendor_event_set_songs
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.vendor_event_sets s
     WHERE s.set_id = vendor_event_set_songs.set_id
       AND (s.vendor_profile_id IN (SELECT public.current_vendor_ids())
         OR public.may_change_the_sets(s.vendor_profile_id, s.event_id))));
DROP POLICY IF EXISTS vendor_event_set_songs_the_day_insert ON public.vendor_event_set_songs;
CREATE POLICY vendor_event_set_songs_the_day_insert ON public.vendor_event_set_songs
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.vendor_event_sets s WHERE s.set_id = vendor_event_set_songs.set_id AND public.may_change_the_sets(s.vendor_profile_id, s.event_id)));
DROP POLICY IF EXISTS vendor_event_set_songs_the_day_update ON public.vendor_event_set_songs;
CREATE POLICY vendor_event_set_songs_the_day_update ON public.vendor_event_set_songs
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.vendor_event_sets s WHERE s.set_id = vendor_event_set_songs.set_id AND public.may_change_the_sets(s.vendor_profile_id, s.event_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.vendor_event_sets s WHERE s.set_id = vendor_event_set_songs.set_id AND public.may_change_the_sets(s.vendor_profile_id, s.event_id)));
DROP POLICY IF EXISTS vendor_event_set_songs_the_day_delete ON public.vendor_event_set_songs;
CREATE POLICY vendor_event_set_songs_the_day_delete ON public.vendor_event_set_songs
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.vendor_event_sets s WHERE s.set_id = vendor_event_set_songs.set_id AND public.may_change_the_sets(s.vendor_profile_id, s.event_id)));

-- 2. The day's requests, the control-room notes and the live-watch checks also belong to the hosts. These five policies
--    are written again with one change each: the shop's arm asks for the caller's own day events
--    (my_booked_day_event_ids / my_coordinated_day_event_ids) where it asked for every booked one. A supplier's request
--    also names a shop the caller works for. The hosts' arms are as they were.
DROP POLICY IF EXISTS event_day_requests_vendor_insert ON public.event_day_requests;
CREATE POLICY event_day_requests_vendor_insert ON public.event_day_requests
  FOR INSERT TO authenticated
  WITH CHECK (author_user_id = (SELECT auth.uid()) AND origin = 'vendor'
    AND event_id IN (SELECT public.my_booked_day_event_ids())
    AND public.may_work_the_day(author_vendor_profile_id, event_id));
DROP POLICY IF EXISTS event_day_requests_coordinator_insert ON public.event_day_requests;
CREATE POLICY event_day_requests_coordinator_insert ON public.event_day_requests
  FOR INSERT TO authenticated
  WITH CHECK (author_user_id = (SELECT auth.uid()) AND origin = 'coordinator'
    AND event_id IN (SELECT public.my_coordinated_day_event_ids()));
DROP POLICY IF EXISTS event_day_requests_event_update ON public.event_day_requests;
CREATE POLICY event_day_requests_event_update ON public.event_day_requests
  FOR UPDATE TO authenticated
  USING (event_id IN (SELECT public.current_event_team_ids())
    OR event_id IN (SELECT public.my_coordinated_day_event_ids())
    OR event_id IN (SELECT l.event_id FROM public.current_moderator_area_levels('schedule') l(event_id, level) WHERE l.level = 'edit'))
  WITH CHECK (event_id IN (SELECT public.current_event_team_ids())
    OR event_id IN (SELECT public.my_coordinated_day_event_ids())
    OR event_id IN (SELECT l.event_id FROM public.current_moderator_area_levels('schedule') l(event_id, level) WHERE l.level = 'edit'));
DROP POLICY IF EXISTS event_stage_notes_event_insert ON public.event_stage_notes;
CREATE POLICY event_stage_notes_event_insert ON public.event_stage_notes
  FOR INSERT TO authenticated
  WITH CHECK (author_user_id = (SELECT auth.uid()) AND (
    event_id IN (SELECT public.current_event_team_ids())
    OR event_id IN (SELECT public.my_coordinated_day_event_ids())
    OR event_id IN (SELECT l.event_id FROM public.current_moderator_area_levels('schedule') l(event_id, level) WHERE l.level = 'edit')));
DROP POLICY IF EXISTS live_watch_venue_checks_team_insert ON public.live_watch_venue_checks;
CREATE POLICY live_watch_venue_checks_team_insert ON public.live_watch_venue_checks
  FOR INSERT TO authenticated
  WITH CHECK (event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
    OR event_id IN (SELECT public.current_moderator_event_ids())
    OR event_id IN (SELECT public.my_coordinated_day_event_ids()));

-- 3. Which tools are on for an event: the team sees the shop's choice; whoever may change this client changes it.
DROP POLICY IF EXISTS vendor_dayof_configs_team_read ON public.vendor_dayof_configs;
CREATE POLICY vendor_dayof_configs_team_read ON public.vendor_dayof_configs
  FOR SELECT TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_ids()));
DROP POLICY IF EXISTS vendor_dayof_configs_given_client_insert ON public.vendor_dayof_configs;
CREATE POLICY vendor_dayof_configs_given_client_insert ON public.vendor_dayof_configs
  FOR INSERT TO authenticated
  WITH CHECK (event_id IN (SELECT public.current_vendor_booked_event_ids()) AND public.may_change_client(vendor_profile_id, event_id));
DROP POLICY IF EXISTS vendor_dayof_configs_given_client_update ON public.vendor_dayof_configs;
CREATE POLICY vendor_dayof_configs_given_client_update ON public.vendor_dayof_configs
  FOR UPDATE TO authenticated
  USING (public.may_change_client(vendor_profile_id, event_id))
  WITH CHECK (event_id IN (SELECT public.current_vendor_booked_event_ids()) AND public.may_change_client(vendor_profile_id, event_id));

-- 4. Starting the next part of the program for a coordinator's shop: whoever works that day. The function is as it was
--    (20271416912565_a_chapter_with_no_time_is_never_started.sql) but for that one arm.
CREATE OR REPLACE FUNCTION public.advance_schedule_block(p_block_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event_id   UUID;
  v_run_state  public.schedule_run_state;
  v_sort_order INT;
  v_start_at   TIMESTAMPTZ;
  v_rows       INTEGER;
  v_live_count INTEGER;
  v_next_id    UUID;
BEGIN
  -- FOR UPDATE serializes concurrent advancers (double-tap / two devices): the
  -- second waits, re-reads the now-changed row, and is caught by the idempotent
  -- branches below.
  SELECT event_id, run_state, sort_order, start_at
    INTO v_event_id, v_run_state, v_sort_order, v_start_at
    FROM public.event_schedule_blocks
   WHERE block_id = p_block_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'block_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Ownership — host/couple (event membership) ∪ delegate coordinator with
  -- schedule:edit (event_moderators, widened 20270917100000) ∪ the booked
  -- COORDINATOR ∪ admin.
  --
  -- ⛔ THE THIRD ARM IS `my_coordinated_day_event_ids` (the booked coordinator's people who work this day), NOT
  -- `current_vendor_booked_event_ids`. Widening it back admits every supplier
  -- contracted on the wedding — caterer, florist, photographer — to the control
  -- that runs somebody's ceremony. That was the live authorisation gap this
  -- migration closes; see the header.
  IF v_event_id NOT IN (SELECT public.current_couple_event_ids())
     AND (COALESCE(public.moderator_area_level(v_event_id, 'schedule'), '') <> 'edit' OR public.is_helper_seat(v_event_id))
     AND v_event_id NOT IN (SELECT public.my_coordinated_day_event_ids())
     AND NOT public.is_admin() THEN
    -- EXPLICIT and thrown before any row is touched: a refusal must never be
    -- mistakable for the idempotent no-ops below.
    RAISE EXCEPTION 'not_on_this_event' USING ERRCODE = '42501';
  END IF;

  -- IDEMPOTENCY: an already-done block is a benign no-op (single-winner already
  -- won) — return gracefully so a retry/double-tap still shows "done".
  IF v_run_state = 'done' THEN
    RETURN jsonb_build_object('status', 'already', 'block_id', p_block_id);
  END IF;

  -- ── START branch ─────────────────────────────────────────────────────────
  -- Target is 'upcoming'. Only START it (don't mark done) when NOTHING on the
  -- event is currently live — otherwise an 'upcoming' target is a no-op (the
  -- caller should advance the live block first). run_state='upcoming' in the
  -- WHERE is the single-winner gate.
  IF v_run_state = 'upcoming' THEN
    SELECT count(*) INTO v_live_count
      FROM public.event_schedule_blocks
     WHERE event_id = v_event_id AND run_state = 'live';
    IF v_live_count > 0 THEN
      RETURN jsonb_build_object('status', 'noop_live_in_progress', 'block_id', p_block_id);
    END IF;
    UPDATE public.event_schedule_blocks
       SET run_state       = 'live',
           actual_start_at = COALESCE(actual_start_at, NOW()),
           updated_at      = NOW()
     WHERE block_id = p_block_id
       AND run_state = 'upcoming';
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      RETURN jsonb_build_object('status', 'already', 'block_id', p_block_id);
    END IF;
    RETURN jsonb_build_object('status', 'started', 'block_id', p_block_id);
  END IF;

  -- ── ADVANCE branch (target is 'live') ────────────────────────────────────
  -- Mark this block done. run_state='live' in the WHERE is the single-winner
  -- gate (defense in depth alongside FOR UPDATE) — atomic even if the lock is
  -- ever removed.
  UPDATE public.event_schedule_blocks
     SET run_state     = 'done',
         actual_end_at = NOW(),
         updated_at    = NOW()
   WHERE block_id = p_block_id
     AND run_state = 'live';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    -- Lost the race between the FOR UPDATE read and the UPDATE (only possible if
    -- the lock is removed) — report already-done.
    RETURN jsonb_build_object('status', 'already', 'block_id', p_block_id);
  END IF;

  -- Light the NEXT block live (by sort_order, then start_at). Only an
  -- 'upcoming' block strictly after this one is promoted, so re-advancing
  -- earlier in the list never resurrects a finished block.
  SELECT block_id
    INTO v_next_id
    FROM public.event_schedule_blocks
   WHERE event_id = v_event_id
     AND run_state = 'upcoming'
     -- A chapter with no time yet, and the moments in it, wait for a time: they are never lit by "next".
     AND time_tba IS NOT TRUE
     AND NOT EXISTS (SELECT 1 FROM public.event_schedule_blocks parent
                      WHERE parent.block_id = event_schedule_blocks.parent_block_id
                        AND parent.time_tba IS TRUE)
     AND (sort_order, start_at, block_id) > (v_sort_order, v_start_at, p_block_id)
   ORDER BY sort_order ASC, start_at ASC, block_id ASC
   LIMIT 1
   FOR UPDATE;

  IF v_next_id IS NOT NULL THEN
    UPDATE public.event_schedule_blocks
       SET run_state       = 'live',
           actual_start_at = COALESCE(actual_start_at, NOW()),
           updated_at      = NOW()
     WHERE block_id = v_next_id
       AND run_state = 'upcoming';
  END IF;

  RETURN jsonb_build_object(
    'status',   'ok',
    'block_id', p_block_id,
    'next_id',  v_next_id);
END;
$function$;
