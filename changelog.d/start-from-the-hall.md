## 2026-12-07 · feat(seat plan): Start from this hall — the booked venue's floor plan fills an empty seat plan

Owner: *"a venue can create their floor plan templates, correct? … the vendors could also prefill the seatplan so the
guests can just fill up the chairs?"* → "Yes, build it".

Venues already drew each hall in Shop › Spaces (tables, chairs, room size, doors — the same seat-plan editor), and the
couple's empty floor already drew a "Start from this hall" card, but nothing joined the two: no page handed the hall to
the plan. Now:

- 🏛 **The page finds the hall** (`lib/booked-hall.server.ts`, empty floor only): the hall held for this event in the
  venue's calendar (`vendor_schedule_pool_bookings`); else, when the booked venue drew tables in exactly one hall, that
  one. Two drawn halls and none named for the event → none offered (never a guess). A refused read offers nothing.
- 🪑 **One press brings it in** (`createTable` with `from_hall` — no new server action, the route budget is at its
  ceiling): every table at the venue's spot and turn, the room's size, and every door. Lock-gated; refused (said, not
  thrown) on a floor that already has tables or when the hall cannot be read. Nobody is seated; the couple fills chairs.
- Table types (`lib/seat-plan-engine/hall-to-event.ts`): Round → Round 8/10/12 · Long → Long banquet 6/8/10, or Family
  head 12/14/16 with chairs at the ends or more chairs · Half-moon → Round (no half-moon in the couple's editor). A count
  above a type's most is capped (a round seats 12).
- "Start empty" puts the floor's own two buttons back for that visit.
- Guard: `lib/seat-plan-engine/a-hall-starts-the-floor.test.ts`.

The hall's tables stay supplier rows (RLS: the venue's team): they are read server-side with the service client, only
for the one event the caller already reaches, and only that hall's plan is handed out.

SPEC IMPACT: None — implements the shipped floor-start drawing's "Start from this hall" (owner pick 2, 2026-11-20).
