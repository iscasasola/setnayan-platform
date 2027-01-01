-- THE SCHEDULE KEEPS ITS DAY WHILE THE DATE IS OPEN
--
-- A host who goes from an exact day to a few dates or a month, and later to another exact day, moves every line of the
-- Schedule together, as from one exact day to another. The day the Schedule stands on (`event_schedule_day_anchor`) was
-- forgotten when the exact day was let go; now it is kept.
--
--   1. `event_schedule_anchor_follow_date`: letting go of an exact day records it (an earlier record is the truth and stays).
--      The same for an older row whose day was never marked as one, when a line of the Schedule stands on it.
--   2. `event_schedule_anchor_forget_on_hand_edit`: while no exact day is set, a changed time, a new line or a removed one
--      keeps the record (no later date change could write it again). It goes when a line is moved off those days by hand
--      (the host arranges the day themselves) or when no line stands on that day any more. With an exact day set, as before.
--   3. `move_event_schedule_with_date`: the answer "no-anchor" also says on which one day the lines stand, when that is one
--      day and not the new one, and whether no line at all stands on the new day. Everything else is unchanged.
--
-- Functions only: the triggers, the table and every grant stay as they are. The app works before and after it.

BEGIN;

CREATE OR REPLACE FUNCTION public.event_schedule_anchor_follow_date()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.event_date IS NOT DISTINCT FROM OLD.event_date
     AND NEW.event_date_precision IS NOT DISTINCT FROM OLD.event_date_precision THEN
    RETURN NEW;
  END IF;
  -- From a month or no date: the Schedule stands where it stood. A record already there is kept. An older row whose day
  -- was never marked as one ('year', the column's default; `known_event_day`) counts when a line stands on that day.
  IF OLD.event_date IS NULL
     OR NOT (OLD.event_date_precision IS NOT DISTINCT FROM 'day'
             OR (OLD.event_date_precision = 'year'
                 AND EXISTS (SELECT 1 FROM public.event_schedule_blocks b
                              WHERE b.event_id = OLD.event_id AND (b.start_at AT TIME ZONE 'UTC')::date = OLD.event_date))) THEN
    RETURN NEW;
  END IF;
  -- An exact day changes, or is let go: the Schedule stood on it. An anchor already there is the truth — kept.
  INSERT INTO public.event_schedule_day_anchor (event_id, anchor_day)
  VALUES (NEW.event_id, OLD.event_date)
  ON CONFLICT (event_id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.event_schedule_anchor_follow_date() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.event_schedule_anchor_forget_on_hand_edit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.start_at IS NOT DISTINCT FROM OLD.start_at
     AND NEW.end_at   IS NOT DISTINCT FROM OLD.end_at
     AND NEW.event_id IS NOT DISTINCT FROM OLD.event_id THEN
    RETURN NULL;
  END IF;
  -- With an exact day set the next date change records it again, so the record goes. With none, it is the only one there
  -- is. It goes when a line leaves the recorded days (the evening before to the night after the last one) for another
  -- day: then the host is arranging the days by hand, and moving everything again would undo it. And it goes when no line
  -- stands on the recorded day any more.
  DELETE FROM public.event_schedule_day_anchor a
   USING public.events e
   WHERE e.event_id = a.event_id
     AND a.event_id IN (CASE WHEN TG_OP <> 'INSERT' THEN OLD.event_id END, CASE WHEN TG_OP <> 'DELETE' THEN NEW.event_id END)
     AND ((e.event_date IS NOT NULL AND e.event_date_precision = 'day')
          OR (TG_OP = 'UPDATE'
              AND (OLD.start_at AT TIME ZONE 'UTC')::date BETWEEN a.anchor_day - 1 AND a.anchor_day + greatest(e.event_days, 1)
              AND (NEW.start_at AT TIME ZONE 'UTC')::date NOT BETWEEN a.anchor_day - 1 AND a.anchor_day + greatest(e.event_days, 1))
          OR NOT EXISTS (SELECT 1 FROM public.event_schedule_blocks b
                          WHERE b.event_id = a.event_id AND (b.start_at AT TIME ZONE 'UTC')::date = a.anchor_day));
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.event_schedule_anchor_forget_on_hand_edit() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.move_event_schedule_with_date(
  p_event_id  UUID,
  p_to_day    DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid        UUID := auth.uid();
  v_date       DATE;
  v_precision  TEXT;
  v_anchor     DATE;
  v_days       INTEGER;
  v_moved      INTEGER := 0;
  v_first      DATE;
  v_one_day    BOOLEAN;
  v_none_there BOOLEAN;
BEGIN
  IF p_event_id IS NULL OR p_to_day IS NULL THEN
    RAISE EXCEPTION 'schedulemove:bad_input' USING ERRCODE = '22023';
  END IF;
  -- Fail closed: no session, or a session that may not write this Schedule
  -- (the couple, or a delegate with EDIT on the Schedule — the table's own
  -- write policies).
  IF v_uid IS NULL OR NOT coalesce(
       p_event_id IN (SELECT public.current_couple_event_ids())
       OR public.moderator_area_level(p_event_id, 'schedule') = 'edit',
       false) THEN
    RAISE EXCEPTION 'schedulemove:not_allowed' USING ERRCODE = '42501';
  END IF;

  -- One Apply at a time per event (FOR NO KEY UPDATE: a guest or any child
  -- row inserted meanwhile is not blocked).
  SELECT e.event_date, e.event_date_precision
    INTO v_date, v_precision
    FROM public.events e
   WHERE e.event_id = p_event_id
   FOR NO KEY UPDATE;  -- serialises Applies; does not block rows that reference the event
  IF NOT FOUND THEN
    RAISE EXCEPTION 'schedulemove:no_event' USING ERRCODE = 'P0002';
  END IF;

  -- Only once the new day is LIVE, as one exact day.
  IF v_date IS DISTINCT FROM p_to_day OR v_precision IS DISTINCT FROM 'day' THEN
    RETURN jsonb_build_object('status', 'stale', 'moved', 0, 'days', 0);
  END IF;

  SELECT a.anchor_day INTO v_anchor
    FROM public.event_schedule_day_anchor a
   WHERE a.event_id = p_event_id
   FOR UPDATE;
  IF NOT FOUND THEN
    -- Nothing says which day the lines were made for, so nothing is moved. When they all stand on ONE other day (lines
    -- before 6 AM of the next morning are that night's), the caller may say that they stayed there; when none of them
    -- stands on the new day or its night, that the Schedule is still on its old days.
    SELECT min((b.start_at AT TIME ZONE 'UTC')::date) INTO v_first
      FROM public.event_schedule_blocks b
     WHERE b.event_id = p_event_id;
    SELECT bool_and((b.start_at AT TIME ZONE 'UTC') < v_first + 1 + time '06:00'),
           NOT bool_or((b.start_at AT TIME ZONE 'UTC') >= p_to_day AND (b.start_at AT TIME ZONE 'UTC') < p_to_day + 1 + time '06:00')
      INTO v_one_day, v_none_there
      FROM public.event_schedule_blocks b
     WHERE b.event_id = p_event_id AND b.start_at IS NOT NULL;
    RETURN jsonb_build_object('status', 'no-anchor', 'moved', 0, 'days', 0,
      'stands_on', CASE WHEN v_one_day AND v_first <> p_to_day THEN v_first END,
      'none_on_the_day', coalesce(v_none_there, false));
  END IF;

  v_days := p_to_day - v_anchor;
  IF v_days = 0 THEN
    -- The Schedule already stands on this day (the second of two Applies).
    RETURN jsonb_build_object('status', 'aligned', 'moved', 0, 'days', 0);
  END IF;

  -- Every block, every visibility, parents and parts alike — ONE statement.
  UPDATE public.event_schedule_blocks b
     SET start_at   = b.start_at + make_interval(hours => 24 * v_days),
         end_at     = b.end_at   + make_interval(hours => 24 * v_days),
         updated_at = now()
   WHERE b.event_id = p_event_id
     AND (b.start_at IS NOT NULL OR b.end_at IS NOT NULL);
  GET DIAGNOSTICS v_moved = ROW_COUNT;

  -- AFTER the shift: the shift's own rows fired the hand-edit trigger below,
  -- which forgot the anchor — so it is written again, here, in the same
  -- transaction, as the day the Schedule now stands on.
  INSERT INTO public.event_schedule_day_anchor (event_id, anchor_day, moved_blocks, moved_at, moved_by)
  VALUES (p_event_id, p_to_day, v_moved, now(), v_uid)
  ON CONFLICT (event_id) DO UPDATE
     SET anchor_day   = EXCLUDED.anchor_day,
         moved_blocks = EXCLUDED.moved_blocks,
         moved_at     = EXCLUDED.moved_at,
         moved_by     = EXCLUDED.moved_by;

  RETURN jsonb_build_object('status', 'moved', 'moved', v_moved, 'days', v_days);
END;
$$;

REVOKE ALL ON FUNCTION public.move_event_schedule_with_date(UUID, DATE) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.move_event_schedule_with_date(UUID, DATE) TO authenticated;

COMMENT ON TABLE public.event_schedule_day_anchor IS
  'The event day each Schedule''s blocks stand on (anchor_day). Recorded by event_schedule_anchor_follow_date when an '
  'exact day changes or is let go; moved and re-set only by move_event_schedule_with_date, which shifts every block by '
  '(new day - anchor_day). Service-only.';

COMMIT;
