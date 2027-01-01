-- who_changes_the_shops_songs_and_lists
-- A shop's songs, segments, questions, forms, lines and the originals of its photos are read by every teammate, and are
-- changed by the people whose role works on them: the same line its services and photos already have.

-- The shops where this person's seat reads only. Event Crew work the day, so a list the day writes to asks with
-- p_day_writes: then only a Helper and Marketing are named. The shop's owner is never named, and neither is an admin.
CREATE OR REPLACE FUNCTION public.shops_i_only_read(p_day_writes boolean DEFAULT FALSE)
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT m.vendor_profile_id
    FROM public.vendor_team_members m
   WHERE m.user_id = auth.uid()
     AND m.deactivated_at IS NULL
     AND m.role = 'viewer'
     AND m.duty <> ALL (CASE WHEN p_day_writes THEN ARRAY['event_crew'] ELSE ARRAY['marketing'] END)
     AND NOT EXISTS (SELECT 1 FROM public.vendor_profiles p WHERE p.vendor_profile_id = m.vendor_profile_id AND p.user_id = auth.uid())
     AND NOT COALESCE(public.is_admin(), FALSE);
$function$;
REVOKE ALL ON FUNCTION public.shops_i_only_read(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.shops_i_only_read(boolean) TO authenticated, service_role;

-- Restrictive, so each table's own rules stay as they are; reading is not touched. Questions and forms are put away, never
-- removed (nobody signed in has the right), so those two have no rule for it.
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT * FROM (VALUES
    ('vendor_songs', FALSE, TRUE), ('vendor_activities', FALSE, TRUE), ('vendor_questions', FALSE, FALSE),
    ('vendor_forms', FALSE, FALSE), ('supplier_photo_originals', FALSE, TRUE), ('vendor_lines', TRUE, TRUE)
  ) AS v(tab, day_writes, removes) LOOP
    EXECUTE format('DROP POLICY IF EXISTS shop_reader_insert ON public.%I', t.tab);
    EXECUTE format('CREATE POLICY shop_reader_insert ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (vendor_profile_id NOT IN (SELECT public.shops_i_only_read(%L)))', t.tab, t.day_writes);
    EXECUTE format('DROP POLICY IF EXISTS shop_reader_update ON public.%I', t.tab);
    EXECUTE format('CREATE POLICY shop_reader_update ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (vendor_profile_id NOT IN (SELECT public.shops_i_only_read(%L)))', t.tab, t.day_writes);
    EXECUTE format('DROP POLICY IF EXISTS shop_reader_delete ON public.%I', t.tab);
    IF t.removes THEN
      EXECUTE format('CREATE POLICY shop_reader_delete ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (vendor_profile_id NOT IN (SELECT public.shops_i_only_read(%L)))', t.tab, t.day_writes);
    END IF;
  END LOOP;
END $$;
