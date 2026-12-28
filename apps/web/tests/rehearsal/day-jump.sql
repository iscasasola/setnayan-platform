-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- THE DAY JUMP — a test event stands on another day of its life. TEST COPIES ONLY.
--
-- Run by day-jump.mts (the release rehearsal) and scripts/staging/day-jump.ts (a staging copy); each refuses any
-- other database before it connects. It is NOT a migration and leaves no function behind: production has no way to
-- run it.
--
-- HOW. The app and the database both compare an event's dates with the real clock, in hundreds of places, so the
-- clock is not faked. Every date and time the event HOLDS moves by the same number of days instead: its own dates,
-- the Schedule, bookings, payment dates, chats, replies, and its history (created, sent, paid, answered). To every
-- reader that is the same as that many days going by, so "30 days after" and "3 days unanswered" stay true.
--
-- WHICH ROWS. The event's row; every row with its `event_id`; and whatever those rows OWN (a foreign key that deletes
-- with them). A row that only mentions the event is not owned, and people, shops and service cards never move.
--
-- NOT MOVED: a date kept as text or inside JSON (an unpublished Maker draft), and birthdays.
--
-- Reads two settings: day_jump.event_id, day_jump.stage. Writes day_jump.result (JSON). One transaction.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
DO $jump$
DECLARE
  v_event   uuid := current_setting('day_jump.event_id')::uuid;
  v_stage   text := current_setting('day_jump.stage');
  v_offset  int;
  v_from    date;
  v_today   date;
  v_days    int;
  v_shift   interval;
  v_added   int;
  v_n       int;
  v_rows    int := 0;
  v_tables  int := 0;
  v_set     text;
  v_far     text;
  r         record;
