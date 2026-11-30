-- guest_part_and_required_on_a_chapter
-- Created via `pnpm migration:new`. Idempotent.
--
-- 👥 TWO COLUMNS ON event_schedule_blocks (owner 30 Nov 2026: "GO on the columns" · "Couple's chapters only").
--
--   guest_part  — which of the five guest parts a chapter the COUPLE ADDED counts guests for. The default chapters
--                 (Ceremony, Cocktail + Reception, After Party) keep their fixed mapping in code
--                 (lib/guest-chapter-parts.ts); Prep never has one. NULL = no part, the supplier's list draws "—".
--                 The words are the five of guests.invited_to_blocks (one vocabulary, not a second one);
--                 'rehearsal_dinner' is not offered (it has no chapter) so it is not allowed here.
--   required    — the host marks a chapter every guest must attend: the RSVP locks it on. Only a chapter that is
--                 ON THE INVITATION can be required (a part guests are never asked about cannot be required).
--
-- 🔑 NOT a second source of truth: guest_chapter_replies / guest_chapter_not_invited stay the only answers per guest;
--    guests.invited_to_blocks stays the five-word invite. These two columns are only the chapter's own settings.
-- RLS: both are columns of an existing table, so event_schedule_blocks' own policies apply unchanged; no grant added.
-- Held by apps/web/lib/a-chapter-counts-a-guest-part.test.ts.

BEGIN;

ALTER TABLE public.event_schedule_blocks
  ADD COLUMN IF NOT EXISTS guest_part TEXT,
  ADD COLUMN IF NOT EXISTS required BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.event_schedule_blocks
  DROP CONSTRAINT IF EXISTS event_schedule_blocks_guest_part_check;
ALTER TABLE public.event_schedule_blocks
  ADD CONSTRAINT event_schedule_blocks_guest_part_check
  CHECK (
    guest_part IS NULL
    OR (
      guest_part IN ('ceremony', 'reception', 'cocktails', 'after_party')
      AND parent_block_id IS NULL
      AND block_type = 'custom'
    )
  );

ALTER TABLE public.event_schedule_blocks
  DROP CONSTRAINT IF EXISTS event_schedule_blocks_required_check;
ALTER TABLE public.event_schedule_blocks
  ADD CONSTRAINT event_schedule_blocks_required_check
  CHECK (NOT required OR (on_invitation AND parent_block_id IS NULL));

COMMENT ON COLUMN public.event_schedule_blocks.guest_part IS
  'The guest part (guests.invited_to_blocks word) a couple-added chapter counts guests for; NULL = none (shows —). Default chapters map in code; Prep never has one.';
COMMENT ON COLUMN public.event_schedule_blocks.required IS
  'The host requires every guest invited to this chapter to attend: the RSVP locks it on. Only a top-level chapter on the invitation.';

COMMIT;
