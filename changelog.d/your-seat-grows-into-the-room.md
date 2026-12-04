## 2026-12-04 · feat(event hub): a guest's "Your seat" map grows into the 3D room, in place

Owner, 4 Dec, on the drawing "Your seat, 2D and 3D": "The seat plan is where am i seated and they can browse on the 3d room" · "Ok build it".

- **The switch.** When the couple's setting is **Both** and the event has a 3D room, a 2D | 3D switch sits over the guest's map. It replaces the quiet "Walk the room in 3D" link, which left the page. The "2D map" and "3D walk" settings are unchanged.
- **The glide.** 3D loads the guest's own room on the first tap: `GuestVenue3D`, the /venue walk, from `/api/venue-scene` with their key, so the same privacy holds (anonymised strangers, their own table named). The room is laid over the map, and the couple's seat-plan glide grows it out of the map: the camera starts straight down on the map and pulls out while the room, then the tables, then the guests rise. 2D folds it back down. Reduced motion is a cut.
- **Browse.** They drag to turn the room. Once they have, **Back to my seat** glides the view back. Their figure walks from the door to their seat, as on /venue.
- **The true map.** For the glide to land, the map draws the room in its real proportions with the stage where it stands. These come from `event_floor_plan`, the row the 3D room is built from. Every other map keeps its 4:3 picture.
- **One glide.** `Rise` and `RoomGlide` moved from `seating-lab-3d.tsx` to `app/_components/plan3d/room-glide.tsx`, shared by both rooms. The seat plan's behaviour is unchanged; its rest view is passed in.
- Embedded, the room stops drawing while folded away, and drops the walk's caption (the page already says the table).

Held by `lib/your-seat-grows-into-the-room.test.ts` (sabotage: the old link restored, the room box removed, a hidden room drawing — each red). `the-room-glides-between-2d-and-3d.test.ts` now reads the shared glide.

SPEC IMPACT: None in the spec files. The approved drawing is the claude.ai artifact "Guest Seat 3D" (4 Dec).
