-- ============================================================================
-- 20271369549022_social_usage_facts_for_drafted_posts.sql
--
-- REAL USAGE FACTS → CLAUDE-DRAFTED FACEBOOK POSTS (owner, 30 Nov 2026:
-- "our app must be collecting data that can be used in the future as possible
-- posts … posts that boosts true facts of the effectiveness of the platform",
-- then "use our anthropic to execute the same caliber of making posts",
-- "post can repeat but executed differently, so we will always have something
-- to share", and the review rule "Scheduled 7 days ahead").
--
-- Everything rides the EXISTING pipeline: social_posts → governor → flush.
-- No parallel posting path. Four deltas:
--
--   1. public.social_usage_real_facts() — every usage fact a post may state,
--      in one round trip, with test and sample data left out by the SAME
--      rules as social_milestone_real_counts() (20271336072378): no is_sample
--      event, no event whose couple is internal / team / admin, no demo shop,
--      no shop owned by one of Setnayan's own accounts. Aggregates only:
--      counts, one median and a list of event KINDS (no per-kind counts) —
--      never a name, an id or a single event. service_role only.
--      tests/db/social-usage-facts-real-data-only.db.test.ts holds that its
--      totals equal social_milestone_real_counts() on the same data, so the
--      two definitions of "real" cannot drift apart.
--
--   2. public.social_usage_fact_snapshots (day, fact_key, value) — one row
--      per fact per Manila day, written by the flush
--      (lib/social/usage-facts.server.ts recordUsageFactSnapshot) so a post
--      can say "in the last 30 days". Read by the same file. Admin-only RLS.
--
--   3. social_posts.source_type gains 'usage_fact' — a Claude-drafted post
--      from one fact, source_ref 'usage:<fact>:<ISO week>' (one draft a week;
--      a fact may come back in a later week with a new angle, by the owner's
--      rule). Drafts land 'scheduled' on a 14:00 weekday at least 7 days ahead,
--      so the owner reads them on the queue page and pulls any he dislikes.
--
--   4. social_publish_settings.usage_fact_autopost_enabled — default FALSE:
--      nothing is drafted until the owner switches it on. Dispatch still obeys
--      the master autopublish_enabled switch.
--
-- RLS: the new table is admin-only (the social_milestones pattern: FOR ALL to
-- authenticated USING is_admin()), and its grants go to service_role only; the
-- service-role flush is its one writer and reader.
-- 🛑 NEVER APPLIED BY HAND — the pipeline pushes this file. KEEP IDEMPOTENT.
-- ============================================================================

BEGIN;

-- ── 1 · the usage facts ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.social_usage_real_facts()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH test_people AS (
    -- Setnayan's own accounts: internal, team, admin (as in social_milestone_real_counts).
    SELECT u.user_id
      FROM public.users u
     WHERE u.is_internal IS TRUE
        OR u.is_team_member IS TRUE
        OR u.account_type = 'admin'
  ),
  real_events AS (
    SELECT e.event_id, e.event_type, e.created_at
      FROM public.events e
     WHERE e.is_sample IS FALSE
       AND NOT EXISTS (
             SELECT 1
               FROM public.event_members em
               JOIN test_people tp ON tp.user_id = em.user_id
              WHERE em.event_id = e.event_id
                AND em.member_type = 'couple'
           )
  ),
  first_replies AS (
    -- Per supplier chat on a real event: the host's first message and the supplier's first human reply after it.
    SELECT q.thread_id,
           (SELECT min(m.created_at)
              FROM public.chat_messages m
             WHERE m.thread_id = q.thread_id
               AND m.sender_role::text = 'vendor'
               AND coalesce(m.is_bot, FALSE) IS FALSE
               AND m.created_at > q.asked_at) AS answered_at,
           q.asked_at
      FROM (
        SELECT t.thread_id, min(m.created_at) AS asked_at
          FROM public.chat_threads t
          JOIN real_events re ON re.event_id = t.event_id
          JOIN public.chat_messages m ON m.thread_id = t.thread_id AND m.sender_role::text = 'couple'
         GROUP BY t.thread_id
      ) q
  )
  SELECT jsonb_build_object(
    'events_created',     (SELECT count(*) FROM real_events),
    'events_new_30d',     (SELECT count(*) FROM real_events WHERE created_at > now() - interval '30 days'),
    'event_kinds',        coalesce((SELECT jsonb_agg(DISTINCT event_type::text)
                                      FROM real_events WHERE event_type IS NOT NULL), '[]'::jsonb),
    'vendors_verified',   (SELECT count(*)
                             FROM public.vendor_profiles vp
                            WHERE vp.public_visibility = 'verified'
                              AND vp.verification_state = 'verified'
                              AND vp.is_demo IS FALSE
                              AND NOT EXISTS (SELECT 1 FROM test_people tp WHERE tp.user_id = vp.user_id)),
    'users_joined',       (SELECT count(*)
                             FROM public.users u
                            WHERE NOT EXISTS (SELECT 1 FROM test_people tp WHERE tp.user_id = u.user_id)
                              AND NOT EXISTS (SELECT 1 FROM public.vendor_profiles vp
                                               WHERE vp.user_id = u.user_id AND vp.is_demo IS TRUE)
                              AND NOT EXISTS (SELECT 1
                                                FROM public.event_members em
                                                JOIN public.events e ON e.event_id = em.event_id
                                               WHERE em.user_id = u.user_id
                                                 AND em.member_type = 'couple'
                                                 AND e.is_sample IS TRUE)),
    'guests_invited',     (SELECT count(*) FROM public.guests g JOIN real_events re ON re.event_id = g.event_id),
    'checklist_items',    (SELECT count(*) FROM public.event_checklist_items c JOIN real_events re ON re.event_id = c.event_id),
    'checklist_done',     (SELECT count(*) FROM public.event_checklist_items c JOIN real_events re ON re.event_id = c.event_id
                            WHERE c.status = 'done'),
    'checklist_events',   (SELECT count(DISTINCT c.event_id) FROM public.event_checklist_items c JOIN real_events re ON re.event_id = c.event_id),
    'schedule_moments',   (SELECT count(*) FROM public.event_schedule_blocks b JOIN real_events re ON re.event_id = b.event_id),
    'schedule_events',    (SELECT count(DISTINCT b.event_id) FROM public.event_schedule_blocks b JOIN real_events re ON re.event_id = b.event_id),
    'supplier_chat_events', (SELECT count(DISTINCT t.event_id) FROM public.chat_threads t JOIN real_events re ON re.event_id = t.event_id),
    'supplier_reply_threads', (SELECT count(*) FROM first_replies WHERE answered_at IS NOT NULL),
    'supplier_reply_median_minutes',
                          (SELECT round((percentile_cont(0.5) WITHIN GROUP
                                   (ORDER BY extract(epoch FROM answered_at - asked_at) / 60))::numeric, 1)
                             FROM first_replies WHERE answered_at IS NOT NULL),
    'papic_photos',       (SELECT count(*) FROM public.papic_photos p JOIN real_events re ON re.event_id = p.event_id),
    'papic_events',       (SELECT count(DISTINCT p.event_id) FROM public.papic_photos p JOIN real_events re ON re.event_id = p.event_id),
    'seated_guests',      (SELECT count(*) FROM public.event_seat_assignments s JOIN real_events re ON re.event_id = s.event_id),
    'guests_checked_in',  (SELECT count(*) FROM public.guest_checkins k JOIN real_events re ON re.event_id = k.event_id)
  );
$$;

COMMENT ON FUNCTION public.social_usage_real_facts() IS
  'Owner 2026-11-30. Every usage fact a Claude-drafted post may state (lib/social/usage-facts.server.ts), with test and sample data left out by the rules of social_milestone_real_counts(). Aggregate counts, one median and the list of event kinds only — never a name, an id or one event. service_role only.';

REVOKE ALL ON FUNCTION public.social_usage_real_facts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.social_usage_real_facts() TO service_role;

-- ── 2 · the daily history ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.social_usage_fact_snapshots (
  day         DATE NOT NULL,
  fact_key    TEXT NOT NULL CHECK (fact_key ~ '^[a-z][a-z0-9_]{0,63}$'),
  value       NUMERIC NOT NULL CHECK (value >= 0),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (day, fact_key)
);

ALTER TABLE public.social_usage_fact_snapshots ENABLE ROW LEVEL SECURITY;

-- Only the service-role flush reads and writes it: no REST reach for anon or a signed-in user.
REVOKE ALL ON public.social_usage_fact_snapshots FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.social_usage_fact_snapshots TO service_role;

COMMENT ON TABLE public.social_usage_fact_snapshots IS
  'Owner 2026-11-30. One row per usage fact per Manila day, from social_usage_real_facts(): the history behind "in the last 30 days" in a drafted post. Aggregates only, never names. Written and read by the social flush (lib/social/usage-facts.server.ts).';

DROP POLICY IF EXISTS social_usage_fact_snapshots_admin ON public.social_usage_fact_snapshots;
CREATE POLICY social_usage_fact_snapshots_admin
  ON public.social_usage_fact_snapshots FOR ALL
  TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

-- ── 3 · the new source type ────────────────────────────────────────────────
ALTER TABLE public.social_posts
  DROP CONSTRAINT IF EXISTS social_posts_source_type_check;

ALTER TABLE public.social_posts
  ADD CONSTRAINT social_posts_source_type_check
  CHECK (source_type IN
    ('couple_creation', 'vendor_feature', 'milestone',
     'announcement', 'evergreen', 'event_recap', 'supplier_badge',
     'library', 'live_update', 'usage_fact'));

-- ── 4 · the switch (default OFF until the owner turns it on) ──────────────
ALTER TABLE public.social_publish_settings
  ADD COLUMN IF NOT EXISTS usage_fact_autopost_enabled BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.social_publish_settings.usage_fact_autopost_enabled IS
  'Owner 2026-11-30. When TRUE, the flush drafts ONE usage-fact post a week with Claude (source_type usage_fact), slotted on a 14:00 weekday at least 7 days ahead so the owner can pull it from the queue first. Default FALSE. Dispatch still obeys autopublish_enabled.';

COMMIT;
