-- event rows stay with the team
--
-- An event row is read on a person's own session by the event's team: hosts, coordinators and every other seat that is not
-- an invited guest's (`current_event_team_ids()`, from 20271395699583), and accepted delegates (`events_moderator_read`, unchanged). What an
-- invited person or a samahan member sees of an event is read by the server, with the columns that screen draws, so this
-- goes live only after the app version that does so.
--
-- Nothing else changes: no column grant, no write rule, no other table. `service_role` is untouched. Idempotent.

ALTER POLICY event_member_can_read ON public.events
  USING (event_id IN (SELECT public.current_event_team_ids()));

DROP POLICY IF EXISTS community_member_can_read_events ON public.events;

DO $$
DECLARE
  q TEXT;
BEGIN
  SELECT qual INTO q FROM pg_catalog.pg_policies
   WHERE schemaname = 'public' AND tablename = 'events' AND policyname = 'event_member_can_read';
  IF q IS NULL OR q NOT LIKE '%current_event_team_ids%' THEN
    RAISE EXCEPTION 'event_member_can_read did not move to the team helper';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policies
                  WHERE schemaname = 'public' AND tablename = 'events' AND policyname = 'events_moderator_read') THEN
    RAISE EXCEPTION 'the delegates'' own read of events is missing';
  END IF;
END $$;
