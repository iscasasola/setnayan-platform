-- ============================================================================
-- ADMIN "VIEW AS": READ-ONLY, TIMED, LOGGED, A REASON, THE PERSON TOLD.
--
-- Owner, 11 Dec 2026 (specs DECISION_LOG "ADMIN FIND AND HELP ANYONE", rulings 8 · 14 · 26; and "VIEW-AS LASTS 30
-- MINUTES": *"view as 30 minutes"*; drawing PR #8983, boards person / supplier / event "View as · start / running").
--
-- 1 · THE OWNER'S NUMBER LIVES IN SETTINGS, never in a screen: `platform_settings.admin_view_as_minutes` (30).
--     Read ONLY by `fetchAdminViewAsMinutes` (lib/platform-settings.ts). A read that fails refuses to start a
--     session — the code never guesses the number.
--
-- 2 · ONE ROW PER SESSION: `admin_view_as_sessions`. Who looked (admin_user_id), at whom (kind + exactly one target),
--     why (reason), from when to when (started_at · ends_at), and how it ended (ended_at · ended_how:
--     'end' = the admin pressed End · 'timeout' = the time ran out · 'replaced' = the admin started another one).
--       · person   → target_user_id            — a read-only admin page, `/admin/users/[userId]/view-as`
--       · supplier → target_vendor_profile_id  — a read-only admin page, `/admin/vendors/[id]/view-as`
--       · host     → target_event_id + moderator_id — a LIMITED HELPER seat (role_subtype 'viewer', every area
--                    'view') on that one event, so the database's own `lh_ro_*` refusals (public.is_limited_helper)
--                    and every action's `refuseLimitedHelper` keep it read-only. The seat's
--                    invitation_expires_at = ends_at; the event layout refuses it once that has passed, and End /
--                    the timeout stamp its removed_at (which takes away every moderator read: each moderator RLS
--                    path asks removed_at IS NULL, and the seat trigger deletes the coordinator membership).
--     THE ONE WRITER: `lib/admin-help/view-as.server.ts` (ops viewas.start / viewas.end of `adminFindAndHelp`),
--     plus the timeout stamp in the event layout and the admin bar — all on the service role.
--     THE READERS: the running bar (`app/admin/_components/view-as-bar.tsx`), the two view pages and the event layout.
--     One live session per admin (partial UNIQUE): starting another ends the first ('replaced').
--
-- KEEP IDEMPOTENT. 🛑 NEVER APPLIED BY HAND. The pipeline pushes this file.
-- ============================================================================

BEGIN;

-- ── 1 · the owner's number ──────────────────────────────────────────────────
ALTER TABLE public.platform_settings
  ADD COLUMN IF NOT EXISTS admin_view_as_minutes INTEGER NOT NULL DEFAULT 30;

ALTER TABLE public.platform_settings
  DROP CONSTRAINT IF EXISTS platform_settings_admin_view_as_minutes_range;
ALTER TABLE public.platform_settings
  ADD CONSTRAINT platform_settings_admin_view_as_minutes_range
  CHECK (admin_view_as_minutes BETWEEN 5 AND 240);

COMMENT ON COLUMN public.platform_settings.admin_view_as_minutes IS
  'Owner 11 Dec 2026 ("view as 30 minutes"): an admin View-as session (person, supplier, or host of one event) ends by '
  'itself after this many minutes. 5..240. Read only by fetchAdminViewAsMinutes (lib/platform-settings.ts).';

-- ── 2 · the session record ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.admin_view_as_sessions (
  session_id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id            UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind                     TEXT NOT NULL CHECK (kind IN ('person', 'supplier', 'host')),
  target_user_id           UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  target_vendor_profile_id UUID REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE SET NULL,
  target_event_id          UUID REFERENCES public.events(event_id) ON DELETE SET NULL,
  -- host only: the support seat this session holds on target_event_id.
  moderator_id             UUID REFERENCES public.event_moderators(moderator_id) ON DELETE SET NULL,
  reason                   TEXT NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 300),
  started_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at                  TIMESTAMPTZ NOT NULL,
  ended_at                 TIMESTAMPTZ,
  ended_how                TEXT CHECK (ended_how IN ('end', 'timeout', 'replaced')),
  CONSTRAINT admin_view_as_sessions_ends_after_start CHECK (ends_at > started_at),
  CONSTRAINT admin_view_as_sessions_ended_is_whole CHECK ((ended_at IS NULL) = (ended_how IS NULL))
);

-- Only the kind's own target column may be set. (It is written as "at most", not "exactly", because a target that
-- is later deleted is blanked by ON DELETE SET NULL and the record must outlive it; the writer always sets it.)
ALTER TABLE public.admin_view_as_sessions
  DROP CONSTRAINT IF EXISTS admin_view_as_sessions_one_target;
ALTER TABLE public.admin_view_as_sessions
  ADD CONSTRAINT admin_view_as_sessions_one_target CHECK (
    (kind = 'person'   AND target_vendor_profile_id IS NULL AND target_event_id IS NULL AND moderator_id IS NULL)
 OR (kind = 'supplier' AND target_user_id IS NULL AND target_event_id IS NULL AND moderator_id IS NULL)
 OR (kind = 'host'     AND target_user_id IS NULL AND target_vendor_profile_id IS NULL)
  );

-- One live session per admin: the writer ends the old one ('replaced' / 'timeout') before it starts the next.
CREATE UNIQUE INDEX IF NOT EXISTS admin_view_as_sessions_one_live
  ON public.admin_view_as_sessions (admin_user_id)
  WHERE ended_at IS NULL;

-- The bar's one question per render: this admin's open session.
CREATE INDEX IF NOT EXISTS admin_view_as_sessions_admin_idx
  ON public.admin_view_as_sessions (admin_user_id, started_at DESC);

-- The event layout's timeout stamp finds the session by its seat.
CREATE INDEX IF NOT EXISTS admin_view_as_sessions_seat_idx
  ON public.admin_view_as_sessions (moderator_id)
  WHERE moderator_id IS NOT NULL;

ALTER TABLE public.admin_view_as_sessions ENABLE ROW LEVEL SECURITY;

-- Least reach: an admin may read; nobody writes through the API. Every write is the service role's.
REVOKE ALL ON public.admin_view_as_sessions FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.admin_view_as_sessions FROM authenticated;
GRANT SELECT ON public.admin_view_as_sessions TO authenticated;
GRANT ALL ON public.admin_view_as_sessions TO service_role;

DROP POLICY IF EXISTS admin_view_as_sessions_admin_read ON public.admin_view_as_sessions;
CREATE POLICY admin_view_as_sessions_admin_read ON public.admin_view_as_sessions
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_admin()));

COMMENT ON TABLE public.admin_view_as_sessions IS
  'One admin View-as session (owner 11 Dec 2026, rulings 8 · 14 · 26): read-only, timed by '
  'platform_settings.admin_view_as_minutes, a reason required, the person (or both hosts) emailed. Written only by '
  'lib/admin-help/view-as.server.ts (+ the timeout stamp in the event layout and admin bar) on the service role; read '
  'by the running bar, the two admin view pages and the event layout. A host session holds a limited-helper seat '
  '(moderator_id) on the one event.';

COMMIT;
