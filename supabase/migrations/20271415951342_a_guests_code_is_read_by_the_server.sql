-- a_guests_code_is_read_by_the_server
--
-- `guests.qr_token` is a guest's own code. The app reads it with the server's client, after it has checked who asks
-- (apps/web/lib/guest-codes.server.ts), and only `rotate_guest_qr_token` makes a new one. So a person's own session
-- needs no right to read, set or change this column. Every other column of `guests` stays as it was.
--
-- A column added to `guests` from now on needs its own line, or a session is refused the whole query that names it:
--   GRANT SELECT (new_column), INSERT (new_column), UPDATE (new_column) ON public.guests TO authenticated;
-- tests/db/a-guests-code-is-read-by-the-server.db.test.ts names any column that lacks it.
--
-- To undo it:
--   GRANT SELECT, INSERT, UPDATE ON public.guests TO authenticated, anon;
--   NOTIFY pgrst, 'reload schema';
-- An app version older than 6601399 reads the column as the person, so going back to one needs the undo first.
--
-- Idempotent: the lists are taken from the table as it is, and running it again gives the same rights.

DO $$
DECLARE
  who text;
  what text;
  others text;
BEGIN
  FOREACH who IN ARRAY ARRAY['authenticated', 'anon'] LOOP
    FOREACH what IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE'] LOOP
      -- Only the columns the role holds now are given back, so nothing is widened.
      SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO others
        FROM pg_attribute
       WHERE attrelid = 'public.guests'::regclass AND attnum > 0 AND NOT attisdropped AND attname <> 'qr_token'
         AND has_column_privilege(who, attrelid, attnum, what);
      EXECUTE format('REVOKE %s ON public.guests FROM %I', what, who);
      IF others IS NOT NULL THEN
        EXECUTE format('GRANT %s (%s) ON public.guests TO %I', what, others, who);
      END IF;
    END LOOP;
  END LOOP;

  FOREACH who IN ARRAY ARRAY['authenticated', 'anon'] LOOP
    FOREACH what IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE'] LOOP
      IF has_column_privilege(who, 'public.guests', 'qr_token', what) THEN
        RAISE EXCEPTION 'guests.qr_token: % still holds %', who, what;
      END IF;
    END LOOP;
  END LOOP;
  IF NOT has_column_privilege('service_role', 'public.guests', 'qr_token', 'SELECT') THEN
    RAISE EXCEPTION 'guests.qr_token: the server can no longer read it';
  END IF;
END $$;

COMMENT ON COLUMN public.guests.qr_token IS
  'A guest''s own code. Read and set by the server only: lib/guest-codes.server.ts reads it, rotate_guest_qr_token makes a new one. '
  'A new column of this table needs GRANT SELECT, INSERT, UPDATE (column) TO authenticated.';

NOTIFY pgrst, 'reload schema';
