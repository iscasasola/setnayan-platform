-- a_guest_messages_the_coordinator
-- ============================================================================
-- 💬 MESSAGE THE COORDINATOR — A GUEST ON THE DAY WRITES TO WHOEVER RUNS IT
-- (the Event Hub day template, owner-approved 8 Dec 2026: drawing PR #8894,
-- build-sessions/event-hub-day-template-2026-12-08/PLAN.md §5.3 · §8 · §9):
--   "Coordinator contact: message or call? — An in-app message, reusing Ask the
--    hosts. No call button."
--   "An event with no coordinator: does the same row message the hosts? — Yes."
--
-- ── WHERE IT LANDS: THE ONE STREAM, NOT A NEW TABLE ─────────────────────────
-- The coordinator already triages ONE inbox: `event_day_requests` (20271013100000),
-- whose own header says "New lanes are added by extending the enum (ALTER TYPE
-- ... ADD VALUE), never by adding a column a reader must know about." A guest's
-- message is that: one more lane (`origin = 'guest'`, added in
-- 20271381590094), `kind = 'request'`, so it counts as open work in the inbox
-- the coordinator already reads (Run the day › Requests) and is marked Seen /
-- Done there with the shipped controls.
--
-- TWO nullable columns. `author_guest_id`, the twin of the vendor lane's
-- `author_vendor_profile_id`: the coordinator's shipped "send to one guest"
-- notice (`coordinator_broadcasts.target_guest_id`, read by the guest's own
-- Event Hub as `latestNoticeForGuest`) can answer them. `author_guest_name`, the
-- name the guest was known by WHEN THEY SENT IT, written by the writer in the
-- same statement as the bell notices' "Message from <name>" — so the bell and
-- the inbox say the same name, from one value (review 1, item 3), and the inbox
-- never reads `guests` (no second name rule, nothing a later rename rewrites).
-- A row that is not the guest lane never names a guest (CHECKs). A guest erased
-- later leaves the message with no author id (SET NULL), never a broken row.
-- ONLY the writer (`guest_send_day_message`, SECURITY DEFINER) writes them: the
-- stream's INSERT and UPDATE move from a table grant to column grants that
-- leave both out, so a host marking Seen can never rewrite who wrote it
-- (review 5). Signed-in users keep reading them — that is the inbox's "who".
--
-- ── WHO MAY READ IT: NOT ANOTHER GUEST ──────────────────────────────────────
-- The stream's read and update policies admit `current_event_ids()` — every
-- event member, a guest with an account included (its COMMENT says so; the
-- 20271015300000 audit left this table for an owner ruling). That is not
-- widened here, and not narrowed for the lanes already in it. But a guest's
-- message is a guest's words to the people running the day: a RESTRICTIVE
-- policy keeps the guest lane to the hosts and their coordinator
-- (`current_couple_or_coordinator_event_ids`), the booked coordinator
-- (`current_coordinator_booked_event_ids`), a helper who may open The Day
-- (`current_moderator_area_levels('schedule')`) and admin — the same audience
-- the inbox has, without the guests. The other lanes are untouched by it.
--
-- ── WHO IT GOES TO: ONE RULE, READ BY THE WRITER AND BY THE GUEST'S PAGE ────
-- `day_message_coordinator_ids(event)`: the event's coordinators — a
-- `coordinator` member of the event (HOST_MEMBER_TYPES, app/[slug]/_lib/
-- host-scope.ts; a booked coordinator gets that seat automatically,
-- 20271357113669) and the owner and live team of every booked booking that is
-- a coordinator's — `booking_is_a_coordinators(ev.vendor_id)` (20271370082367,
-- "the seat follows the booked card"), the ONE fact every booked-coordinator
-- check asks, booked = `booked_event_vendor_statuses()`.
-- `guest_day_message_goes_to(event)` says 'coordinator' when there is one,
-- else 'hosts' — the guest's door reads "Message the coordinator" or "Message
-- the hosts" from it, and the writer routes by the same answer.
--
-- ── THE WRITER: `guest_send_day_message(guest, event, body)` ────────────────
-- Service role only (a guest has no auth.uid() — the route checks the guest's
-- session cookie first, the song-request lane's shape, 20271014090000). The
-- route reads the pass FOR THE EVENT THE PAGE IS ON (`readGuestSession({ eventId })`)
-- and names that event here too, so a browser holding passes to two events can
-- never write to the other event's coordinator (review 1, B1). It:
--   · refuses a guest who is not on that event (`daymsg:other_event`), an
--     unknown or removed guest, and a guest the hosts blocked
--     (`guest_message_blocks`, the one lever every guest write honours);
--   · holds a guest to 5 messages in a rolling hour (advisory-locked, so two
--     presses at once cannot both pass);
--   · writes ONE stream row, then ONE in-app `guest_day_message` notice per
--     coordinator (or, with none, per host) — linked to Run the day for a
--     coordinator who is the booked shop, to the event's Home for everyone else.
--     It never emails: written straight into `notifications`, never through
--     emitNotification. It RETURNS the notices it wrote (`notified`: user and
--     link, plus the one title and body) so the route sends each one's phone
--     notice through the one push gate (`pushForBellRow`, lib/notification-emit.ts
--     — the type is 'urgent' in lib/push-levels.ts).
--
-- Never applied by hand — the pipeline's `db push --include-all` applies it.
-- Held by apps/web/tests/db/a-guest-messages-the-coordinator.db.test.ts.
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

-- ── 1 · The guest lane's author ─────────────────────────────────────────────
ALTER TABLE public.event_day_requests
  ADD COLUMN IF NOT EXISTS author_guest_id UUID
    REFERENCES public.guests(guest_id) ON DELETE SET NULL;

ALTER TABLE public.event_day_requests
  DROP CONSTRAINT IF EXISTS event_day_requests_guest_only_on_guest_lane;
ALTER TABLE public.event_day_requests
  ADD CONSTRAINT event_day_requests_guest_only_on_guest_lane
  CHECK (author_guest_id IS NULL OR origin = 'guest');

-- The guest's own rolling-hour count reads this.
CREATE INDEX IF NOT EXISTS event_day_requests_author_guest_idx
  ON public.event_day_requests (author_guest_id, created_at DESC)
  WHERE author_guest_id IS NOT NULL;

COMMENT ON COLUMN public.event_day_requests.author_guest_id IS
  'The guest who wrote a guest-lane row (origin = guest, "Message the coordinator" on the Event Hub, 8 Dec 2026). The twin of author_vendor_profile_id. NULL on every other lane (CHECK), and after the guest is erased (SET NULL).';

ALTER TABLE public.event_day_requests
  ADD COLUMN IF NOT EXISTS author_guest_name TEXT;

ALTER TABLE public.event_day_requests
  DROP CONSTRAINT IF EXISTS event_day_requests_guest_name_only_on_guest_lane;
ALTER TABLE public.event_day_requests
  ADD CONSTRAINT event_day_requests_guest_name_only_on_guest_lane
  CHECK (author_guest_name IS NULL OR (origin = 'guest' AND char_length(author_guest_name) BETWEEN 1 AND 120));

COMMENT ON COLUMN public.event_day_requests.author_guest_name IS
  'The name a guest-lane row''s writer was known by when they sent it — written by guest_send_day_message in the same statement as the bell notices'' "Message from <name>", so the inbox and the bell say one name. Kept after the guest is erased. NULL on every other lane (CHECK).';

-- ── 1b · Only the writer writes the author ──────────────────────────────────
-- 20271013100000 granted `authenticated` INSERT and UPDATE on the WHOLE table,
-- and a table grant covers every column added later — these two included. A
-- column REVOKE cannot carve a column out of a table grant, so the table-level
-- INSERT and UPDATE go (which also clears any column grants of those kinds) and
-- come back per column: every column the stream had before, unchanged, and NOT
-- `author_guest_id` / `author_guest_name`. SELECT stays on the table. The same
-- form as `GRANT UPDATE (read_at) ON public.event_stage_notes` (20271111090000).
-- A column added to this table later gets no INSERT/UPDATE until it is listed.
REVOKE INSERT, UPDATE ON public.event_day_requests FROM authenticated;
GRANT INSERT (request_id, event_id, origin, kind, status, body, preset_key,
              author_user_id, author_vendor_profile_id,
              created_at, updated_at, resolved_at, resolved_by_user_id)
  ON public.event_day_requests TO authenticated;
GRANT UPDATE (request_id, event_id, origin, kind, status, body, preset_key,
              author_user_id, author_vendor_profile_id,
              created_at, updated_at, resolved_at, resolved_by_user_id)
  ON public.event_day_requests TO authenticated;

-- ── 2 · The guest lane is read only by the people running the day ──────────
DROP POLICY IF EXISTS event_day_requests_guest_lane_read ON public.event_day_requests;
CREATE POLICY event_day_requests_guest_lane_read
  ON public.event_day_requests
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (
    origin <> 'guest'
    OR event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
    OR event_id IN (SELECT public.current_coordinator_booked_event_ids())
    OR event_id IN (SELECT l.event_id FROM public.current_moderator_area_levels('schedule') l WHERE l.level IS NOT NULL)
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS event_day_requests_guest_lane_update ON public.event_day_requests;
CREATE POLICY event_day_requests_guest_lane_update
  ON public.event_day_requests
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (
    origin <> 'guest'
    OR event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
    OR event_id IN (SELECT public.current_coordinator_booked_event_ids())
    OR event_id IN (SELECT l.event_id FROM public.current_moderator_area_levels('schedule') l WHERE l.level = 'edit')
  );

-- ── 3 · Who it goes to ──────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.day_message_coordinator_ids(p_event_id UUID)
RETURNS TABLE (user_id UUID, booked_shop BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH shop AS (
    SELECT vp.user_id AS uid
      FROM public.event_vendors ev
      JOIN public.vendor_profiles vp ON vp.vendor_profile_id = ev.marketplace_vendor_id
     WHERE ev.event_id = p_event_id
       AND ev.status::TEXT = ANY (public.booked_event_vendor_statuses())
       AND public.booking_is_a_coordinators(ev.vendor_id)
       AND vp.user_id IS NOT NULL
    UNION
    SELECT tm.user_id
      FROM public.event_vendors ev
      JOIN public.vendor_profiles vp ON vp.vendor_profile_id = ev.marketplace_vendor_id
      JOIN public.vendor_team_members tm ON tm.vendor_profile_id = vp.vendor_profile_id
     WHERE ev.event_id = p_event_id
       AND ev.status::TEXT = ANY (public.booked_event_vendor_statuses())
       AND public.booking_is_a_coordinators(ev.vendor_id)
       AND tm.user_id IS NOT NULL
       AND tm.deactivated_at IS NULL
  ),
  seat AS (
    SELECT em.user_id AS uid
      FROM public.event_members em
     WHERE em.event_id = p_event_id
       AND em.member_type = 'coordinator'
       AND em.user_id IS NOT NULL
  )
  SELECT u.uid, bool_or(u.booked_shop)
    FROM (SELECT uid, TRUE AS booked_shop FROM shop UNION ALL SELECT uid, FALSE FROM seat) u
   GROUP BY u.uid;
$$;

REVOKE ALL ON FUNCTION public.day_message_coordinator_ids(UUID) FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.day_message_coordinator_ids(UUID) IS
  'Message the coordinator (8 Dec 2026): the event''s coordinators — a coordinator member (event_members) and the owner and live team of every booked booking that is a coordinator''s (booking_is_a_coordinators, booked_event_vendor_statuses). booked_shop says which door their notice opens. Service role only.';

CREATE OR REPLACE FUNCTION public.guest_day_message_goes_to(p_event_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE WHEN EXISTS (SELECT 1 FROM public.day_message_coordinator_ids(p_event_id))
              THEN 'coordinator' ELSE 'hosts' END;
$$;

REVOKE ALL ON FUNCTION public.guest_day_message_goes_to(UUID) FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.guest_day_message_goes_to(UUID) IS
  'Message the coordinator (8 Dec 2026): ''coordinator'' when the event has one (day_message_coordinator_ids), else ''hosts''. The guest''s door reads its words from this, and guest_send_day_message routes by it. Service role only.';

-- ── 4 · The writer ──────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.guest_send_day_message(
  p_guest_id UUID,
  p_event_id UUID,
  p_body     TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_event   UUID;
  v_name    TEXT;
  v_body    TEXT := btrim(COALESCE(p_body, ''));
  v_recent  INTEGER;
  v_to      TEXT;
  v_request UUID;
  v_title   TEXT;
  v_link    TEXT;
  v_sent    JSONB;
BEGIN
  IF char_length(v_body) < 1 OR char_length(v_body) > 240 THEN
    RAISE EXCEPTION 'daymsg:bad_body';
  END IF;

  SELECT g.event_id,
         COALESCE(NULLIF(btrim(g.display_name), ''), NULLIF(btrim(concat_ws(' ', g.first_name, g.last_name)), ''), 'A guest')
    INTO v_event, v_name
    FROM public.guests g
   WHERE g.guest_id = p_guest_id AND g.deleted_at IS NULL;
  IF v_event IS NULL THEN RAISE EXCEPTION 'daymsg:unknown_guest'; END IF;
  -- The page's event, named by the route: a pass to another event never writes here.
  IF p_event_id IS NULL OR v_event <> p_event_id THEN RAISE EXCEPTION 'daymsg:other_event'; END IF;
  v_name  := left(v_name, 120);
  v_title := left(format('Message from %s', v_name), 160);
  v_link  := '/dashboard/' || v_event::TEXT;

  -- The one lever that silences a guest everywhere (song requests, Kwento, columns).
  IF EXISTS (
    SELECT 1 FROM public.guest_message_blocks b
     WHERE b.event_id = v_event AND b.guest_id = p_guest_id AND b.revoked_at IS NULL
  ) THEN RAISE EXCEPTION 'daymsg:blocked'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('daymsg:g:' || p_guest_id::TEXT, 0));

  SELECT count(*) INTO v_recent
    FROM public.event_day_requests r
   WHERE r.author_guest_id = p_guest_id
     AND r.created_at > NOW() - INTERVAL '1 hour';
  IF v_recent >= 5 THEN RAISE EXCEPTION 'daymsg:rate_limited'; END IF;

  v_to := public.guest_day_message_goes_to(v_event);

  INSERT INTO public.event_day_requests (event_id, origin, kind, body, author_guest_id, author_guest_name)
  VALUES (v_event, 'guest', 'request', v_body, p_guest_id, v_name)
  RETURNING request_id INTO v_request;

  IF v_to = 'coordinator' THEN
    WITH told AS (
      INSERT INTO public.notifications (user_id, type, title, body, related_url, event_id)
      SELECT c.user_id,
             'guest_day_message'::public.notification_type,
             v_title,
             v_body,
             CASE WHEN c.booked_shop
                  THEN '/vendor-dashboard/on-the-day?event=' || v_event::TEXT
                  ELSE v_link END,
             v_event
        FROM public.day_message_coordinator_ids(v_event) c
        JOIN public.users u ON u.user_id = c.user_id
      RETURNING user_id, related_url
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('user_id', t.user_id, 'related_url', t.related_url)), '[]'::JSONB)
      INTO v_sent FROM told t;
  ELSE
    WITH told AS (
      INSERT INTO public.notifications (user_id, type, title, body, related_url, event_id)
      SELECT DISTINCT em.user_id,
             'guest_day_message'::public.notification_type,
             v_title,
             v_body,
             v_link,
             v_event
        FROM public.event_members em
       WHERE em.event_id = v_event
         AND em.member_type = 'couple'
         AND em.user_id IS NOT NULL
      RETURNING user_id, related_url
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('user_id', t.user_id, 'related_url', t.related_url)), '[]'::JSONB)
      INTO v_sent FROM told t;
  END IF;

  RETURN jsonb_build_object(
    'status', 'ok', 'to', v_to, 'request_id', v_request, 'event_id', v_event,
    'told', jsonb_array_length(v_sent), 'notified', v_sent, 'title', v_title, 'body', v_body
  );
END;
$$;

REVOKE ALL ON FUNCTION public.guest_send_day_message(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.guest_send_day_message(UUID, UUID, TEXT) IS
  'Message the coordinator (Event Hub day template, 8 Dec 2026): a guest''s message becomes one guest-lane row of event_day_requests (kind request, the sender''s name snapshotted) and one in-app guest_day_message notice per coordinator — or, with none, per host. Refuses a guest not on p_event_id, an unknown or blocked guest, and more than 5 in a rolling hour. Returns the notices it wrote (notified) so the route sends their phone notices through the one push gate. Service role only; the guest''s session for p_event_id is checked by POST /api/guest/day-message. Never emails.';

COMMIT;
