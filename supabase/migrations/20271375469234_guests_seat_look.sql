-- guests.seat_look — the look a guest picks for their seat in the 3D room
-- (seat plan step E, the Carmina room; approved drawing v8,
-- specs prototypes/carmina_seat_plan_3d_2026-12-02/index.html, the look sheet).
--
-- WHAT IT HOLDS. One small object, the guest's own pick, as
-- `seatLookToStored` (apps/web/lib/seat-plan-look.ts) writes it:
--   { "outfit": "<bake key>", "colour": "#RRGGBB",
--     "skin": { "u": "Warm|Neutral|Cool|Olive", "d": 0..9 } | null,
--     "hair": "<name>", "bangs": "<name>" }
-- NULL means the guest has not picked: the room draws their role's default
-- outfit from the couple's dress code (`defaultSeatLook`). A stored pick the
-- dress code no longer allows is narrowed back on read (`sanitizeSeatLook`), so
-- the room never draws a look outside the code and never trusts the row's shape.
--
-- WHO WRITES IT. Only the guest, from their Event Hub link (no login), through
-- the same server action and token check as their RSVP (app/[slug]/actions.ts);
-- the server's admin client writes the row, as it does the RSVP. No new policy:
-- the column lives under guests' existing RLS. The 3D room only reads it.
--
-- WHO READS IT. The seat plan's 3D room (seating-room.tsx → CarminaRoom) and
-- the guest's own look sheet. Writer and reader ship in the step E PR once this
-- column has the owner's GO.
--
-- SIZE. A pick is well under 200 bytes; the check stops anything that is not
-- an object or is unreasonably large. Idempotent: safe to re-apply.

ALTER TABLE public.guests ADD COLUMN IF NOT EXISTS seat_look jsonb;

ALTER TABLE public.guests DROP CONSTRAINT IF EXISTS guests_seat_look_is_a_small_object;
ALTER TABLE public.guests ADD CONSTRAINT guests_seat_look_is_a_small_object
  CHECK (seat_look IS NULL OR (jsonb_typeof(seat_look) = 'object' AND pg_column_size(seat_look) <= 1024));

COMMENT ON COLUMN public.guests.seat_look IS
  'The guest''s own look for their seat in the 3D room (seat plan step E): {outfit, colour, skin {u,d}|null, hair, bangs}. NULL = not picked: the role''s default from the dress code. Written only by the guest from their Event Hub link; read by the 3D room.';
