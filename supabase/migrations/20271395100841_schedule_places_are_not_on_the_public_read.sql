-- schedule places are not on the public read
--
-- Owner, 25 Dec 2026: the place typed on a schedule part is hidden until a guest replies. The pages already do this
-- (`placesForViewer`, lib/venue-disclosure.ts, on the server). This makes the public read of the table agree: a signed-out
-- session reads the parts it always could, without the four columns that say where: location, spot, travel_from, travel_to.
--
-- Row rules are unchanged. `authenticated` and `service_role` are unchanged, so hosts, coordinators and booked suppliers
-- read places as before, and the event page reads them on the server for a guest who replied.
--
-- ORDER: the live site must already read the place on the server in app/api/live/run-of-show/[eventId]/route.ts
-- (changelog.d/live-schedule-reads-on-the-server.md). Before that, its signed-out read names `location` and would be refused.
--
-- A column added later is NOT on the public read until it is granted here by name. Idempotent.

REVOKE SELECT ON public.event_schedule_blocks FROM anon;
-- A table-level REVOKE also clears column grants, so a re-run starts from nothing.
GRANT SELECT (
  block_id, public_id, event_id, parent_block_id, follows_block_id,
  label, block_type, notes, sort_order, guest_part, march_key,
  start_at, end_at, time_tba, time_shape, time_or_minutes,
  actual_start_at, actual_end_at, run_state,
  is_public, visibility, audience, released_at, on_invitation, is_optional, required,
  responsible_party, responsible_vendor_ids, hours_vendor_id,
  ingress_minutes_before, egress_minutes_after, call_lead_minutes,
  photo_who, photo_when, created_at, updated_at
) ON public.event_schedule_blocks TO anon;

DO $$
DECLARE c text;
BEGIN
  FOREACH c IN ARRAY ARRAY['location', 'spot', 'travel_from', 'travel_to'] LOOP
    IF has_column_privilege('anon', 'public.event_schedule_blocks', c, 'SELECT') THEN
      RAISE EXCEPTION 'event_schedule_blocks.% is still on the public read', c;
    END IF;
    IF NOT has_column_privilege('authenticated', 'public.event_schedule_blocks', c, 'SELECT')
       OR NOT has_column_privilege('service_role', 'public.event_schedule_blocks', c, 'SELECT') THEN
      RAISE EXCEPTION 'event_schedule_blocks.% was closed to a session that needs it', c;
    END IF;
  END LOOP;
  IF NOT has_column_privilege('anon', 'public.event_schedule_blocks', 'label', 'SELECT') THEN
    RAISE EXCEPTION 'the public read of event_schedule_blocks was closed entirely';
  END IF;
END $$;
