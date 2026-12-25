-- the guest camera's calls go through the server
--
-- A guest camera takes a photo, answers a challenge, chooses whether to share the answer and tags a table-mate through our
-- own routes (/api/papic/guest-capture · guest-missions · guest-complete-mission · guest-mission-consent · guest-tag).
-- Each route reads the guest's signed pass, checks it is still current and calls as the server for that guest only; the
-- host's camera page reads its board the same way. Nothing else calls these five, so they are the server's alone.
--
-- Idempotent. No page changes.

DO $$
DECLARE
  sig TEXT;
BEGIN
  FOREACH sig IN ARRAY ARRAY[
    'public.papic_record_guest_capture(uuid,text,boolean,text,integer,text,integer,timestamp with time zone,uuid)',
    'public.papic_complete_mission(uuid,uuid,uuid,boolean)',
    'public.papic_guest_missions(uuid)',
    'public.papic_set_completion_consent(uuid,uuid,boolean)',
    'public.papic_tag_guest_capture(uuid,uuid,text,text)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', sig::regprocedure);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', sig::regprocedure);
  END LOOP;
END $$;