BEGIN
  -- The event day, counted from the event day that is open right now.
  v_offset := CASE v_stage
    WHEN 'planning'      THEN 120
    WHEN 'invitation'    THEN 45
    WHEN 'week_before'   THEN 7
    WHEN 'the_day'       THEN 0
    WHEN 'morning_after' THEN -1
    WHEN 'month_after'   THEN -31
  END;
  IF v_offset IS NULL THEN RAISE EXCEPTION 'day jump: no stage called "%"', v_stage; END IF;

  SELECT event_date INTO v_from FROM public.events WHERE event_id = v_event FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'day jump: no such event'; END IF;
  IF v_from IS NULL THEN RAISE EXCEPTION 'day jump: the event has no date, so there is nothing to move'; END IF;

  -- The Day runs 06:00 to 06:00 (lib/day-of-mode.ts), so before 06:00 the open day is still yesterday's.
  v_today := ((now() AT TIME ZONE 'Asia/Manila') - interval '6 hours')::date;
  v_days  := (v_today + v_offset) - v_from;
  v_shift := make_interval(hours => 24 * v_days);

  -- ── the rows ──────────────────────────────────────────────────────────────────────────────────────────────────
  CREATE TEMP TABLE _dj (rel oid NOT NULL, tid tid NOT NULL, PRIMARY KEY (rel, tid)) ON COMMIT DROP;
  FOR r IN
    SELECT c.oid AS rel
      FROM pg_class c
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'event_id' AND NOT a.attisdropped
                         AND a.atttypid = 'uuid'::regtype
     WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
       AND c.relname NOT IN ('users', 'vendor_profiles', 'vendor_services')
  LOOP
    EXECUTE format('INSERT INTO _dj SELECT %s, ctid FROM %s WHERE event_id = $1 ON CONFLICT DO NOTHING', r.rel, r.rel::regclass)
      USING v_event;
  END LOOP;

  LOOP
    v_added := 0;
    FOR r IN
      SELECT k.conrelid AS child, k.confrelid AS parent,
             (SELECT string_agg(format('ch.%I = pa.%I', ca.attname, pa.attname), ' AND ')
                FROM unnest(k.conkey, k.confkey) AS x(c, p)
                JOIN pg_attribute ca ON ca.attrelid = k.conrelid  AND ca.attnum = x.c
                JOIN pg_attribute pa ON pa.attrelid = k.confrelid AND pa.attnum = x.p) AS on_keys
        FROM pg_constraint k
        JOIN pg_class c ON c.oid = k.conrelid AND c.relkind = 'r'
       WHERE k.contype = 'f' AND k.confdeltype = 'c'
         AND c.relnamespace = 'public'::regnamespace
         AND c.relname NOT IN ('users', 'vendor_profiles', 'vendor_services')
         AND k.confrelid IN (SELECT DISTINCT rel FROM _dj)
    LOOP
      EXECUTE format(
        'INSERT INTO _dj SELECT %s, ch.ctid FROM %s ch JOIN %s pa ON %s JOIN _dj d ON d.rel = %s AND d.tid = pa.ctid ON CONFLICT DO NOTHING',
        r.child, r.child::regclass, r.parent::regclass, r.on_keys, r.parent);
      GET DIAGNOSTICS v_n = ROW_COUNT;
      v_added := v_added + v_n;
    END LOOP;
    EXIT WHEN v_added = 0;
  END LOOP;

  -- ── the move ──────────────────────────────────────────────────────────────────────────────────────────────────
  -- Time passing fires no trigger: nobody is told "the date changed", no booking is asked to move.
  SET LOCAL session_replication_role = replica;
  IF v_days <> 0 THEN
    FOR r IN SELECT rel, array_agg(tid) AS tids FROM _dj GROUP BY rel LOOP
      SELECT string_agg(format(
               CASE WHEN a.atttypid = 'date'::regtype     THEN '%1$I = %1$I + $1'
                    WHEN a.atttypid = 'date[]'::regtype   THEN '%1$I = (SELECT array_agg(d + $1 ORDER BY o) FROM unnest(%1$I) WITH ORDINALITY u(d, o))'
                    WHEN a.atttypid = 'daterange'::regtype THEN '%1$I = daterange(lower(%1$I) + $1, upper(%1$I) + $1)'
                    WHEN a.atttypid = 'tstzrange'::regtype THEN '%1$I = tstzrange(lower(%1$I) + make_interval(hours => 24 * $1), upper(%1$I) + make_interval(hours => 24 * $1), (CASE WHEN lower_inc(%1$I) THEN ''['' ELSE ''('' END) || (CASE WHEN upper_inc(%1$I) THEN '']'' ELSE '')'' END))'
                    ELSE '%1$I = %1$I + make_interval(hours => 24 * $1)' END, a.attname), ', ')
        INTO v_set
        FROM pg_attribute a
       WHERE a.attrelid = r.rel AND a.attnum > 0 AND NOT a.attisdropped AND a.attgenerated = ''
         AND a.atttypid IN ('date'::regtype, 'date[]'::regtype, 'timestamptz'::regtype, 'timestamp'::regtype,
                            'daterange'::regtype, 'tstzrange'::regtype)
         AND a.attname !~ '(birth|dob)';
      CONTINUE WHEN v_set IS NULL;
      BEGIN
        EXECUTE format('UPDATE %s SET %s WHERE ctid = ANY($2)', r.rel::regclass, v_set) USING v_days, r.tids;
        GET DIAGNOSTICS v_n = ROW_COUNT;
      EXCEPTION WHEN unique_violation THEN
        -- Two rows on neighbouring days, one row per day allowed: go far away first, then come back.
        EXECUTE format('WITH u AS (UPDATE %s SET %s WHERE ctid = ANY($2) RETURNING ctid) SELECT array_agg(ctid)::text FROM u',
                       r.rel::regclass, v_set) INTO v_far USING 100000, r.tids;
        EXECUTE format('UPDATE %s SET %s WHERE ctid = ANY($2)', r.rel::regclass, v_set) USING v_days - 100000, v_far::tid[];
        GET DIAGNOSTICS v_n = ROW_COUNT;
      END;
      v_rows := v_rows + v_n;
      v_tables := v_tables + 1;
    END LOOP;
    -- A booked plan keeps its due dates inside a list, not in a column.
    UPDATE public.event_vendor_payment_plan p
       SET instances_json = (
             SELECT jsonb_agg(CASE WHEN i ->> 'due_date' ~ '^\d{4}-\d{2}-\d{2}$'
                                   THEN jsonb_set(i, '{due_date}', to_jsonb(((i ->> 'due_date')::date + v_days)::text)) ELSE i END ORDER BY o)
               FROM jsonb_array_elements(p.instances_json) WITH ORDINALITY u(i, o))
     WHERE p.event_id = v_event AND jsonb_typeof(p.instances_json) = 'array' AND p.instances_json <> '[]'::jsonb;
  END IF;
  SET LOCAL session_replication_role = origin;
  -- The guest page keeps a copy until the event's stamp moves. Real time moves that copy by the clock itself; a date
  -- written past the triggers does not, so the stamp is moved here.
  PERFORM public.event_public_rev_bump(v_event);

  DROP TABLE _dj;
  PERFORM set_config('day_jump.result', jsonb_build_object(
    'stage', v_stage, 'from', v_from, 'to', v_from + v_days, 'days', v_days, 'rows', v_rows, 'tables', v_tables)::text, false);
END
$jump$;
