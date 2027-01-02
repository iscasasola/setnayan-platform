-- a_guests_note_is_read_by_the_server
--
-- `guests.notes` is the hosts' own note. The app reads and writes it with the server's client, after it has checked who
-- asks (apps/web/lib/guest-private-note.server.ts). So a person's own session needs no right to read, set or change this
-- column. Every other column of `guests` stays as it was, and so does every note.
--
-- A column added to `guests` from now on still needs its own line (see 20271415951342):
--   GRANT SELECT (new_column), INSERT (new_column), UPDATE (new_column) ON public.guests TO authenticated, anon;
--
-- To undo it:
--   GRANT SELECT (notes), INSERT (notes), UPDATE (notes) ON public.guests TO authenticated, anon;
--   NOTIFY pgrst, 'reload schema';
-- An app version from before that file existed reads the column as the person, so going back to one needs the undo first.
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
       WHERE attrelid = 'public.guests'::regclass AND attnum > 0 AND NOT attisdropped AND attname <> 'notes'
         AND has_column_privilege(who, attrelid, attnum, what);
      EXECUTE format('REVOKE %s ON public.guests FROM %I', what, who);
      IF others IS NOT NULL THEN
        EXECUTE format('GRANT %s (%s) ON public.guests TO %I', what, others, who);
      END IF;
    END LOOP;
  END LOOP;

  FOREACH who IN ARRAY ARRAY['authenticated', 'anon'] LOOP
    FOREACH what IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE'] LOOP
      IF has_column_privilege(who, 'public.guests', 'notes', what) THEN
        RAISE EXCEPTION 'guests.notes: % still holds %', who, what;
      END IF;
    END LOOP;
  END LOOP;
  IF NOT has_column_privilege('service_role', 'public.guests', 'notes', 'SELECT')
     OR NOT has_column_privilege('service_role', 'public.guests', 'notes', 'UPDATE') THEN
    RAISE EXCEPTION 'guests.notes: the server can no longer read or write it';
  END IF;
END $$;

COMMENT ON COLUMN public.guests.notes IS
  'The hosts'' private note about this guest. Read and written by the server only, for a host of the event: '
  'lib/guest-private-note.server.ts. A new column of this table needs GRANT SELECT, INSERT, UPDATE (column) TO authenticated, anon.';

NOTIFY pgrst, 'reload schema';
