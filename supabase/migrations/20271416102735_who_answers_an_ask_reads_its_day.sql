-- WHO MAY SAY THE YES GETS THE SAME CHECK OF THE DAY. A team member a card is assigned to may answer its ask
-- (`vendor_agree_to_lock`), but the two checks before the yes, the card's halls and its team schedules, answered
-- `not_authorized` to them, and the yes went on unchecked. Both now ask the yes's own rule: the shop that was asked, or the
-- member assigned to the asked card, when that card is that shop's. The rest of both functions is unchanged, and what they
-- answer is only the asked card's day. Rebuilt on 20271269411264 (halls) and 20271359089802 (schedules).
-- Idempotent. No table, column, row or policy changes.

CREATE OR REPLACE FUNCTION public.vendor_card_halls_on(p_event_vendor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_service UUID;
  v_vpid    UUID;
  v_date    DATE;
  v_prec    TEXT;
  v_taken   JSONB;
  v_free    JSONB;
BEGIN
  SELECT ev.service_id, ev.marketplace_vendor_id, e.event_date, e.event_date_precision
    INTO v_service, v_vpid, v_date, v_prec
    FROM public.event_vendors ev
    JOIN public.events e ON e.event_id = ev.event_id
   WHERE ev.vendor_id = p_event_vendor_id;
  -- Only who may answer this ask (the rule of vendor_agree_to_lock) may read its own halls' day.
  IF v_vpid IS NULL OR NOT (
       v_vpid IN (SELECT public.current_vendor_profile_ids())
       OR EXISTS (
         SELECT 1 FROM public.vendor_services vs
          WHERE vs.vendor_service_id = v_service
            AND vs.vendor_profile_id = v_vpid
            AND vs.vendor_service_id IN (SELECT public.agent_assigned_service_ids())
       )
       OR public.is_admin()
     ) THEN
    RETURN jsonb_build_object('status', 'not_authorized');
  END IF;
  IF v_service IS NULL OR v_date IS NULL OR v_prec IS DISTINCT FROM 'day'
     OR NOT EXISTS (SELECT 1 FROM public.vendor_service_halls h WHERE h.vendor_service_id = v_service) THEN
    RETURN jsonb_build_object('status', 'no_halls');
  END IF;

  WITH hall AS (
    SELECT p.pool_id, COALESCE(NULLIF(trim(p.calendar_name), ''), p.pool_label) AS name, p.daily_booking_capacity AS cap,
           EXISTS (SELECT 1 FROM public.vendor_service_halls h WHERE h.vendor_service_id = v_service AND h.pool_id = p.pool_id) AS mine
      FROM public.vendor_schedule_pools p
     WHERE p.vendor_profile_id = v_vpid AND p.is_hall AND p.is_active
  ), state AS (
    SELECT hall.*,
           (EXISTS (
              SELECT 1 FROM public.vendor_calendar_blocks b
               WHERE b.vendor_profile_id = v_vpid
                 AND b.block_source IN ('manual', 'synced_calendar')
                 AND (b.pool_id = hall.pool_id OR b.pool_id IS NULL)
                 AND b.day_part = 'all_day'
                 AND public.calendar_block_on_day(b.blocked_at, b.blocked_until, b.repeat_rule, b.repeat_until, v_date))
            OR (
              (SELECT count(*) FROM public.vendor_schedule_pool_bookings pb
                WHERE pb.pool_id = hall.pool_id AND pb.booked_date = v_date
                  AND pb.released_at IS NULL AND pb.event_vendor_id <> p_event_vendor_id)
            + (SELECT count(*) FROM public.vendor_calendar_blocks b
                WHERE b.pool_id = hall.pool_id AND b.block_source = 'external_client'
                  AND public.calendar_block_on_day(b.blocked_at, b.blocked_until, b.repeat_rule, b.repeat_until, v_date))
              ) >= hall.cap) AS taken
      FROM hall
  )
  SELECT COALESCE(jsonb_agg(name ORDER BY name) FILTER (WHERE mine AND taken), '[]'::jsonb),
         COALESCE(jsonb_agg(name ORDER BY name) FILTER (WHERE NOT taken), '[]'::jsonb)
    INTO v_taken, v_free
    FROM state;

  RETURN jsonb_build_object('status', CASE WHEN jsonb_array_length(v_taken) > 0 THEN 'hall_taken' ELSE 'ok' END,
                            'taken', v_taken, 'free', v_free, 'date', v_date);
END;
$function$
;

CREATE OR REPLACE FUNCTION public.vendor_card_schedules_on(p_event_vendor_id uuid, p_pool_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_vpid    UUID;
  v_service UUID;
  v_status  TEXT;
  v_style   TEXT;
  v_date    DATE;
  v_prec    TEXT;
  v_full    JSONB;
BEGIN
  SELECT ev.marketplace_vendor_id, ev.service_id, ev.status, vs.availability_style, e.event_date, e.event_date_precision
    INTO v_vpid, v_service, v_status, v_style, v_date, v_prec
    FROM public.event_vendors ev
    JOIN public.events e ON e.event_id = ev.event_id
    LEFT JOIN public.vendor_services vs ON vs.vendor_service_id = ev.service_id
   WHERE ev.vendor_id = p_event_vendor_id;

  -- Only who may answer this ask (the rule of vendor_agree_to_lock) may read its own schedules' day.
  IF v_vpid IS NULL OR NOT (
       v_vpid IN (SELECT public.current_vendor_profile_ids())
       OR EXISTS (
         SELECT 1 FROM public.vendor_services vs
          WHERE vs.vendor_service_id = v_service
            AND vs.vendor_profile_id = v_vpid
            AND vs.vendor_service_id IN (SELECT public.agent_assigned_service_ids())
       )
       OR public.is_admin()
     ) THEN
    RETURN jsonb_build_object('status', 'not_authorized');
  END IF;

  -- Nothing to refuse:
  --   · no day-precise date: the deposit gate degrades open the same way (`no_date`);
  --   · already booked: a booked row is not a new booking (the same rule as the yes's own daily limit);
  --   · Always available ('none'): it takes no seat (owner ruling 4);
  --   · by the piece: judged by its card's own number at the yes, never by the schedule (header 3 of 20271352068061).
  IF v_date IS NULL OR v_prec IS DISTINCT FROM 'day'
     OR v_status IN ('contracted', 'deposit_paid', 'delivered', 'complete')
     OR v_style IN ('none', 'piece')
     OR p_pool_ids IS NULL OR cardinality(p_pool_ids) = 0 THEN
    RETURN jsonb_build_object('status', 'ok', 'full', '[]'::jsonb);
  END IF;
  IF cardinality(p_pool_ids) > 20 THEN
    RAISE EXCEPTION 'too_many_pools' USING ERRCODE = '22023', HINT = 'at most 20 schedules per booking';
  END IF;

  -- The asked shop's own active TEAM schedules among those passed. Halls are answered by vendor_card_halls_on (it
  -- names the free halls to offer), so they are left out here. A pool of another shop is never read.
  SELECT COALESCE(jsonb_agg(COALESCE(NULLIF(trim(p.calendar_name), ''), p.pool_label) ORDER BY p.pool_label), '[]'::jsonb)
    INTO v_full
    FROM public.vendor_schedule_pools p
   WHERE p.pool_id = ANY (p_pool_ids)
     AND p.vendor_profile_id = v_vpid
     AND p.is_active
     AND NOT COALESCE(p.is_hall, FALSE)
     AND public.schedule_pool_taken_on(p.pool_id, v_date, p_event_vendor_id) + 1 > p.daily_booking_capacity;

  RETURN jsonb_build_object(
    'status', CASE WHEN jsonb_array_length(v_full) > 0 THEN 'schedule_full' ELSE 'ok' END,
    'full', v_full,
    'date', v_date);
END;
$function$
;

