-- Running the day, announcing and releasing the schedule are the hosts' and the coordinator's. A helper the hosts gave Edit
-- on the Schedule changes the schedule itself, as before. The app already says so; this is the same rule in the database.
-- Idempotent. The two functions are as they were but for one line each. No table, column or row changes.

-- A seat on the event that is not a host's and not the coordinator's. The roles that may are the app's own list
-- (`PRIMARY_HOST_ROLE_SUBTYPES`, `userHostsEvent`): a role added later is a helper's until it is named here. A person who
-- is also a host, or the booked coordinator, or an admin is never a helper, whatever older seat they hold.
-- `access_level = 'limited'` is not asked: no code writes it and 20271357113669 took it off every seat.
CREATE OR REPLACE FUNCTION public.is_helper_seat(p_event_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.event_moderators m
     WHERE m.event_id = p_event_id
       AND m.user_id = auth.uid()
       AND m.accepted_at IS NOT NULL
       AND m.removed_at IS NULL
       AND NOT (
         m.role_subtype IN ('bride', 'groom', 'partner1', 'partner2', 'parent_of_bride', 'parent_of_groom')
         OR (m.role_subtype = 'wedding_planner_external'
             AND NOT public.seat_is_a_suppliers(m.event_id, m.user_id)
             AND NOT public.seat_is_switched_off(m.event_id, m.user_id))
       )
  )
  AND p_event_id NOT IN (SELECT public.current_couple_event_ids())
  AND p_event_id NOT IN (SELECT public.current_coordinator_booked_event_ids())
  AND NOT public.is_admin();
