-- event_countdown_videos
-- Created via `pnpm migration:new`. KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied).
--
-- ⏳ THE EVENT ULTRA COUNTDOWN VIDEO (owner, planning session 7 Dec 2026, every rule FINAL): a 5-minute countdown that
-- plays on the venue screen before the couple's entrance, made in the couple's browser from 60 of their photos
-- (lib/countdown-video.ts · lib/countdown-video-painter.ts · lib/reel-render.ts `renderPaintedVideo`). Event Ultra
-- only; it opens one calendar month before the event date (Manila) and the finished file is kept only until the event
-- day ends (lib/countdown-video-window.ts — both read from `events.event_date` at read time, so a moved date moves them).
--
-- ONE ROW PER EVENT:
--   · the couple's set-up — `photos` (their ordered list, at most 60: [{ "ref": "r2://setnayan-media/…",
--     "takenAt": ISO | null }]), `ordered_by_hand` (they dragged: new photos stop sorting by date taken), `caption`
--     (the optional line above the clock; NULL = no line, there is no default), `shape` (the screen they last picked);
--   · the finished file — `video_r2_key` (private bucket `setnayan-thread-files`, `events/<event_id>/countdown-video/…`),
--     its shape, size and render time. Written ONLY by the server after it has checked the object in R2 (the service
--     role; the couple's grant below cannot touch these columns), cleared by the expiry sweep (`video_deleted_at`);
--   · `sent_to` — the booked suppliers the couple sent it to (the supplier's download link checks this list AND that
--     the file still exists, so the link dies with the file);
--   · `reminder_sent_at` — the one in-app "download your copy" notice (`countdown_video_expiring`).
--
-- RLS ON AT CREATE TABLE (Pattern B, couple-scoped): the event's couple reads and writes their own set-up; an admin
-- reads. Suppliers never read the row — their download door (`/api/countdown-video/[eventId]`) asks with the service
-- role behind its own booked + sent + not-expired check. The Ultra gate is the save route's (`eventUltraActive`, in
-- lib/countdown-video-save.server.ts), the same gate every Ultra feature uses; RLS cannot see a plan.

CREATE TABLE IF NOT EXISTS public.event_countdown_videos (
  event_id         UUID PRIMARY KEY REFERENCES public.events(event_id) ON DELETE CASCADE,
  photos           JSONB NOT NULL DEFAULT '[]'::jsonb
                     CHECK (jsonb_typeof(photos) = 'array' AND jsonb_array_length(photos) <= 60),
  ordered_by_hand  BOOLEAN NOT NULL DEFAULT FALSE,
  caption          TEXT CHECK (caption IS NULL OR char_length(caption) BETWEEN 1 AND 40),
  shape            TEXT NOT NULL DEFAULT '16:9' CHECK (shape IN ('16:9', '4:3', '9:16')),
  video_r2_key     TEXT CHECK (video_r2_key IS NULL OR (video_r2_key LIKE 'events/%/countdown-video/%' AND length(video_r2_key) <= 300)),
  video_shape      TEXT CHECK (video_shape IS NULL OR video_shape IN ('16:9', '4:3', '9:16')),
  video_bytes      BIGINT CHECK (video_bytes IS NULL OR video_bytes > 0),
  rendered_at      TIMESTAMPTZ,
  video_deleted_at TIMESTAMPTZ,
  sent_to          UUID[] NOT NULL DEFAULT '{}',
  reminder_sent_at TIMESTAMPTZ,
  updated_by       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.event_countdown_videos IS
  'Event Ultra countdown video (owner 7 Dec 2026): the couple''s 60-photo list, screen shape and optional line, and the '
  'finished MP4 (private R2, kept only until the event day ends — deleted by the countdown-video-expiry job). One row '
  'per event. Couple-only (RLS); suppliers download through a server door that checks booked + sent + not expired.';

-- The sweep finds files still held.
CREATE INDEX IF NOT EXISTS event_countdown_videos_held_idx
  ON public.event_countdown_videos (event_id) WHERE video_r2_key IS NOT NULL;

ALTER TABLE public.event_countdown_videos ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.event_countdown_videos FROM PUBLIC;
REVOKE ALL ON public.event_countdown_videos FROM anon;
REVOKE ALL ON public.event_countdown_videos FROM authenticated;
GRANT SELECT ON public.event_countdown_videos TO authenticated;
-- The couple writes their set-up only. The file columns, the sent list and the reminder are the server's (service role).
GRANT INSERT (event_id, photos, ordered_by_hand, caption, shape, updated_by, updated_at)
  ON public.event_countdown_videos TO authenticated;
-- `event_id` is in the UPDATE list because the save is an upsert: PostgREST's ON CONFLICT DO UPDATE sets every column
-- it was sent, the key included. RLS's WITH CHECK still holds the row to one of the couple's own events.
GRANT UPDATE (event_id, photos, ordered_by_hand, caption, shape, updated_by, updated_at)
  ON public.event_countdown_videos TO authenticated;

DROP POLICY IF EXISTS event_countdown_videos_couple_read ON public.event_countdown_videos;
CREATE POLICY event_countdown_videos_couple_read
  ON public.event_countdown_videos FOR SELECT TO authenticated
  USING (
    event_id IN (SELECT public.current_couple_event_ids())
    OR (SELECT public.is_admin())
  );

DROP POLICY IF EXISTS event_countdown_videos_couple_insert ON public.event_countdown_videos;
CREATE POLICY event_countdown_videos_couple_insert
  ON public.event_countdown_videos FOR INSERT TO authenticated
  WITH CHECK (
    event_id IN (SELECT public.current_couple_event_ids())
    AND updated_by = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS event_countdown_videos_couple_update ON public.event_countdown_videos;
CREATE POLICY event_countdown_videos_couple_update
  ON public.event_countdown_videos FOR UPDATE TO authenticated
  USING (event_id IN (SELECT public.current_couple_event_ids()))
  WITH CHECK (
    event_id IN (SELECT public.current_couple_event_ids())
    AND updated_by = (SELECT auth.uid())
  );
