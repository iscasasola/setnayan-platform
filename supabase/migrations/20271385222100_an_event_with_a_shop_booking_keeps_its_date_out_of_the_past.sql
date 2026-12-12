-- an_event_with_a_shop_booking_keeps_its_date_out_of_the_past
-- Created via `pnpm migration:new`. KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied).
--
-- What it holds. `events.event_date` is the couple's own column, and the review rule
-- (`host_review_booking_is_complete`, 20271384371144) reads it: 30 days after the event, a booking the supplier took
-- part in counts as complete. The app's date door (`eventDateRefusal`, lib/events.ts) already refuses a day that has
-- gone by; this holds the same rule in SQL for an event that has a booking with a shop.
--
--   · Only a move INTO the past is refused. An earlier date that is still ahead passes.
--   · "Past" follows the date's precision, as `isEventDateInPast` does: a month is past after its last day, a year after
--     31 December (a month or a year is stored as its first day).
--   · With a BOOKED shop, an exact date is also not widened to a year already under way: the stored day of "2026" is
--     1 January. (The app refuses any widening there: 'widens'.)
--   · Today is the latest place on Earth still on that day (UTC-12), so nobody's today is ever called past.
--   · Admins, the service role and definer functions pass. Rows whose date does not change pass, past or not.
--
-- ⚠ DO NOT APPLY THIS DIRECTLY TO PRODUCTION. `deploy-prod.yml` runs `supabase db push --include-all --yes` on merge.

BEGIN;

CREATE OR REPLACE FUNCTION public.events_with_a_shop_keep_their_date_out_of_the_past()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_today    CONSTANT DATE := (now() AT TIME ZONE 'Etc/GMT+12')::date;
  v_last_day DATE;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF NEW.event_date IS NULL
     OR NEW.event_date >= v_today
     OR (NEW.event_date IS NOT DISTINCT FROM OLD.event_date
         AND NEW.event_date_precision IS NOT DISTINCT FROM OLD.event_date_precision) THEN
    RETURN NEW;
  END IF;
  IF public.is_admin() THEN
    RETURN NEW;
  END IF;

  v_last_day := CASE NEW.event_date_precision
    WHEN 'year'  THEN (date_trunc('year',  NEW.event_date) + interval '1 year'  - interval '1 day')::date
    WHEN 'month' THEN (date_trunc('month', NEW.event_date) + interval '1 month' - interval '1 day')::date
    ELSE NEW.event_date
  END;

  IF v_last_day < v_today AND EXISTS (
    SELECT 1 FROM public.event_vendors ev
     WHERE ev.event_id = NEW.event_id
       AND (ev.marketplace_vendor_id IS NOT NULL OR ev.linked_vendor_profile_id IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'Your event date can''t move to a day that has already gone by, because a supplier is on this event. Pick today or a later date.'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.event_date_precision = 'year' AND EXISTS (
    SELECT 1 FROM public.event_vendors ev
     WHERE ev.event_id = NEW.event_id
       AND (ev.marketplace_vendor_id IS NOT NULL OR ev.linked_vendor_profile_id IS NOT NULL)
       AND (ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete') OR ev.lock_agreed_at IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'Your event date can''t change to only a year, because a supplier is booked on this event. Pick a month or a day.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.events_with_a_shop_keep_their_date_out_of_the_past() IS
  'BEFORE UPDATE OF event_date, event_date_precision on events. For a browser role that is not an admin: an event with a '
  'booking with a shop does not move to a date already gone by (at its precision), and with a booked shop not to a bare '
  'year already under way. Earlier dates still ahead pass. Mirrors eventDateRefusal (lib/events.ts). Non-DEFINER on '
  'purpose: inside a DEFINER function current_user is the owner.';

REVOKE ALL ON FUNCTION public.events_with_a_shop_keep_their_date_out_of_the_past() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS events_a_date_stays_out_of_the_past ON public.events;
CREATE TRIGGER events_a_date_stays_out_of_the_past
  BEFORE UPDATE OF event_date, event_date_precision ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.events_with_a_shop_keep_their_date_out_of_the_past();

COMMIT;
