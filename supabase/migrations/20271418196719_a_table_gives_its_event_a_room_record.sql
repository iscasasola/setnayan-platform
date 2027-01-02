-- A table gives its event a room record.
--
-- A couple who added tables but never saved the room itself had no `event_floor_plan` row. The couple's own screen draws the
-- default room for them, so nothing looked wrong there; but every other reader starts from that row, so on the event day the
-- booked suppliers (`get_vendor_seat_plan`, `get_vendor_event_brief`) and the guests (`public_venue_scene`) were told the seat
-- plan was not published, although `guests_may_see_seats` said it was.
--
-- The first table now makes the row, with the same default room the couple's screen draws (`DEFAULT_FLOOR_PLAN`,
-- apps/web/lib/seating.ts). `cocktail_y` is spelled because its column default (50) is not the screen's (40).
-- It publishes nothing: `published_at` stays NULL, so before the day a plan is shown only when the couple turns it on.

CREATE OR REPLACE FUNCTION public.a_table_gives_its_event_a_room_record()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.event_floor_plan (event_id, cocktail_y)
  SELECT DISTINCT n.event_id, 40 FROM new_tables n
  ON CONFLICT (event_id) DO NOTHING;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.a_table_gives_its_event_a_room_record() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_table_gives_its_event_a_room_record ON public.event_tables;
CREATE TRIGGER a_table_gives_its_event_a_room_record
  AFTER INSERT ON public.event_tables
  REFERENCING NEW TABLE AS new_tables
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.a_table_gives_its_event_a_room_record();

-- The events that already have tables and no row.
INSERT INTO public.event_floor_plan (event_id, cocktail_y)
SELECT DISTINCT t.event_id, 40 FROM public.event_tables t
ON CONFLICT (event_id) DO NOTHING;
