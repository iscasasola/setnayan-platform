-- A STORY PHOTO GOES IN THROUGH THE PAGE.
--
-- `editorial_vendor_media` holds the photos and clips a booked supplier adds to an event's Story ("From your camera").
-- Its rules (the recommended pick, the 3 photos + 3 clips, the picture check that runs on what was added) live in
-- `clients/[eventId]/editorial-media/actions.ts`, which writes with the service role. A signed-in session needs only
-- two things here: a supplier reads and removes its own rows, and the hosts choose which ones enter the Story
-- (`status`, story/desk-actions.ts). 20271135058626 and 20271214724787 both named the wider column grants as work left
-- to do; this is that work.
--
--   · INSERT      closed for signed-in sessions. The page's own save is the one way in.
--   · UPDATE      `status` and `hidden_by_couple` only, and only by the hosts' two policies.
--   · SELECT and DELETE are as they were. The service role is as it was.
--
-- No row changes. Idempotent.

REVOKE INSERT, UPDATE ON TABLE public.editorial_vendor_media FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  cols text;
BEGIN
  -- Column grants survive a table-level revoke only when they were given to another grantee, but say it by name too.
  SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum) INTO cols
    FROM pg_attribute a
   WHERE a.attrelid = 'public.editorial_vendor_media'::regclass AND a.attnum > 0 AND NOT a.attisdropped;
  EXECUTE format('REVOKE INSERT (%s), UPDATE (%s) ON TABLE public.editorial_vendor_media FROM PUBLIC, anon, authenticated', cols, cols);
END $$;

GRANT UPDATE (status, hidden_by_couple) ON TABLE public.editorial_vendor_media TO authenticated;

DROP POLICY IF EXISTS editorial_vendor_media_vendor_insert ON public.editorial_vendor_media;
DROP POLICY IF EXISTS editorial_vendor_media_vendor_update ON public.editorial_vendor_media;
-- A helper's refusal to add (20271401975584) has nothing left to refuse: no signed-in session adds a row. Its UPDATE and
-- DELETE refusals stay.
DROP POLICY IF EXISTS lh_ro_ins_editorial_vendor_media ON public.editorial_vendor_media;

DO $$
DECLARE
  n int;
BEGIN
  SELECT count(*) INTO n FROM information_schema.column_privileges
   WHERE table_schema = 'public' AND table_name = 'editorial_vendor_media' AND grantee IN ('anon', 'authenticated')
     AND (privilege_type = 'INSERT' OR (privilege_type = 'UPDATE' AND column_name NOT IN ('status', 'hidden_by_couple')));
  IF n <> 0 THEN
    RAISE EXCEPTION 'editorial_vendor_media: % column grant(s) are still open to a signed-in session', n;
  END IF;
  SELECT count(*) INTO n FROM information_schema.column_privileges
   WHERE table_schema = 'public' AND table_name = 'editorial_vendor_media' AND grantee = 'authenticated'
     AND privilege_type = 'UPDATE';
  IF n <> 2 THEN
    RAISE EXCEPTION 'editorial_vendor_media: the hosts'' own choice (status, hidden_by_couple) is not writable';
  END IF;
  SELECT count(*) INTO n FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'editorial_vendor_media' AND cmd = 'INSERT';
  IF n <> 0 THEN
    RAISE EXCEPTION 'editorial_vendor_media: % policy(ies) still name INSERT, which nobody signed in holds', n;
  END IF;
END $$;
