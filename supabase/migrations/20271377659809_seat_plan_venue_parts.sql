-- seat_plan_venue_parts
-- Created via `pnpm migration:new`. Prefix auto-allocated to sort AFTER every existing migration.
-- KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied): ADD COLUMN IF NOT EXISTS · each CHECK is dropped and
-- re-added by name.
--
-- ── WHY (owner, 5 Dec 2026, "Yes, approve") ─────────────────────────────────────────────────────────────────────
-- The approved drawing `prototypes/seat_plan_venue_parts_2026-12-05/index.html` (DECISION_LOG 2026-12-05 "SIX VENUE
-- PARTS IN THE SEAT PLAN'S ROOM STEP", from the Cale-Ice venue plan). Each of the six parts needs saved fields:
--
--   (1) HALL SECTIONS   event_floor_plan.hall_sections   {dividers:[{id,at,open}], names:[…]} — `at` is percent across
--                       the hall, left to right; names has one more entry than dividers. NULL = one hall, no names.
--   (2) DOORS           event_floor_plan.doors           [{id,kind:'main'|'service',room:'hall'|'second',
--                       wall:'top'|'right'|'bottom'|'left',at,width_m}] — the shared engine's PlanDoor (the same shape
--                       Spaces' vendor_unit_doors is read into), plus which room. NULL = THE PLAN AS IT IS TODAY: the
--                       reader (lib/seat-plan-engine/venue-parts.ts `floorDoorsOf`) builds the first two doors from
--                       entrance_* and service_entrance_*, so no saved plan moves. The editor writes the list, and with
--                       it entrance_* / service_entrance_* from the first Main and first Service door of the hall, so
--                       every reader of the old columns keeps drawing the same doors.
--   (3) STANDING TABLES event_floor_plan.standing_tables [{id,x,y}] — percent of the canvas, like a booth. Never a row
--                       of event_tables: they are never seats, never auto-seated, never on a card, sign or caterer sheet.
--   (4) ROUND SHAPES    event_floor_plan.dance_shape / dance_raised / dance_height_m · event_floor_booths.shape.
--                       A round part keeps one size, "Across": its width (dance_w / width_m) is the diameter.
--   (5) TUNNELS         event_floor_plan.tunnels         [{id,door_id,side:'in'|'out',width_m,length_m}]. NULL = THE
--                       PLAN AS IT IS TODAY: an Entrance with entrance_kind = 'tunnel' reads as one tunnel of the same
--                       depth on the same door (`floorTunnelsOf`). entrance_kind / entrance_depth_m stay, written from
--                       the tunnel on the first Main door, for the readers of the old columns.
--   (6) TRUSS           event_floor_plan.trusses         [{id,x,y,width_m,length_m,from:'standard'|'stylist'}] —
--                       overhead; never blocks a table. `from` = who set the size (the stylist's sending side is a
--                       later build; until then every truss is 'standard').
--
-- Lists are JSONB on the plan's own row (the speakers_* / cocktail_* precedent of "parts of the one floor plan"),
-- so the existing row policies of event_floor_plan and event_floor_booths cover every column added here: no new
-- table, no new function, no new policy, no grant change. The CHECKs only refuse nonsense; the editor's rules
-- (lib/seat-plan-engine/venue-parts.ts) hold the real limits.

BEGIN;

ALTER TABLE public.event_floor_plan
  ADD COLUMN IF NOT EXISTS doors JSONB,
  ADD COLUMN IF NOT EXISTS hall_sections JSONB,
  ADD COLUMN IF NOT EXISTS standing_tables JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS tunnels JSONB,
  ADD COLUMN IF NOT EXISTS trusses JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS dance_shape TEXT NOT NULL DEFAULT 'rect',
  ADD COLUMN IF NOT EXISTS dance_raised BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS dance_height_m NUMERIC;

ALTER TABLE public.event_floor_plan DROP CONSTRAINT IF EXISTS event_floor_plan_venue_parts_check;
ALTER TABLE public.event_floor_plan
  ADD CONSTRAINT event_floor_plan_venue_parts_check
  CHECK (
    (doors IS NULL OR (jsonb_typeof(doors) = 'array' AND jsonb_array_length(doors) <= 40))
    AND (hall_sections IS NULL OR jsonb_typeof(hall_sections) = 'object')
    AND (jsonb_typeof(standing_tables) = 'array' AND jsonb_array_length(standing_tables) <= 200)
    AND (tunnels IS NULL OR (jsonb_typeof(tunnels) = 'array' AND jsonb_array_length(tunnels) <= 40))
    AND (jsonb_typeof(trusses) = 'array' AND jsonb_array_length(trusses) <= 20)
    AND dance_shape IN ('rect', 'round')
    AND (dance_height_m IS NULL OR dance_height_m BETWEEN 0.1 AND 1)
  );

COMMENT ON COLUMN public.event_floor_plan.doors IS
  'Seat plan doors (5 Dec 2026): [{id,kind main|service,room hall|second,wall top|right|bottom|left,at %,width_m}]. NULL = read from entrance_* + service_entrance_* (the plan as it was).';
COMMENT ON COLUMN public.event_floor_plan.hall_sections IS
  'Named sections of the one hall: {dividers:[{id,at % left→right,open}],names:[…]} (names = dividers + 1). NULL = one hall.';
COMMENT ON COLUMN public.event_floor_plan.standing_tables IS
  'Standing (cocktail) tables, round 0.8 m, no chairs: [{id,x %,y %}]. Never seats, never auto-seated, no card, sign or meals.';
COMMENT ON COLUMN public.event_floor_plan.tunnels IS
  'Tunnels (covered walks) joined to a Main door: [{id,door_id,side in|out,width_m 1.5–6,length_m ≥2}]. NULL = an entrance_kind tunnel reads as one.';
COMMENT ON COLUMN public.event_floor_plan.trusses IS
  'Truss · ceiling design, overhead and never blocking: [{id,x %,y %,width_m,length_m,from standard|stylist}].';
COMMENT ON COLUMN public.event_floor_plan.dance_shape IS
  'The dance floor''s shape: rect (as before) or round (one size, Across = dance_w).';
COMMENT ON COLUMN public.event_floor_plan.dance_raised IS
  'The dance floor is a raised platform (height dance_height_m).';
COMMENT ON COLUMN public.event_floor_plan.dance_height_m IS
  'A raised dance floor''s height, 0.1–1 m. NULL = not raised or the default height.';

ALTER TABLE public.event_floor_booths
  ADD COLUMN IF NOT EXISTS shape TEXT NOT NULL DEFAULT 'rect';

ALTER TABLE public.event_floor_booths DROP CONSTRAINT IF EXISTS event_floor_booths_shape_check;
ALTER TABLE public.event_floor_booths
  ADD CONSTRAINT event_floor_booths_shape_check CHECK (shape IN ('rect', 'round'));

COMMENT ON COLUMN public.event_floor_booths.shape IS
  'The booth''s shape: rect (as before) or round (one size, Across = width_m).';

COMMIT;
