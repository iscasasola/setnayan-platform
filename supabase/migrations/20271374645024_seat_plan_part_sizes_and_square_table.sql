-- seat_plan_part_sizes_and_square_table
-- Created via `pnpm migration:new`. Prefix auto-allocated to sort AFTER every existing migration.
-- KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied): ADD VALUE IF NOT EXISTS · ADD COLUMN IF NOT EXISTS ·
-- each CHECK is dropped and re-added by name.
--
-- ── WHY (owner, 2 Dec 2026, "Yes, both") ────────────────────────────────────────────────────────────────────────
-- The approved drawing `prototypes/seat_plan_simple_2026-12-02/index.html` (DECISION_LOG "SEAT PLAN IN THREE STEPS:
-- DRAWING APPROVED", ruling (7): "Room elements are sized by a corner handle or W/L steppers in half metres") and its
-- table-style picker (Round · Square · Long · Head table · Sweetheart · Serpentine). The owner gave his GO, relayed by
-- the controller, for the two schema gaps the build's gap table found:
--
--   (2) A SIZE ON EVERY ROOM PART. The stage, dance floor and cocktail area are already sized (stage_w/h, dance_w/h,
--       cocktail_width_m/length_m). A booth, the speakers, the entrance, the service door and a sign were drawn at
--       a fixed footprint (BOOTH_FOOTPRINT_M and friends). Each one gains its size in METRES, the cocktail_*_m
--       pattern. NULL = "not sized yet": the part keeps drawing at its shipped default, so no row changes and no
--       reader moves until the editor writes a size.
--         event_floor_booths.width_m / length_m
--         event_floor_signs.width_m / length_m
--         event_floor_plan.speakers_width_m / speakers_length_m
--         event_floor_plan.entrance_width_m          (a door has a width along its wall; its depth is entrance_depth_m)
--         event_floor_plan.service_entrance_width_m
--       Bounds: 0.5 m to 60 m (half-metre steps are the editor's; the database only refuses nonsense).
--
--   (3) A SQUARE TABLE. `public.table_type` gains 'square': chairs on four sides, 4 to 12 seats. The seat count is
--       the row's `capacity` (the existing CHECK, 1–32, still holds; the 4–12 range is the editor's catalogue rule,
--       as every other type's range is).
--
-- No new table, no new function, no new policy, no grant change: the existing RLS policies of event_floor_booths,
-- event_floor_signs, event_floor_plan and event_tables cover every column added here (row policies, not column
-- grants), exactly as they covered speakers_* and cocktail_*_m. The readers and writers land with the seat plan's
-- Room and Tables builds (PRs B and C), which ship after this migration is applied by the pipeline.

-- An enum value is added OUTSIDE the transaction block (the 20261102000000 'invite_claim' and
-- 20270220958755 'guest_signup' precedent): a value added inside a transaction cannot be used until it commits.
ALTER TYPE public.table_type ADD VALUE IF NOT EXISTS 'square';

BEGIN;

ALTER TABLE public.event_floor_booths
  ADD COLUMN IF NOT EXISTS width_m NUMERIC,
  ADD COLUMN IF NOT EXISTS length_m NUMERIC;

ALTER TABLE public.event_floor_booths DROP CONSTRAINT IF EXISTS event_floor_booths_size_m_check;
ALTER TABLE public.event_floor_booths
  ADD CONSTRAINT event_floor_booths_size_m_check
  CHECK ((width_m IS NULL OR width_m BETWEEN 0.5 AND 60) AND (length_m IS NULL OR length_m BETWEEN 0.5 AND 60));

COMMENT ON COLUMN public.event_floor_booths.width_m IS
  'The booth''s width in metres, set in the seat plan''s Room step (corner dot or W ± ½ m). NULL = the booth type''s default footprint.';
COMMENT ON COLUMN public.event_floor_booths.length_m IS
  'The booth''s length in metres (L ± ½ m). NULL = the booth type''s default footprint.';

ALTER TABLE public.event_floor_signs
  ADD COLUMN IF NOT EXISTS width_m NUMERIC,
  ADD COLUMN IF NOT EXISTS length_m NUMERIC;

ALTER TABLE public.event_floor_signs DROP CONSTRAINT IF EXISTS event_floor_signs_size_m_check;
ALTER TABLE public.event_floor_signs
  ADD CONSTRAINT event_floor_signs_size_m_check
  CHECK ((width_m IS NULL OR width_m BETWEEN 0.5 AND 60) AND (length_m IS NULL OR length_m BETWEEN 0.5 AND 60));

COMMENT ON COLUMN public.event_floor_signs.width_m IS
  'The sign''s width in metres, set in the seat plan''s Room step. NULL = the default sign size.';
COMMENT ON COLUMN public.event_floor_signs.length_m IS
  'The sign''s depth in metres. NULL = the default sign size.';

ALTER TABLE public.event_floor_plan
  ADD COLUMN IF NOT EXISTS speakers_width_m NUMERIC,
  ADD COLUMN IF NOT EXISTS speakers_length_m NUMERIC,
  ADD COLUMN IF NOT EXISTS entrance_width_m NUMERIC,
  ADD COLUMN IF NOT EXISTS service_entrance_width_m NUMERIC;

ALTER TABLE public.event_floor_plan DROP CONSTRAINT IF EXISTS event_floor_plan_part_size_m_check;
ALTER TABLE public.event_floor_plan
  ADD CONSTRAINT event_floor_plan_part_size_m_check
  CHECK (
    (speakers_width_m IS NULL OR speakers_width_m BETWEEN 0.5 AND 60)
    AND (speakers_length_m IS NULL OR speakers_length_m BETWEEN 0.5 AND 60)
    AND (entrance_width_m IS NULL OR entrance_width_m BETWEEN 0.5 AND 60)
    AND (service_entrance_width_m IS NULL OR service_entrance_width_m BETWEEN 0.5 AND 60)
  );

COMMENT ON COLUMN public.event_floor_plan.speakers_width_m IS
  'The Speakers element''s width in metres (seat plan Room step). NULL = the shipped default size.';
COMMENT ON COLUMN public.event_floor_plan.speakers_length_m IS
  'The Speakers element''s length in metres. NULL = the shipped default size.';
COMMENT ON COLUMN public.event_floor_plan.entrance_width_m IS
  'The entrance''s width along its wall, in metres (its depth is entrance_depth_m). NULL = the shipped default.';
COMMENT ON COLUMN public.event_floor_plan.service_entrance_width_m IS
  'The service door''s width along its wall, in metres. NULL = the shipped default.';

COMMIT;
