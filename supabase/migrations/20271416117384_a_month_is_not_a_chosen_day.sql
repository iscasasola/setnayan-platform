-- 📅 A month is stored as its first day (events.event_date_precision). That stand-in is not a day anybody
-- chose. Two kinds of things hang on the date, and each asks its own question:
--   · what STARTS or is SAID waits for a chosen day          → known_event_day (NULL until then)
--   · what ENDS or is DELETED counts from the last day it can still be → last_possible_event_day (never early, never endless)
-- The app's own rules, word for word: lib/event-date-words.ts, knownEventDay and lastPossibleEventDay. One test holds
-- both pairs equal over the same rows.
CREATE OR REPLACE FUNCTION public.known_event_day(p_date date, p_precision text)
 RETURNS date
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $$
  -- Until the older rows are marked, a 'year' row is its day: no screen writes 'year', it is only the column's default on a
  -- day somebody picked. The app's knownEventDay says the same. A true year waits for the marking migration.
  SELECT CASE WHEN p_precision = 'month' THEN NULL ELSE p_date END;
$$;
COMMENT ON FUNCTION public.known_event_day(date, text) IS 'The day the hosts chose, or NULL while only a month or a year is chosen.';
REVOKE ALL ON FUNCTION public.known_event_day(date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.known_event_day(date, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.last_possible_event_day(p_date date, p_precision text)
 RETURNS date
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $$
  SELECT COALESCE(
           public.known_event_day(p_date, p_precision),
           CASE p_precision
             WHEN 'month' THEN (date_trunc('month', p_date::timestamp) + INTERVAL '1 month - 1 day')::date
             WHEN 'year'  THEN (date_trunc('year',  p_date::timestamp) + INTERVAL '1 year - 1 day')::date
           END
         );
$$;
COMMENT ON FUNCTION public.last_possible_event_day(date, text) IS 'The chosen day, else the last day of the month or year chosen; NULL with no date.';
REVOKE ALL ON FUNCTION public.last_possible_event_day(date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.last_possible_event_day(date, text) TO authenticated, service_role;

-- 19 · full-size photos: counted from the last day it can be. No date at all: from the first photo, as it was.
CREATE OR REPLACE FUNCTION public.papic_events_past_fullres_clock(p_retention_days integer, p_post_event_days integer)
 RETURNS TABLE(event_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH first_use AS (
    SELECT e.event_id,
           LEAST(
             COALESCE((SELECT MIN(p.captured_at) FROM public.papic_photos p
                        WHERE p.event_id = e.event_id), 'infinity'::timestamptz),
             COALESCE((SELECT MIN(g.captured_at) FROM public.papic_guest_captures g
                        WHERE g.event_id = e.event_id), 'infinity'::timestamptz)
           ) AS started_at,
           GREATEST(e.event_end_date, public.last_possible_event_day(e.event_date, e.event_date_precision)) AS event_last_day, -- ⟵ CHANGED
           public.papic_event_fullres_extra_keep_days(e.event_id) AS extra_keep_days
      FROM public.events e
  )
  SELECT f.event_id
    FROM first_use f
   WHERE f.started_at <> 'infinity'::timestamptz
     AND NOW() >= f.started_at + make_interval(days => GREATEST(p_retention_days, 0))
     AND (
       f.event_last_day IS NULL
       OR NOW() >= (f.event_last_day::timestamptz
                    + make_interval(days => GREATEST(p_post_event_days, 0) + f.extra_keep_days))
     );
$function$;
-- Who may run it is unchanged, said again beside its newest body.
REVOKE ALL ON FUNCTION public.papic_events_past_fullres_clock(INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.papic_events_past_fullres_clock(INTEGER, INTEGER) TO service_role;

-- 22 · the anniversary letter: only from a chosen day
CREATE OR REPLACE FUNCTION public.couples_with_anniversary_today(p_today date)
 RETURNS TABLE(event_id uuid, display_name text, slug text, event_date date, years_ago integer, couple_user_id uuid, couple_email text, couple_name text, event_type text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH ev AS (
    SELECT
      e.*,
      -- Effective anniversary date: a recurring anniversary celebrates its
      -- anchor_date; every other event (incl. weddings) uses event_date.
      CASE
        WHEN e.event_type = 'anniversary' AND e.recurs = TRUE AND e.anchor_date IS NOT NULL
          THEN e.anchor_date
        ELSE public.known_event_day(e.event_date, e.event_date_precision) -- ⟵ CHANGED
      END AS anniv_date
    FROM public.events e
  )
  SELECT
    e.event_id,
    e.display_name,
    e.slug,
    e.anniv_date AS event_date,
    (EXTRACT(YEAR FROM p_today)::INT - EXTRACT(YEAR FROM e.anniv_date)::INT) AS years_ago,
    u.user_id        AS couple_user_id,
    u.email          AS couple_email,
    COALESCE(NULLIF(TRIM(u.display_name), ''), e.display_name) AS couple_name,
    e.event_type     AS event_type
  FROM ev e
  -- The couple member is the recipient. The lateral pick collapses the rare
  -- two-couple-member event to a single email (oldest membership wins).
  --
  -- ⚠ `member_type = 'couple'` IS LEGACY NAMING AND NOT A WEDDING TEST. Every
  -- event type mints one; production's non-wedding events both carry one. It
  -- picks the RECIPIENT, never the tone — the tone is the predicate below.
  JOIN LATERAL (
    SELECT em.user_id
    FROM public.event_members em
    WHERE em.event_id = e.event_id
      AND em.member_type = 'couple'
    ORDER BY em.joined_at ASC, em.id ASC
    LIMIT 1
  ) cm ON TRUE
  JOIN public.users u ON u.user_id = cm.user_id
  WHERE e.anniv_date IS NOT NULL
    AND e.archived = FALSE
    -- Same calendar month/day as today …
    AND EXTRACT(MONTH FROM e.anniv_date) = EXTRACT(MONTH FROM p_today)
    AND EXTRACT(DAY   FROM e.anniv_date) = EXTRACT(DAY   FROM p_today)
    -- … and strictly in the past, so years_ago >= 1 (no same-year / future).
    AND e.anniv_date < p_today
    -- Reachable + not soft-deleted.
    AND u.email IS NOT NULL
    AND u.deleted_at IS NULL
    -- 🔒 THE OCCASION MUST BE ONE AN ANNIVERSARY EMAIL BELONGS ON.
    -- Allow-list, not deny-list — see the header. The type must have a profile
    -- row (so its tone is a thing somebody has decided) and that row must not
    -- say 'solemn'. NULL register = the 16 celebratory types, which is exactly
    -- what lib/event-type-profile.ts resolves a NULL register to.
    AND e.event_type IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.event_type_profiles p
      WHERE p.event_type = e.event_type
        AND COALESCE(p.terminology->>'register', 'celebratory') <> 'solemn'
    )
    -- Idempotency / consent gate: not already sent for THIS anniversary year.
    AND NOT EXISTS (
      SELECT 1
      FROM public.anniversary_email_log l
      WHERE l.event_id = e.event_id
        AND l.anniversary_year = EXTRACT(YEAR FROM p_today)::INT
    );
$function$;

-- 20 · is the event done: after the last day it can be. Put away (cleared_at) still ends it at once.
CREATE OR REPLACE FUNCTION public.papic_event_is_done(p_event_id uuid, p_at timestamp with time zone DEFAULT now())
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_date    DATE;
  v_end     DATE;
  v_cleared TIMESTAMPTZ;
  v_tz      TEXT;
BEGIN
  SELECT public.last_possible_event_day(e.event_date, e.event_date_precision),
         GREATEST(e.event_end_date, public.last_possible_event_day(e.event_date, e.event_date_precision)), -- ⟵ CHANGED
         e.cleared_at INTO v_date, v_end, v_cleared
    FROM public.events e WHERE e.event_id = p_event_id;
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;
  IF v_cleared IS NOT NULL THEN
    RETURN TRUE;
  END IF;
  IF v_date IS NULL THEN
    RETURN FALSE;
  END IF;
  v_tz := public.papic_chapter_tz(p_event_id);
  -- 06:00 on the morning after the last day, on the venue's clock.
  RETURN p_at >= ((COALESCE(v_end, v_date) + 1)::timestamp + TIME '06:00') AT TIME ZONE v_tz;
END;
$function$;

-- 20 · guest columns close after the last day it can be
CREATE OR REPLACE FUNCTION public.guest_submit_column(p_guest_id uuid, p_title text, p_body text, p_moderation_state text, p_moderation_labels jsonb DEFAULT NULL::jsonb, p_name_me boolean DEFAULT false)
 RETURNS SETOF guest_columns
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event UUID;
  v_event_date DATE;
  v_existing public.guest_columns%ROWTYPE;
BEGIN
  IF p_moderation_state NOT IN ('clean','flagged') THEN
    RAISE EXCEPTION 'gcol:invalid_state';
  END IF;
  IF p_title IS NULL OR char_length(trim(p_title)) < 1 OR char_length(trim(p_title)) > 60 THEN
    RAISE EXCEPTION 'gcol:invalid_title';
  END IF;
  IF p_body IS NULL OR char_length(trim(p_body)) < 1 OR char_length(trim(p_body)) > 280 THEN
    RAISE EXCEPTION 'gcol:invalid_body';
  END IF;

  SELECT g.event_id INTO v_event FROM public.guests g
    WHERE g.guest_id = p_guest_id AND g.deleted_at IS NULL;
  IF v_event IS NULL THEN RAISE EXCEPTION 'gcol:unknown_guest'; END IF;

  -- Block lever (shared with Kwento — one lever silences a hostile guest's
  -- words everywhere).
  IF EXISTS (
    SELECT 1 FROM public.guest_message_blocks b
    WHERE b.event_id = v_event AND b.guest_id = p_guest_id AND b.revoked_at IS NULL
  ) THEN RAISE EXCEPTION 'gcol:blocked'; END IF;

  -- Editorial-phase cutoff (see header comment). Gates NEW submissions AND
  -- edits — "submissions close" closes the whole authoring path; withdraw
  -- (RA 10173 takedown) and couple moderation stay open.
  SELECT public.last_possible_event_day(e.event_date, e.event_date_precision) INTO v_event_date -- ⟵ CHANGED
    FROM public.events e WHERE e.event_id = v_event;
  IF v_event_date IS NOT NULL
     AND NOW() > (v_event_date::timestamp AT TIME ZONE 'Asia/Manila') + INTERVAL '8 hours' THEN
    RAISE EXCEPTION 'gcol:submissions_closed';
  END IF;

  -- Serialize this guest's submissions (upsert + burst are race-safe).
  PERFORM pg_advisory_xact_lock(hashtextextended('gcol:' || p_guest_id::text, 0));

  SELECT * INTO v_existing FROM public.guest_columns c
    WHERE c.event_id = v_event AND c.guest_id = p_guest_id;

  IF v_existing.id IS NULL THEN
    RETURN QUERY
      INSERT INTO public.guest_columns
        (event_id, guest_id, title, body_text,
         status, moderation_state, moderation_labels, consent_captured_at,
         author_named_publicly)
      VALUES
        (v_event, p_guest_id, trim(p_title), trim(p_body),
         'pending', p_moderation_state, p_moderation_labels, NOW(),
         COALESCE(p_name_me, FALSE))
      RETURNING *;
  ELSE
    -- Edit path — EDIT-UNTIL-APPROVED: an approved column is out of the
    -- guest's hands (withdraw first, then this path revives it). Rejected
    -- ("declined — returned to the guest") and user_deleted rows revive
    -- through this same UPDATE — that IS the decline-returns-it loop.
    -- (Deviation from kwento:deleted-is-terminal: a column is the guest's
    -- single slot, so a withdrawn/declined slot must be reusable.)
    IF v_existing.status = 'approved' THEN RAISE EXCEPTION 'gcol:already_published'; END IF;
    IF v_existing.edit_count >= 5 THEN RAISE EXCEPTION 'gcol:edit_limit'; END IF;
    -- Burst guard: one row per guest, so the kwento 3-per-60s row count can't
    -- work here — throttle rapid successive edits on the same row instead.
    IF v_existing.updated_at > NOW() - INTERVAL '20 seconds' THEN
      RAISE EXCEPTION 'gcol:burst';
    END IF;
    RETURN QUERY
      UPDATE public.guest_columns c SET
        title = trim(p_title),
        body_text = trim(p_body),
        status = 'pending',
        moderation_state = p_moderation_state,
        moderation_labels = p_moderation_labels,
        author_named_publicly = COALESCE(p_name_me, FALSE),
        decline_note = NULL,
        edited_at = NOW(),
        edit_count = c.edit_count + 1,
        reviewed_at = NULL,
        reviewed_by_user_id = NULL,
        user_deleted_at = NULL,
        updated_at = NOW()
      WHERE c.id = v_existing.id
      RETURNING *;
  END IF;
END;
$function$;

-- 20 · the late release of the share
CREATE OR REPLACE FUNCTION public.papic_guest_spend_ceiling(p_guest_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event_id   UUID;
  v_on         BOOLEAN;
  v_everyone   INTEGER;
  v_floor      INTEGER;
  v_released   TIMESTAMPTZ;
  v_window_end TIMESTAMPTZ;
  v_event_date DATE;
  v_tz         TEXT;
  v_named      INTEGER;
  v_auto_at    TIMESTAMPTZ;
  v_applies    BOOLEAN;
  v_total      INTEGER;
  v_named_sum  INTEGER;
  v_named_cnt  INTEGER;
  v_heads      INTEGER;
  v_weight     INTEGER;
  v_extra      INTEGER;
  v_share      INTEGER;
BEGIN
  IF p_guest_id IS NULL THEN RETURN NULL; END IF;

  SELECT g.event_id, public.papic_share_weight(g.role, g.extra_roles)
    INTO v_event_id, v_weight
    FROM public.guests g
   WHERE g.guest_id = p_guest_id
     AND g.deleted_at IS NULL;
  IF v_event_id IS NULL THEN RETURN NULL; END IF;

  SELECT e.papic_guest_spend_ceiling_on,
         e.papic_guest_spend_ceiling_points,
         e.papic_guest_spend_floor_points,
         e.papic_guest_spend_ceiling_released_at,
         -- ⟵ CHANGED: a stored end is the event's day as it was when it was saved. The day may have been chosen, or have
         -- moved, since: the later of the two (the app's resolveStoredWindow). No stored end: NULL, decided below.
         CASE WHEN e.papic_window_end IS NULL THEN NULL
              ELSE GREATEST(e.papic_window_end, ((GREATEST(e.event_end_date, public.last_possible_event_day(e.event_date, e.event_date_precision)) + 1)::timestamp AT TIME ZONE COALESCE(e.timezone, 'Asia/Manila')) + INTERVAL '12 hours - 1 second')
         END,
         GREATEST(e.event_end_date, public.last_possible_event_day(e.event_date, e.event_date_precision)), -- ⟵ CHANGED
         e.timezone
    INTO v_on, v_everyone, v_floor, v_released, v_window_end, v_event_date, v_tz
    FROM public.events e
   WHERE e.event_id = v_event_id;

  -- 🔑 THE SWITCH IS THE FIRST WORD. Off — the default — returns before a
  -- single further read, so the capture path is what it was.
  IF NOT COALESCE(v_on, FALSE) THEN
    RETURN NULL;
  END IF;

  -- ── TIER 1 · a guest the couple named ────────────────────────────────────
  -- ⚖ THE MINIMUM RAISES HER NUMBER IF IT SITS BELOW IT. A minimum is said to
  -- EVERY guest; naming somebody cannot be the thing that takes it away from
  -- her. Ruling 7c protects a named allotment from the RELEASE, which is a
  -- different question and is still honoured below.
  SELECT c.ceiling_points INTO v_named
    FROM public.papic_guest_spend_ceilings c
   WHERE c.guest_id = p_guest_id;
  IF v_named IS NOT NULL THEN
    RETURN GREATEST(v_named, COALESCE(v_floor, 0));
  END IF;

  -- ── THE RELEASE (owner 7a) · the couple's button ─────────────────────────
  IF v_released IS NOT NULL THEN
    RETURN NULL;
  END IF;

  -- ── THE RELEASE · and it also happens by itself, late ─────────────────────
  v_auto_at := COALESCE(
    v_window_end,
    CASE WHEN v_event_date IS NOT NULL
      THEN ((v_event_date + 1)::timestamp AT TIME ZONE COALESCE(v_tz, 'Asia/Manila'))
    END
  ) - INTERVAL '2 hours';
  IF v_auto_at IS NOT NULL AND NOW() >= v_auto_at THEN
    RETURN NULL;
  END IF;

  -- ── TIER 2 · the equal share of what the named guests left ───────────────
  SELECT applies, total_points
    INTO v_applies, v_total
    FROM public.papic_event_pool_status(v_event_id);

  IF COALESCE(v_applies, FALSE) THEN
    SELECT COALESCE(SUM(c.ceiling_points), 0)::INTEGER, COUNT(*)::INTEGER
      INTO v_named_sum, v_named_cnt
      FROM public.papic_guest_spend_ceilings c
      JOIN public.guests g ON g.guest_id = c.guest_id
     WHERE c.event_id = v_event_id
       AND g.deleted_at IS NULL
       AND g.rsvp_status::text <> 'declined';

    v_heads := COALESCE(public.papic_event_guest_headcount(v_event_id), 0) - v_named_cnt;

    IF v_heads > 0 THEN
      SELECT COALESCE(SUM(public.papic_share_weight(g.role, g.extra_roles) - 1), 0)::INTEGER
        INTO v_extra
        FROM public.guests g
       WHERE g.event_id = v_event_id
         AND g.deleted_at IS NULL
         AND g.rsvp_status::text <> 'declined'
         AND NOT EXISTS (
           SELECT 1 FROM public.papic_guest_spend_ceilings c WHERE c.guest_id = g.guest_id
         );

      v_share := GREATEST(
                   1,
                   FLOOR(GREATEST(v_total - v_named_sum, 0)::NUMERIC / (v_heads + v_extra))::INTEGER
                 );
    END IF;
  END IF;

  -- ── TIER 2 · the number the couple typed is AT MOST the share ────────────
  IF v_everyone IS NOT NULL THEN
    v_share := LEAST(v_everyone, COALESCE(v_share, v_everyone));
  END IF;

  -- ⚖ AND THE MINIMUM IS APPLIED LAST, so it survives the LEAST above. The
  -- CHECK on the table already refuses a minimum above the couple's typed
  -- ceiling, so this can never contradict a number they chose; what it DOES
  -- override is a thin share, which is the entire purpose.
  IF v_floor IS NOT NULL THEN
    v_share := GREATEST(COALESCE(v_share, v_floor), v_floor);
  END IF;

  IF v_share IS NULL THEN
    RETURN NULL;
  END IF;

  -- ➕ SPONSOR · the floor applies to ONE share; a sponsor takes her weight in them.
  RETURN LEAST(v_share::BIGINT * GREATEST(COALESCE(v_weight, 1), 1), 2147483647)::INTEGER;
END;
$function$;

-- new · a photo challenge ends with the capture window
CREATE OR REPLACE FUNCTION public.papic_challenge_ends_at(p_mission_id uuid)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  v_armed      TIMESTAMPTZ;
  v_closed     TIMESTAMPTZ;
  v_minutes    SMALLINT;
  v_window_end TIMESTAMPTZ;
  v_event_date DATE;
  v_tz         TEXT;
  v_ends       TIMESTAMPTZ;
BEGIN
  IF p_mission_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT m.armed_at, m.closed_at, m.armed_duration_minutes,
         -- ⟵ CHANGED: as above — the later of the stored end and the event's own.
         CASE WHEN e.papic_window_end IS NULL THEN NULL
              ELSE GREATEST(e.papic_window_end,
                            ((x.last_day + 1)::timestamp AT TIME ZONE COALESCE(e.timezone, 'Asia/Manila')) + INTERVAL '12 hours - 1 second')
         END,
         x.last_day, e.timezone
    INTO v_armed, v_closed, v_minutes,
         v_window_end, v_event_date, v_tz
    FROM public.papic_missions m
    JOIN public.events e ON e.event_id = m.event_id
   CROSS JOIN LATERAL (SELECT GREATEST(e.event_end_date, public.last_possible_event_day(e.event_date, e.event_date_precision)) AS last_day) x
   WHERE m.mission_id = p_mission_id;

  -- Never armed: no beginning, so no end. NULL is "this has no clock", which is
  -- a different fact from "its clock has run out" and callers must not confuse
  -- them — `papic_challenge_is_open` refuses an un-armed challenge on the
  -- armed_at test, before it ever asks this.
  IF NOT FOUND OR v_armed IS NULL THEN
    RETURN NULL;
  END IF;

  -- 1 · its own timer.
  v_ends := v_armed + make_interval(mins => COALESCE(v_minutes, 30)::int);

  -- 2 · superseded by the next arming.
  IF v_closed IS NOT NULL THEN
    v_ends := LEAST(v_ends, v_closed);
  END IF;

  -- 3 · the celebration's capture window — and its twelve-hour tail.
  DECLARE
    v_window TIMESTAMPTZ := COALESCE(
      v_window_end,
      CASE WHEN v_event_date IS NOT NULL
        -- ⚠ THE `- 1 second` IS NOT DECORATION. `(event_date + 1)` is MIDNIGHT
        -- on the morning after, not the last instant of the event day — so
        -- adding twelve hours to it lands on 12:00:00, one second past where
        -- manilaCaptureCloseIso() and the column rewrite above both put the
        -- close. A one-second disagreement between two fallbacks for one fact
        -- is still a disagreement, and it is the shape that grows. Caught by
        -- tests/db/capture-runs-past-lunch.db.test.ts, which compares the two.
        THEN (((v_event_date + 1)::timestamp AT TIME ZONE COALESCE(v_tz, 'Asia/Manila'))
               - INTERVAL '1 second')
               + INTERVAL '12 hours'
      END
    );
  BEGIN
    IF v_window IS NOT NULL THEN
      v_ends := LEAST(v_ends, v_window);
    END IF;
  END;

  RETURN v_ends;
END;
$function$;

-- new · the thirty days a shop may add its work
CREATE OR REPLACE FUNCTION public.work_credit_last_day(p_event_id uuid)
 RETURNS date
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT GREATEST(e.event_end_date, public.last_possible_event_day(e.event_date, e.event_date_precision)) -- ⟵ CHANGED
    FROM public.events e WHERE e.event_id = p_event_id;
$function$;

-- new · the same thirty days, asked as a word
CREATE OR REPLACE FUNCTION public.work_credit_window(p_event_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
           WHEN x.last_day IS NULL THEN 'no_date'
           WHEN t.today <= x.last_day THEN 'not_yet'
           WHEN e.archived IS TRUE THEN 'over'
           WHEN t.today > x.last_day + 30 THEN 'over'
           ELSE 'open'
         END
    FROM public.events e, (SELECT (NOW() AT TIME ZONE 'Asia/Manila')::date AS today) t,
         LATERAL (SELECT GREATEST(e.event_end_date, public.last_possible_event_day(e.event_date, e.event_date_precision)) AS last_day) x -- ⟵ CHANGED
   WHERE e.event_id = p_event_id;
$function$;

-- new · old conversations
CREATE OR REPLACE FUNCTION public.purge_expired_chat(p_years integer DEFAULT 5)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_deleted INT;
BEGIN
  IF p_years IS NULL OR p_years < 1 THEN
    RAISE EXCEPTION 'purge_expired_chat: p_years must be >= 1 (got %)', p_years;
  END IF;

  WITH del AS (
    DELETE FROM public.chat_threads t
    WHERE COALESCE(
            (SELECT public.last_possible_event_day(e.event_date, e.event_date_precision)::timestamptz -- ⟵ CHANGED
               FROM public.events e
              WHERE e.event_id = t.event_id),
            t.created_at
          ) < (NOW() - make_interval(years => p_years))
      AND NOT EXISTS (
        SELECT 1 FROM public.orders o WHERE o.event_id = t.event_id
      )
    RETURNING t.thread_id
  )
  SELECT COUNT(*)::int INTO v_deleted FROM del;

  RETURN v_deleted;
END;
$function$;