$function$;
REVOKE ALL ON FUNCTION public.is_helper_seat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_helper_seat(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS coordinator_broadcasts_moderator_insert ON public.coordinator_broadcasts;
CREATE POLICY coordinator_broadcasts_moderator_insert ON public.coordinator_broadcasts
  FOR INSERT TO authenticated
  WITH CHECK (
    event_id IN (SELECT l.event_id FROM public.current_moderator_area_levels('schedule'::text) l(event_id, level) WHERE l.level = 'edit'::text)
    AND NOT public.is_helper_seat(event_id)
    AND sender_user_id = (SELECT auth.uid())
  );

CREATE OR REPLACE FUNCTION public.release_full_schedule(p_event_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid   UUID := auth.uid();
  v_at    TIMESTAMPTZ;
  v_was   TIMESTAMPTZ;
  v_name  TEXT;
  v_slug  TEXT;
  v_told  INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'release_full_schedule: sign in first' USING ERRCODE = '42501';
  END IF;
  -- ⚠ NULL-SAFE ON PURPOSE: `moderator_area_level` is NULL for anyone who is not a helper, and `NOT (false OR NULL)`
  -- is NULL — which an IF reads as "do not raise". Caught by the db test on its first run (a stranger released).
  IF NOT (
    p_event_id IN (SELECT public.current_couple_event_ids())
    OR (COALESCE(public.moderator_area_level(p_event_id, 'schedule') = 'edit', false) AND NOT public.is_helper_seat(p_event_id))
  ) THEN
    RAISE EXCEPTION 'release_full_schedule: only a host or a coordinator with Edit on the Schedule may release'
      USING ERRCODE = '42501';
  END IF;

  SELECT e.schedule_released_at, e.display_name, e.slug
    INTO v_was, v_name, v_slug
    FROM public.events e
   WHERE e.event_id = p_event_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'release_full_schedule: no such event' USING ERRCODE = 'P0002';
  END IF;

  -- Already released: say when, notify nobody again.
  IF v_was IS NOT NULL THEN
    RETURN jsonb_build_object('released_at', v_was, 'told', 0, 'already', true);
  END IF;

  UPDATE public.events SET schedule_released_at = now() WHERE event_id = p_event_id
  RETURNING schedule_released_at INTO v_at;

  -- 🔔 One notice per account holding a guest seat — in-app only (owner: "Just notifications please").
  WITH seats AS (
    SELECT DISTINCT m.user_id
      FROM public.event_members m
      JOIN public.guests g ON g.guest_id = m.guest_id AND g.event_id = p_event_id AND g.deleted_at IS NULL
     WHERE m.event_id = p_event_id
       AND m.guest_id IS NOT NULL
       AND m.user_id IS NOT NULL
       AND m.user_id <> v_uid
  ), ins AS (
    INSERT INTO public.notifications (user_id, type, title, body, related_url, event_id)
    SELECT s.user_id,
           'schedule_released'::public.notification_type,
           'Your full schedule is ready',
           left(format('%s: open Me on the Event Hub for your own schedule and call time.', COALESCE(NULLIF(btrim(v_name), ''), 'Your event')), 280),
           CASE WHEN v_slug IS NULL THEN NULL ELSE '/' || v_slug || '?tab=me' END,
           p_event_id
      FROM seats s
    RETURNING 1
  )
  SELECT count(*) INTO v_told FROM ins;

  RETURN jsonb_build_object('released_at', v_at, 'told', v_told, 'already', false, 'notice', 'schedule_released');
END;
$function$;

CREATE OR REPLACE FUNCTION public.advance_schedule_block(p_block_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event_id   UUID;
  v_run_state  public.schedule_run_state;
  v_sort_order INT;
  v_start_at   TIMESTAMPTZ;
  v_rows       INTEGER;
  v_live_count INTEGER;
  v_next_id    UUID;
BEGIN
  -- FOR UPDATE serializes concurrent advancers (double-tap / two devices): the
  -- second waits, re-reads the now-changed row, and is caught by the idempotent
  -- branches below.
  SELECT event_id, run_state, sort_order, start_at
    INTO v_event_id, v_run_state, v_sort_order, v_start_at
    FROM public.event_schedule_blocks
   WHERE block_id = p_block_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'block_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Ownership — host/couple (event membership) ∪ delegate coordinator with
  -- schedule:edit (event_moderators, widened 20270917100000) ∪ the booked
  -- COORDINATOR ∪ admin.
  --
  -- ⛔ THE THIRD ARM IS `current_coordinator_booked_event_ids`, NOT
  -- `current_vendor_booked_event_ids`. Widening it back admits every supplier
  -- contracted on the wedding — caterer, florist, photographer — to the control
  -- that runs somebody's ceremony. That was the live authorisation gap this
  -- migration closes; see the header.
  IF v_event_id NOT IN (SELECT public.current_couple_event_ids())
     AND (COALESCE(public.moderator_area_level(v_event_id, 'schedule'), '') <> 'edit' OR public.is_helper_seat(v_event_id))
     AND v_event_id NOT IN (SELECT public.current_coordinator_booked_event_ids())
     AND NOT public.is_admin() THEN
    -- EXPLICIT and thrown before any row is touched: a refusal must never be
    -- mistakable for the idempotent no-ops below.
    RAISE EXCEPTION 'not_on_this_event' USING ERRCODE = '42501';
  END IF;

  -- IDEMPOTENCY: an already-done block is a benign no-op (single-winner already
  -- won) — return gracefully so a retry/double-tap still shows "done".
  IF v_run_state = 'done' THEN
    RETURN jsonb_build_object('status', 'already', 'block_id', p_block_id);
  END IF;

  -- ── START branch ─────────────────────────────────────────────────────────
  -- Target is 'upcoming'. Only START it (don't mark done) when NOTHING on the
  -- event is currently live — otherwise an 'upcoming' target is a no-op (the
  -- caller should advance the live block first). run_state='upcoming' in the
  -- WHERE is the single-winner gate.
  IF v_run_state = 'upcoming' THEN
    SELECT count(*) INTO v_live_count
      FROM public.event_schedule_blocks
     WHERE event_id = v_event_id AND run_state = 'live';
    IF v_live_count > 0 THEN
      RETURN jsonb_build_object('status', 'noop_live_in_progress', 'block_id', p_block_id);
    END IF;
    UPDATE public.event_schedule_blocks
       SET run_state       = 'live',
           actual_start_at = COALESCE(actual_start_at, NOW()),
           updated_at      = NOW()
     WHERE block_id = p_block_id
       AND run_state = 'upcoming';
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      RETURN jsonb_build_object('status', 'already', 'block_id', p_block_id);
    END IF;
    RETURN jsonb_build_object('status', 'started', 'block_id', p_block_id);
  END IF;

  -- ── ADVANCE branch (target is 'live') ────────────────────────────────────
  -- Mark this block done. run_state='live' in the WHERE is the single-winner
  -- gate (defense in depth alongside FOR UPDATE) — atomic even if the lock is
  -- ever removed.
  UPDATE public.event_schedule_blocks
     SET run_state     = 'done',
         actual_end_at = NOW(),
         updated_at    = NOW()
   WHERE block_id = p_block_id
     AND run_state = 'live';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    -- Lost the race between the FOR UPDATE read and the UPDATE (only possible if
    -- the lock is removed) — report already-done.
    RETURN jsonb_build_object('status', 'already', 'block_id', p_block_id);
  END IF;

  -- Light the NEXT block live (by sort_order, then start_at). Only an
  -- 'upcoming' block strictly after this one is promoted, so re-advancing
  -- earlier in the list never resurrects a finished block.
  SELECT block_id
    INTO v_next_id
    FROM public.event_schedule_blocks
   WHERE event_id = v_event_id
     AND run_state = 'upcoming'
     AND (sort_order, start_at, block_id) > (v_sort_order, v_start_at, p_block_id)
   ORDER BY sort_order ASC, start_at ASC, block_id ASC
   LIMIT 1
   FOR UPDATE;

  IF v_next_id IS NOT NULL THEN
    UPDATE public.event_schedule_blocks
       SET run_state       = 'live',
           actual_start_at = COALESCE(actual_start_at, NOW()),
           updated_at      = NOW()
     WHERE block_id = v_next_id
       AND run_state = 'upcoming';
  END IF;

  RETURN jsonb_build_object(
    'status',   'ok',
    'block_id', p_block_id,
    'next_id',  v_next_id);
END;
$function$;

-- The same rule for the rows themselves. Guests see a moment when it is shown, not kept for the coordinator, and for
-- everyone. A helper's change never makes guests see a moment they did not see, never puts a chapter on the invitation or
-- marks it required, and never moves the day on. Everything else about a moment is theirs to change, as before.
CREATE OR REPLACE FUNCTION public.tg_helper_leaves_the_day_to_its_hosts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  -- A row brought in from another event is a new one here.
  v_same    boolean := TG_OP = 'UPDATE' AND OLD.event_id = NEW.event_id;
  v_shown   boolean := false;
  v_seen    boolean := false;
  v_invited boolean := false;
  v_needed  boolean := false;
  v_state   public.schedule_run_state := 'upcoming';
BEGIN
  IF v_same THEN
    v_shown   := OLD.is_public;
    v_seen    := OLD.is_public AND OLD.visibility <> 'coordinator_only' AND OLD.audience IS NULL;
    v_invited := OLD.on_invitation;
    v_needed  := OLD.required;
    v_state   := OLD.run_state;
  END IF;
  IF (
       (NEW.is_public AND NOT v_shown)
       OR (NEW.is_public AND NEW.visibility <> 'coordinator_only' AND NEW.audience IS NULL AND NOT v_seen)
       OR (NEW.on_invitation AND NOT v_invited)
       OR (NEW.required AND NOT v_needed)
       OR NEW.run_state IS DISTINCT FROM v_state
     )
     AND public.is_helper_seat(NEW.event_id) THEN
    RAISE EXCEPTION 'schedule: the hosts and the coordinator show a moment to guests and run the day' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.tg_helper_leaves_the_day_to_its_hosts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS event_schedule_blocks_helper_leaves_the_day ON public.event_schedule_blocks;
CREATE TRIGGER event_schedule_blocks_helper_leaves_the_day
  BEFORE INSERT OR UPDATE OF is_public, visibility, audience, on_invitation, required, run_state, event_id
  ON public.event_schedule_blocks
  FOR EACH ROW EXECUTE FUNCTION public.tg_helper_leaves_the_day_to_its_hosts();
