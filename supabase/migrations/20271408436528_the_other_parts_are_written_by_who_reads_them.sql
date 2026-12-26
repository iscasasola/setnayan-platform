-- the_other_parts_are_written_by_who_reads_them
-- The rule of 20271408419736 for the Schedule, the Guest list, the Hub and Photos: a seat adds, changes and removes only
-- where it may read. Each writing rule asks the question of its table's own reading rule. What a guest or a phone sends
-- goes in through its own function or the server, which these rules do not reach.
DO $do$
DECLARE
  v_row record;
  v_ask text;
  v_cmd text;
BEGIN
  FOR v_row IN
    SELECT * FROM (VALUES
      ('guest_checkins',             'guest_list',  ''),
      ('guest_souvenir_claims',      'guest_list',  'vendor_profile_id IN (SELECT public.current_vendor_profile_ids()) OR vendor_profile_id IN (SELECT public.current_vendor_ids())'),
      ('guest_columns',              'guest_list',  ''),
      ('guest_message_blocks',       'guest_list',  ''),
      ('event_site_drafts',          'invitations', ''),
      ('invitation_widgets',         'invitations', ''),
      ('event_editorial',            'invitations', ''),
      ('photo_messages',             'photos',      ''),
      ('papic_missions',             'photos',      ''),
      ('papic_mission_completions',  'photos',      ''),
      ('kwento_assignments',         'photos',      ''),
      ('wall_display_sessions',      'photos',      '')
    ) AS x(tbl, area, theirs)
  LOOP
    v_ask := format('event_id NOT IN (SELECT public.seat_closed_event_ids(%L))', v_row.area)
      || CASE WHEN v_row.theirs = '' THEN '' ELSE ' OR ' || v_row.theirs END;
    FOREACH v_cmd IN ARRAY ARRAY['INSERT', 'UPDATE', 'DELETE'] LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'pt_' || lower(left(v_cmd, 3)) || '_' || v_row.tbl, v_row.tbl);
      EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR %s TO authenticated %s (%s)',
        'pt_' || lower(left(v_cmd, 3)) || '_' || v_row.tbl, v_row.tbl, v_cmd, CASE WHEN v_cmd = 'INSERT' THEN 'WITH CHECK' ELSE 'USING' END, v_ask);
    END LOOP;
  END LOOP;

  -- The live screens and clips ask twice when read, so twice when written. A person keeps the camera they claimed.
  FOR v_row IN
    SELECT * FROM (VALUES
      ('patiktok_source_clips'), ('live_studio_highlights'), ('live_studio_overlay_settings'), ('live_studio_roam_zones'),
      ('panood_camera_operators'), ('panood_control_state'), ('panood_moments'), ('panood_screens')
    ) AS x(tbl)
  LOOP
    v_ask := CASE WHEN v_row.tbl = 'panood_camera_operators'
      THEN '(event_id NOT IN (SELECT public.helper_off_event_ids(''photos'')) OR claimer_user_id = (SELECT auth.uid()))'
        || ' AND (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)) OR (claimer_user_id = (SELECT auth.uid()) AND event_id IN (SELECT public.helper_off_event_ids(NULL))))'
      ELSE 'event_id NOT IN (SELECT public.helper_off_event_ids(''photos'')) AND event_id NOT IN (SELECT public.seat_closed_event_ids(NULL))' END;
    FOREACH v_cmd IN ARRAY ARRAY['INSERT', 'UPDATE', 'DELETE'] LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'pt_' || lower(left(v_cmd, 3)) || '_' || v_row.tbl, v_row.tbl);
      EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR %s TO authenticated %s (%s)',
        'pt_' || lower(left(v_cmd, 3)) || '_' || v_row.tbl, v_row.tbl, v_cmd, CASE WHEN v_cmd = 'INSERT' THEN 'WITH CHECK' ELSE 'USING' END, v_ask);
    END LOOP;
  END LOOP;
END
$do$;

-- A request of the day: the Schedule, or the person's own request.
DROP POLICY IF EXISTS pt_upd_event_day_requests ON public.event_day_requests;
CREATE POLICY pt_upd_event_day_requests ON public.event_day_requests AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL))
         AND (event_id NOT IN (SELECT public.seat_closed_event_ids('schedule')) OR author_user_id = (SELECT auth.uid())));

-- A note to a supplier of the day.
DROP POLICY IF EXISTS pt_ins_event_stage_notes ON public.event_stage_notes;
CREATE POLICY pt_ins_event_stage_notes ON public.event_stage_notes AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (event_id NOT IN (SELECT public.seat_closed_event_ids(NULL))
              AND (event_id NOT IN (SELECT public.seat_closed_event_ids('schedule')) OR recipient_vendor_profile_id IN (SELECT public.current_vendor_profile_ids())));

-- A check of the venue's line. A signed-in person only adds one, so this table gets the add rule alone.
DROP POLICY IF EXISTS pt_ins_live_watch_venue_checks ON public.live_watch_venue_checks;
CREATE POLICY pt_ins_live_watch_venue_checks ON public.live_watch_venue_checks AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (event_id NOT IN (SELECT public.helper_off_event_ids('photos')) AND event_id NOT IN (SELECT public.seat_closed_event_ids(NULL)));
