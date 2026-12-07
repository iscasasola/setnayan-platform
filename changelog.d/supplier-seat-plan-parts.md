## 2026-12-08 · feat(supplier seat plan): the supplier's read-only seat plan draws the venue parts and the foyer

The drawing `seat_plan_venue_parts_2026-12-05` gave the couple's plan six venue parts: hall sections, doors, standing
tables, a round or raised dance floor, tunnels and the truss. Of the hall sections it says they are "Drawn in 2D, 3D,
the guest’s map and the A3 print". The couple's plan, the 3D room, the guest's map and the A3 print draw them. The
supplier's read-only seat plan (`/vendor-dashboard/clients/[eventId]/seat-plan`) drew none of them. A booked caterer saw
one Entrance and one Service pill, a rectangle where the couple drew a round raised dance floor, and a map framed on the
hall alone. Everything below the hall's front wall was cut off: the foyer, every booth in it, and the caterer's own
spot, which the note above the map still named.

- 🏛 **The parts are drawn as the hosts draw them.** The map now shows each section's name over its stretch of the hall
  and a line at each divider (dashed when open), every saved door on its wall at its width (Main in the accent,
  Service in ink, each with its mark), the tunnel's two side walls, roof line and a rib every metre, with its size
  ("3.5 × 4.5 m") as a second line under its name once the walk can hold it, the standing tables, coffee tables and
  chairs at their own sizes, the truss as a frame overhead, a round dance floor as a circle across its shorter side,
  and each booth at its own size and shape under its pin. The dance floor's words fit the floor as the hosts' plan
  words it: "Dance" on a phone's small floor, "Dance floor" and "Raised 0.3 m" once it is 96 px wide.
- 🚪 **Every door stays in sight.** The doors are drawn over the other suppliers' booth pins, as the hosts' plan keeps
  its doors on top; only the supplier's own pin is above them. On Cale-Ice the "LED wall" pin had hidden the Q2
  Service door at desktop width, and at phone width all three Service doors were under booth pins.
- 🗺 **The map holds the hall and the foyer.** It is framed on the hall, the cocktail room and every booth and part
  outside the hall, the way the A3 print grows its page and the supplier's cocktail editor (#8856) frames its canvas.
  The engine's poster fills the hall's own box on that frame. A door (its mark and its bar) or a pin on the map's
  outer edge is held just inside it, so it is never cut in half, and near a side a pin's name hangs inward, as the
  guest's map hangs a stall's. A table a free board left past the walls is inside the frame too (the A3 grows for it
  the same way), and the poster draws it there instead of cutting it at the hall's box.
- 🔁 **One reader, one drawing.** The parts come through the A3 print's and the 3D room's reader (`savedVenueParts`)
  and the engine's geometry (`tunnelRect`, `sectionBounds`, `danceRaiseOf`). The frame, the doors, the pieces and the
  booth footprints are the supplier foyer's own (`lib/supplier-cocktail-room.ts`). Its door drawing is now one
  exported helper, `doorsDrawnOf`, shared by both supplier maps. A plan that saved its doors draws them from the list,
  so the older Entrance and Service are not drawn a second time on top. The reader is `supplierMapOf` in
  `lib/supplier-seat-plan.ts`.
- 🗄 **Migration `20271381303764_supplier_seat_plan_sends_the_venue_parts`** replaces `get_vendor_seat_plan`. It also
  sends `doors`, `tunnels`, `hall_sections`, `standing` (the free-standing pieces with their kind, under the same key
  `get_vendor_cocktail_editor` uses), `trusses`, the dance floor's `shape` / `raised` / `height_m`, and each booth's
  `shape` / `width_m` / `length_m`, and the old Entrance's `kind` / `depth_m` / `width_m` and the old Service door's
  `width_m` (so a plan that saved parts but never a door or tunnel list draws its Walk-through as a tunnel and its
  doors at their own widths, as the hosts' plan does). It adds layout only and names no guest. Every gate is
  unchanged, byte for byte: the fee gate, `not_a_vendor`, `not_booked`, `category_not_floor`, `not_published` through
  `guests_may_see_seats`, the dietary list and the "not counted for" exclusions. Grants are unchanged.
- ↩ **An older read draws as before.** A read without the new fields, or a plan that never saved a part, draws no
  part, keeps its Entrance and Service pills, draws a flat rectangular dance floor and shows each booth as its pin
  alone.
- Guards: `lib/the-supplier-seat-plan-draws-the-venue-parts.test.ts` checks the Cale-Ice plan as the RPC sends it: the
  frame, all 12 doors, the tunnel, the 11 standing tables, the truss, the sections, the round raised floor, the booth
  footprints and an older read. It also renders the page and counts every part, and holds each review fix: the doors
  over the other pins, the dance floor's fitted words, the tunnel's ribs and size, a pin's name hanging inward, a free
  board's far tables in the frame, and the old Walk-through and door widths.
  `tests/db/the-supplier-seat-plan-draws-the-venue-parts.db.test.ts` runs against the replayed migrations: the parts
  arrive, an unsaved plan sends NULL, the keys are layout only with no guest name, the old Entrance's kind, depth and
  widths arrive and the supplier's reader draws them, and not_booked, category_not_floor and not_published still
  refuse. `the-supplier-seat-plan-is-the-hosts-drawing.test.ts` adds the frame and the parts. The standing-tables
  guard allows the new reader, which draws the pieces and never counts them.

SPEC IMPACT: None. This builds the approved drawing `seat_plan_venue_parts_2026-12-05` on the supplier's read-only seat
plan, a surface that drawing's parts had not reached. No decision changed.
