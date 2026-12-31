-- ONE PICKED DAY IS THE DATE, FOR THE EVENTS MADE SINCE THE FIRST FILL.
--
-- The rule: an event made with exactly ONE picked day has that day as its date (owner, 14 Nov 2026, "Yes, save it").
-- 20271348421195 filled the events of before 14 Nov. Since then some event types (birthday, debut, christening,
-- anniversary, gender reveal, travel, tournament) still kept their one day as an option. The create doors store it now;
-- this fills the ones made in between, ONCE. Not a copy of the first fill: these events can have suppliers.
--
-- FILLED: no date, exactly one picked day, not a window, not months, not archived, and the day is today or later.
-- LEFT ALONE, on purpose:
--   · a day already gone by (Manila);
--   · an event where a supplier is booked or has agreed, or that carries a booking fee. A date landing there would hold
--     days, set payment dates and move fee dates at once. The hosts set that date on their own date step.
-- A shop that was only asked is told by the chat line below and gets the real check of that day when it answers.
--
-- WHAT EACH TRIGGER ON `events` DOES TO THIS UPDATE (read on 31 Dec 2026):
--   sync_event_date_status_trg             date_status 'undecided' becomes 'locked', as on a new event.
--   events_a_date_stays_out_of_the_past    asks only a signed-in person; a migration passes. No past day is written here.
--   events_booked_dates_follow_the_event   returns at once: there was no date before. No calendar day is held or freed.
--   booking_fee_top_up_follows_the_event   finds nothing: an event with a fee is left alone.
--   events_default_chapters_follow_date    the untouched default chapters move from the placeholder day to the real day.
--   events_schedule_anchor_follow_date     clears a day anchor; the next change measures from this day.
--   events_keep_booking_history            KEPT ON: one "Event date set" history row, one line in each open supplier chat.
--                                          Its payment dates find nothing: they belong to booked suppliers.
--   events_event_public_rev                the public page is drawn again.
--   the guards (AI, papic caps, final count, themes, media, for_whom) look at other columns.
--
-- One event that is refused is logged and left as it is; the others go on. A second run finds nothing to do.

DO $fill$
DECLARE
  v_today CONSTANT date := (now() AT TIME ZONE 'Asia/Manila')::date;
  r RECORD;
BEGIN
  FOR r IN
    SELECT e.event_id, e.date_candidates[1] AS day
      FROM public.events e
     WHERE e.event_date IS NULL
       AND cardinality(e.date_candidates) = 1
       AND e.date_candidates[1] >= v_today
       AND COALESCE(e.date_mode, 'specific') = 'specific'
       AND e.archived IS NOT TRUE
       AND NOT EXISTS (
         SELECT 1 FROM public.event_vendors ev
          WHERE ev.event_id = e.event_id
            AND (ev.status::text = ANY (public.booked_event_vendor_statuses()) OR ev.lock_agreed_at IS NOT NULL))
       AND NOT EXISTS (SELECT 1 FROM public.booking_fee_charges c WHERE c.event_id = e.event_id)
     ORDER BY e.event_id
  LOOP
    BEGIN
      UPDATE public.events
         SET event_date           = r.day,
             event_date_precision = 'day',
             date_candidates      = NULL,
             -- An event of several days ends as a new one does (lib/onboarding/event-insert.ts).
             event_end_date       = CASE WHEN event_end_date IS NULL AND event_days > 1 THEN r.day + (event_days - 1) ELSE event_end_date END
       WHERE event_id = r.event_id
         AND event_date IS NULL;

      -- A camera with no window at all gets the default one, exactly as the first fill gave it.
      UPDATE public.paparazzi_seats
         SET valid_from  = (r.day - INTERVAL '6 months')::date,
             valid_until = (((r.day + 1)::timestamp AT TIME ZONE 'Asia/Manila') - INTERVAL '1 second') + INTERVAL '12 hours'
       WHERE event_id = r.event_id
         AND revoked_at IS NULL
         AND valid_from IS NULL
         AND valid_until IS NULL;

      -- Checks that wait for the end of the transaction run here, so that a refusal is this event's own.
      SET CONSTRAINTS ALL IMMEDIATE;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'one picked day, event %: % %', r.event_id, SQLSTATE, SQLERRM;
    END;
  END LOOP;
END;
$fill$;
