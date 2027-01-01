-- THE PLACE IS ONE NAME.
--
-- An event keeps the name of its place in two columns:
--   venue_name           written once, when the event is made ("Where"). No screen can change it afterwards.
--   std_film_venue_name  "Name of the place" in Event settings, the Event Hub Maker and the Suppliers page.
-- The booked suppliers, the reply page, the seat page and the join page read venue_name; the intro reads the other one.
-- So a place typed later never reached them, and the first one never showed in the box where it can be changed.
--
-- The rule: they are the same name, whichever is written. A name taken out is taken out of both.
-- A booked venue is not in either column: it comes from the booking, as before.

CREATE OR REPLACE FUNCTION public.events_place_is_one_name()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.std_film_venue_name := COALESCE(NULLIF(btrim(NEW.std_film_venue_name), ''), NULLIF(btrim(NEW.venue_name), ''));
    NEW.venue_name := NEW.std_film_venue_name;
  ELSIF NEW.std_film_venue_name IS DISTINCT FROM OLD.std_film_venue_name THEN
    NEW.venue_name := NULLIF(btrim(NEW.std_film_venue_name), '');
  ELSIF NEW.venue_name IS DISTINCT FROM OLD.venue_name THEN
    NEW.std_film_venue_name := NULLIF(btrim(NEW.venue_name), '');
  END IF;
  RETURN NEW;
END;
$$;

-- Only the trigger calls it.
REVOKE ALL ON FUNCTION public.events_place_is_one_name() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS events_place_is_one_name ON public.events;
CREATE TRIGGER events_place_is_one_name
  BEFORE INSERT OR UPDATE OF venue_name, std_film_venue_name ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.events_place_is_one_name();

-- THE EVENTS OF BEFORE, ONCE. "Name of the place" was always typed after "Where", so it is the newer word and it wins;
-- where it is empty, the box now shows what "Where" said. Archived events are filled too: only the two names move.
-- No other trigger on `events` acts on these columns: the public page is drawn again (events_event_public_rev), the
-- guards look at other columns, and no history row, chat line or notice is written. A second run finds nothing to do.
UPDATE public.events
   SET venue_name = COALESCE(NULLIF(btrim(std_film_venue_name), ''), NULLIF(btrim(venue_name), '')),
       std_film_venue_name = COALESCE(NULLIF(btrim(std_film_venue_name), ''), NULLIF(btrim(venue_name), ''))
 WHERE venue_name IS DISTINCT FROM std_film_venue_name;
