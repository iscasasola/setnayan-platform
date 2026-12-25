-- event team reads stay with the team
--
-- The event team's working tables ask one question, "is this person on the event's team", through one helper:
-- `current_event_team_ids()` — every membership except an invited guest's. This moves those tables onto it. Nothing else in each policy changes: a booked supplier's, a delegate's
-- and an admin's own arms stay exactly as they are, and `service_role` is untouched. No page changes.
--
-- Left as they are on purpose: `events` (its own change), `coordinator_broadcasts` (announcements are for everyone on the
-- event), and `event_today_put_offs` / `first_run_steps` (a person's own rows).
--
-- Idempotent: a second run finds nothing to move.

CREATE OR REPLACE FUNCTION public.current_event_team_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  SELECT event_id FROM public.event_members
  WHERE user_id = auth.uid()
    AND member_type <> 'guest';
$fn$;

COMMENT ON FUNCTION public.current_event_team_ids() IS
  'Events the signed-in person is on the team of: every membership except an invited guest''s.';

REVOKE ALL ON FUNCTION public.current_event_team_ids() FROM PUBLIC;
-- Some of these policies are written for every role, so a signed-out read must stay an empty answer, not an error.
GRANT EXECUTE ON FUNCTION public.current_event_team_ids() TO anon, authenticated, service_role;

DO $$
DECLARE
  p RECORD;
  n INTEGER;
  path CONSTANT TEXT := current_setting('search_path');
  team_tables CONSTANT TEXT[] := ARRAY[
    'proposal_amendments', 'proposal_amendment_items', 'event_category_decisions', 'event_checklist_items',
    'event_colour_changes', 'event_colour_grants', 'event_colour_grants_coordinator', 'event_day_requests',
    'event_stage_notes', 'event_feature_policy_override', 'event_shot_list_items', 'event_std_views',
    'event_supplier_story_shares', 'guest_groups', 'guest_group_memberships', 'kwento_assignments',
    'moodboard_part_finalizations', 'patiktok_render_jobs', 'patiktok_render_job_clips', 'patiktok_source_clips',
    'registered_crew_devices', 'render_jobs', 'supplier_own_times'];
BEGIN
  -- Every name comes back schema-qualified, so the text put back means exactly what was read.
  PERFORM set_config('search_path', '', true);
  FOR p IN
    SELECT tablename, policyname, qual, with_check
      FROM pg_catalog.pg_policies
     WHERE schemaname = 'public' AND tablename::text = ANY (team_tables)
       AND coalesce(qual, '') || coalesce(with_check, '') LIKE '%current_event_ids%'
  LOOP
    EXECUTE format('ALTER POLICY %I ON public.%I', p.policyname, p.tablename)
      || coalesce(' USING (' || replace(p.qual, 'current_event_ids', 'current_event_team_ids') || ')', '')
      || coalesce(' WITH CHECK (' || replace(p.with_check, 'current_event_ids', 'current_event_team_ids') || ')', '');
  END LOOP;

  PERFORM set_config('search_path', path, true);

  -- Two policies that asked `event_members` directly.
  ALTER POLICY event_action_log_event_members_read ON public.event_action_log
    USING (event_id IN (SELECT public.current_event_team_ids()));
  ALTER POLICY event_inspiration_assets_host_select ON public.event_inspiration_assets
    USING (event_id IN (SELECT public.current_event_team_ids()));

  SELECT count(*) INTO n FROM pg_catalog.pg_policies
   WHERE schemaname = 'public' AND tablename::text = ANY (team_tables)
     AND coalesce(qual, '') || coalesce(with_check, '') LIKE '%current_event_ids%';
  IF n > 0 THEN
    RAISE EXCEPTION '% team policies were not moved', n;
  END IF;
  SELECT count(DISTINCT tablename) INTO n FROM pg_catalog.pg_policies
   WHERE schemaname = 'public' AND tablename::text = ANY (team_tables)
     AND coalesce(qual, '') || coalesce(with_check, '') LIKE '%current_event_team_ids%';
  IF n <> array_length(team_tables, 1) THEN
    RAISE EXCEPTION 'expected % team tables on the helper, found %', array_length(team_tables, 1), n;
  END IF;
END $$;
