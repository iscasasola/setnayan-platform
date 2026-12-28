-- After the two migrations before it: the one that makes public.known_event_day, and the one that frees the days blocked
-- for a month (until then an event in July would find its own block on July 1).
-- 📅 THE PICK ASKS WHAT THE SEAT WILL BE ASKED. Which of an event's booked lines could not take their seat on each of
-- these days: the refusals of acquire_schedule_pools, read only, nothing locked and nothing written. Asked by the
-- app's server before a picked day or month is saved, so a full or closed day is answered before anything changes.
--
--   · A seat this event already holds never counts against it: every line of one package is one booking, and two
--     bookings of this event on one schedule need two places.
--   · A line whose shop has no active schedule is asked what it is asked today: is the day blocked in the shop's
--     calendar at all. The block this event's own booking made is not a reason; another event's is.
--   · A schedule with ONE place is full as well when another event's booking blocks the day without holding a seat.
--     A schedule with several places goes by its number alone.
--   · p_lines names each line's schedules, resolved by the app's one resolver (poolIdsOfBooking): [{"line": id, "pools": [id, …]}].
CREATE OR REPLACE FUNCTION public.booked_lines_refused_on(p_event_id uuid, p_lines jsonb, p_days date[])
RETURNS TABLE(event_vendor_id uuid, refused_on date, why text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH day AS (
    SELECT DISTINCT d FROM unnest(p_days) AS x(d) WHERE d IS NOT NULL
  ),
  line AS (
    SELECT ev.vendor_id AS id, ev.marketplace_vendor_id AS shop, ev.service_id AS card,
           COALESCE(ev.event_vendor_package_id, ev.vendor_id) AS booking,
           COALESCE(ev.booked_quantity, 1) AS qty, vs.availability_style AS style, j.value -> 'pools' AS pools
      FROM jsonb_array_elements(p_lines) j
      JOIN public.event_vendors ev ON ev.vendor_id = (j.value ->> 'line')::uuid
      LEFT JOIN public.vendor_services vs ON vs.vendor_service_id = ev.service_id
     WHERE ev.event_id = p_event_id
       AND ev.archived_at IS NULL
       AND ev.marketplace_vendor_id IS NOT NULL
       AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
       -- An always available card takes no seat.
       AND vs.availability_style IS DISTINCT FROM 'none'
  ),
  seat AS (
    SELECT l.*, p.pool_id AS pool, p.daily_booking_capacity AS places,
           -- The how-manieth booking of this event on that schedule: the second one needs a second place. Pieces take none.
           DENSE_RANK() OVER (PARTITION BY p.pool_id, (l.style IS NOT DISTINCT FROM 'piece') ORDER BY l.booking) AS nth
      FROM line l
     CROSS JOIN LATERAL jsonb_array_elements_text(l.pools) q(pool_id)
      JOIN public.vendor_schedule_pools p ON p.pool_id = q.pool_id::uuid AND p.vendor_profile_id = l.shop AND p.is_active
  ),
  -- The days blocked in each shop's calendar. A booking's block is "only our own" on this event's own chosen day, when
  -- no other booked event of that shop has chosen it too.
  blocked AS (
    SELECT sh.shop, day.d, (b.block_source = 'setnayan_booking') AS by_a_booking,
           (b.block_source = 'setnayan_booking'
            AND EXISTS (
              SELECT 1 FROM public.events me
               WHERE me.event_id = p_event_id
                 AND public.known_event_day(me.event_date, me.event_date_precision) = day.d)
            AND NOT EXISTS (
              SELECT 1 FROM public.event_vendors oth
                JOIN public.events oe ON oe.event_id = oth.event_id
               WHERE oth.marketplace_vendor_id = sh.shop
                 AND oth.event_id <> p_event_id
                 AND oth.archived_at IS NULL
                 AND oth.status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
                 AND public.known_event_day(oe.event_date, oe.event_date_precision) = day.d)) AS only_our_own
      FROM (SELECT DISTINCT shop FROM line) sh
     CROSS JOIN day
      JOIN public.vendor_calendar_blocks b
        ON b.vendor_profile_id = sh.shop
       AND b.day_part = 'all_day'
       AND public.calendar_block_on_day(b.blocked_at, b.blocked_until, b.repeat_rule, b.repeat_until, day.d)
  ),
  refused AS (
    -- closed: a block the shop made, or one from its own calendar
    SELECT s.id, day.d, 'blocked' AS why FROM seat s CROSS JOIN day
     WHERE EXISTS (
       SELECT 1 FROM public.vendor_calendar_blocks b
        WHERE b.vendor_profile_id = s.shop
          AND b.block_source IN ('manual', 'synced_calendar')
          AND (b.pool_id = s.pool OR b.pool_id IS NULL)
          AND b.day_part = 'all_day'
          AND public.calendar_block_on_day(b.blocked_at, b.blocked_until, b.repeat_rule, b.repeat_until, day.d))
    UNION
    -- the shop's own hold, or a day it approves by itself
    SELECT s.id, day.d, ds.day_state FROM seat s CROSS JOIN day
      JOIN public.vendor_calendar_day_states ds
        ON ds.vendor_profile_id = s.shop AND ds.state_date = day.d AND (ds.pool_id = s.pool OR ds.pool_id IS NULL)
     WHERE ds.day_state IN ('locked', 'whitelist')
    UNION
    -- full: the seats of everybody else, and this event's bookings up to this one
    SELECT s.id, day.d, 'full' FROM seat s CROSS JOIN day
     WHERE s.style IS DISTINCT FROM 'piece'
       AND public.schedule_pool_taken_on(s.pool, day.d, NULL)
           - (SELECT count(*) FROM public.vendor_schedule_pool_bookings own
                JOIN public.event_vendors oev ON oev.vendor_id = own.event_vendor_id
                LEFT JOIN public.vendor_services ovs ON ovs.vendor_service_id = oev.service_id
               WHERE own.pool_id = s.pool AND own.booked_date = day.d AND own.released_at IS NULL
                 AND own.event_id = p_event_id
                 AND ovs.availability_style IS DISTINCT FROM 'piece')
           + s.nth > s.places
    UNION
    -- pieces: counted against their card's own number
    SELECT l.id, day.d, 'full' FROM line l CROSS JOIN day
     WHERE l.style = 'piece'
       AND EXISTS (SELECT 1 FROM seat s WHERE s.id = l.id)
       AND public.service_card_bookings_on(l.card, day.d, l.id) + l.qty > public.service_card_daily_limit(l.card)
    UNION
    -- one place a day: another event's booking blocks the day, with or without a seat
    SELECT s.id, day.d, 'full' FROM seat s CROSS JOIN day
     WHERE s.places = 1
       AND s.style IS DISTINCT FROM 'piece'
       AND EXISTS (SELECT 1 FROM blocked b WHERE b.shop = s.shop AND b.d = day.d AND b.by_a_booking AND NOT b.only_our_own)
    UNION
    -- no schedule: the shop's calendar, as the pick has always asked it
    SELECT l.id, day.d, 'blocked' FROM line l CROSS JOIN day
     WHERE NOT EXISTS (SELECT 1 FROM seat s WHERE s.id = l.id)
       AND EXISTS (SELECT 1 FROM blocked b WHERE b.shop = l.shop AND b.d = day.d AND NOT b.only_our_own)
  )
  SELECT r.id, r.d, min(r.why) FROM refused r GROUP BY r.id, r.d;
$function$;
COMMENT ON FUNCTION public.booked_lines_refused_on(uuid, jsonb, date[]) IS 'Read only: which booked lines of an event could not take their seat on each of these days (the refusals of acquire_schedule_pools).';
REVOKE ALL ON FUNCTION public.booked_lines_refused_on(uuid, jsonb, date[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.booked_lines_refused_on(uuid, jsonb, date[]) TO service_role;
