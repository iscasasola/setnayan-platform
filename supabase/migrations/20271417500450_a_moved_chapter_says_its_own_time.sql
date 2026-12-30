-- A chapter's time is the clock on the venue's wall, held in a UTC column (lib/schedule.ts): 6:30 PM is stored as 18:30+00.
-- The chat line about a moved chapter read it as an instant and turned it into Manila time once more. It reads the clock as
-- it stands now, in all seven places. Everything else in the function is as shipped by 20271329937802; the history rows were
-- always right, and lines already written stay as they are.
CREATE OR REPLACE FUNCTION public.tg_schedule_blocks_keep_booking_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid   UUID := auth.uid();
  v_from  TEXT;
  v_to    TEXT;
  v_shift INTERVAL;
  v_line  TEXT;
  v_label TEXT;
  r       RECORD;
BEGIN
  BEGIN
    IF COALESCE(cardinality(NEW.responsible_vendor_ids), 0) = 0 THEN
      RETURN NULL;
    END IF;
    v_from := CASE WHEN OLD.time_tba THEN NULL ELSE public.booking_change_ts_text(OLD.start_at) END;
    v_to   := CASE WHEN NEW.time_tba THEN NULL ELSE public.booking_change_ts_text(NEW.start_at) END;
    IF v_from IS NOT DISTINCT FROM v_to THEN
      RETURN NULL;
    END IF;

    -- The chat line. A WHOLE-DAY shift with the clock unchanged is the
    -- Schedule following the event's date (the default chapters' trigger and
    -- move_event_schedule_with_date) — the date line already says it. A
    -- change INTO "time TBA" is not a time.
    v_shift := NEW.start_at - OLD.start_at;
    v_label := left(btrim(NEW.label), 80);
    IF NEW.time_tba THEN
      v_line := NULL;
    ELSIF v_from IS NOT NULL
          AND extract(epoch FROM v_shift)::BIGINT % 86400 = 0 THEN
      v_line := NULL;
    ELSIF v_from IS NULL THEN
      v_line := 'Schedule change · ' || v_label || ' · now at '
             || to_char(NEW.start_at AT TIME ZONE 'UTC', 'FMMon FMDD, FMHH12:MI AM');
    ELSIF (OLD.start_at AT TIME ZONE 'UTC')::DATE = (NEW.start_at AT TIME ZONE 'UTC')::DATE THEN
      v_line := 'Schedule change · ' || v_label || ' · '
             || to_char(OLD.start_at AT TIME ZONE 'UTC', 'FMHH12:MI AM') || ' → '
             || to_char(NEW.start_at AT TIME ZONE 'UTC', 'FMHH12:MI AM');
    ELSE
      v_line := 'Schedule change · ' || v_label || ' · '
             || to_char(OLD.start_at AT TIME ZONE 'UTC', 'FMMon FMDD, FMHH12:MI AM') || ' → '
             || to_char(NEW.start_at AT TIME ZONE 'UTC', 'FMMon FMDD, FMHH12:MI AM');
    END IF;

    FOR r IN
      SELECT DISTINCT ev.marketplace_vendor_id AS shop
        FROM public.event_vendors ev
       WHERE ev.event_id = NEW.event_id
         AND ev.vendor_id = ANY (NEW.responsible_vendor_ids)
         AND ev.marketplace_vendor_id IS NOT NULL
    LOOP
      INSERT INTO public.booking_changes
        (event_id, vendor_profile_id, field, subject_id, from_value, to_value, changed_by)
      VALUES
        (NEW.event_id, r.shop, 'schedule_time', NEW.block_id, v_from, v_to, v_uid);
      IF v_line IS NOT NULL THEN
        PERFORM public.chat_record_post_line(NEW.event_id, r.shop, v_line);
      END IF;
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'tg_schedule_blocks_keep_booking_history block %: % %', NEW.block_id, SQLSTATE, SQLERRM;
  END;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_schedule_blocks_keep_booking_history() FROM PUBLIC, anon, authenticated;
