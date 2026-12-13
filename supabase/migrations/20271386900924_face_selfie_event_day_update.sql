-- face_selfie_event_day_update
-- Created via `pnpm migration:new`. KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied).
--
-- ⚖ OWNER, 13 Dec 2026: "Build the Update your selfie prompt." A guest who registered a face-tagging selfie BEFORE
-- the event day is asked once, on the first event day, "Looking different today? Update your selfie for better photo
-- matches." Both selfies are KEPT and photos are matched against both. Both are erased at the same moment as today:
-- Papic close, or the guest turning face tagging off.
--
-- ── WHAT CHANGES ─────────────────────────────────────────────────────────────────────────────────────────────────
--   1. `guest_face_enrollments.slot` — 'early' (taken before the event's first Manila day) or 'event_day' (taken on
--      an event day). DEFAULT 'early', so every existing row and every insert from code that does not name the
--      column keeps working exactly as before.
--   2. The one-live-row index becomes ONE LIVE ROW PER SLOT: at most one early plus one event-day reference per
--      guest per event. The new index is built BEFORE the old one is dropped, so there is no instant with no
--      uniqueness at all. Today every guest holds at most one live row, so the new index cannot fail to build.
--   3. `guests.face_selfie_update_answered_at` — the guest answered the prompt ("Update selfie" or "Not now"), so it
--      is never shown again. NULL = never answered.
--
-- ── WHAT DOES NOT CHANGE ────────────────────────────────────────────────────────────────────────────────────────
--   · The matcher (`lib/face-match.ts` `searchedEnrollments`) already reads EVERY live row and keeps the closest
--     distance per guest, so a second reference adds recall and never a second tag.
--   · The erasers (`lib/face-selfie-erase.ts`, `withdrawFaceConsent`, `lib/face-data-retention.ts`) already act on
--     every row of (event, guest), so both references go together.
--   · RLS: no policy is touched; the new column rides the table's existing policies.
--
-- 🔒 ADDITIVE AND BACKWARD-COMPATIBLE: no column is dropped or renamed, no row is deleted, and the old index is
-- replaced by a strictly looser one (a row valid before is valid after).

BEGIN;

ALTER TABLE public.guest_face_enrollments
  ADD COLUMN IF NOT EXISTS slot TEXT NOT NULL DEFAULT 'early';

DO $$ BEGIN
  ALTER TABLE public.guest_face_enrollments
    ADD CONSTRAINT guest_face_enrollments_slot_check CHECK (slot IN ('early', 'event_day'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMENT ON COLUMN public.guest_face_enrollments.slot IS
  'Which reference this is: early (taken before the event''s first Manila day) or event_day (taken on an event day). At most one live row per slot per guest per event (guest_face_enrollments_one_live_per_slot). Written by enrollGuestFace (app/papic/face-enroll-actions.ts); read by the Event Hub''s Update your selfie prompt (lib/face-selfie-update.ts).';

-- A row already taken on one of its event's Manila days is an event-day reference. Past events only today (nobody
-- has enrolled on an event day since the selfie moved to the day of), and at most one live row per guest exists,
-- so this can never put two live rows in one slot.
UPDATE public.guest_face_enrollments g
   SET slot = 'event_day'
  FROM public.events e
 WHERE e.event_id = g.event_id
   AND g.slot = 'early'
   AND e.event_date IS NOT NULL
   AND (g.created_at AT TIME ZONE 'Asia/Manila')::date
       BETWEEN e.event_date AND GREATEST(COALESCE(e.event_end_date, e.event_date), e.event_date);

CREATE UNIQUE INDEX IF NOT EXISTS guest_face_enrollments_one_live_per_slot
  ON public.guest_face_enrollments(event_id, guest_id, slot)
  WHERE revoked_at IS NULL;

DROP INDEX IF EXISTS public.guest_face_enrollments_one_active_per_guest;

ALTER TABLE public.guests
  ADD COLUMN IF NOT EXISTS face_selfie_update_answered_at TIMESTAMPTZ;

COMMENT ON COLUMN public.guests.face_selfie_update_answered_at IS
  'When the guest answered the event-day "Update your selfie" prompt (Update selfie or Not now). NULL = never answered. The prompt is shown at most once (lib/face-selfie-update.ts). Written by recordFaceTaggingWish (app/papic/face-enroll-actions.ts); read by the Event Hub loader (app/[slug]/_lib/loaders.ts).';

COMMIT;
