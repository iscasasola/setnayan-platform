-- serpentine_sides
-- Created via `pnpm migration:new`. Prefix auto-allocated to sort AFTER every existing migration.
-- KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied): ADD COLUMN IF NOT EXISTS · the CHECK is dropped and
-- re-added by name.
--
-- ── WHY (owner GO, 3 Dec 2026: "Yes, GO") ───────────────────────────────────────────────────────────────────────
-- The approved drawing `prototypes/seat_plan_simple_2026-12-02/index.html` and DECISION_LOG 2026-12-02 "THE SEAT
-- PLAN IS ONE ROOM IN THREE STEPS", ruling (5): a serpentine is one table of curved pieces, with chairs on ONE side
-- (5 a piece, on the outside, facing the room) or BOTH sides (face to face: 5 outside + 1 inside a piece).
-- BUILD-PLAN § 3 item 4: the side gets its OWN stored field — never `chairs_at_ends`, whose name would mislead.
--
--   event_tables.serpentine_sides · 'one' | 'both'. NOT NULL DEFAULT 'one'.
--
-- Safe for every existing row: the default IS today's behaviour (one side), so each row reads 'one' the moment the
-- column exists and nothing on the plan, the print or the 3D room moves. Only a serpentine piece reads it; every
-- other table type ignores it. The pieces of one serpentine share one value (the seat-plan action writes them
-- together). No new table, function, policy or grant: the existing event_tables row policies and table grants cover
-- the new column, exactly as they covered label_is_auto / table_kind / locked (20271365089548). Its writer is the
-- existing `updateTableType` action and its reader `fetchTables` (apps/web/lib/seating.ts).

BEGIN;

ALTER TABLE public.event_tables
  ADD COLUMN IF NOT EXISTS serpentine_sides TEXT NOT NULL DEFAULT 'one';

ALTER TABLE public.event_tables DROP CONSTRAINT IF EXISTS event_tables_serpentine_sides_check;
ALTER TABLE public.event_tables
  ADD CONSTRAINT event_tables_serpentine_sides_check CHECK (serpentine_sides IN ('one', 'both'));

COMMENT ON COLUMN public.event_tables.serpentine_sides IS
  'Serpentine pieces only: ''one'' = 5 chairs a piece on the outer arc, facing the room (the default, the shipped look); ''both'' = face to face, 5 outside + 1 inside a piece. Every piece of one serpentine carries the same value. Written by the seat plan''s updateTableType action.';

COMMIT;
