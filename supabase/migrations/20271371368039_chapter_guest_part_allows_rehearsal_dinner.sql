-- chapter_guest_part_allows_rehearsal_dinner
-- Created via `pnpm migration:new`. Idempotent.
--
-- 👥 A couple-added chapter may count the rehearsal dinner (owner 30 Nov 2026: "yes they should").
--    Widens event_schedule_blocks.guest_part to all five words of guests.invited_to_blocks (one vocabulary).
--    The "top-level custom chapters only" rule is kept exactly as migration 20271370448938 set it.
-- RLS: a CHECK on an existing table; policies and grants unchanged.
-- Held by apps/web/lib/a-chapter-counts-a-guest-part.test.ts.

BEGIN;

ALTER TABLE public.event_schedule_blocks
  DROP CONSTRAINT IF EXISTS event_schedule_blocks_guest_part_check;
ALTER TABLE public.event_schedule_blocks
  ADD CONSTRAINT event_schedule_blocks_guest_part_check
  CHECK (
    guest_part IS NULL
    OR (
      guest_part IN ('ceremony', 'reception', 'cocktails', 'after_party', 'rehearsal_dinner')
      AND parent_block_id IS NULL
      AND block_type = 'custom'
    )
  );

COMMIT;
