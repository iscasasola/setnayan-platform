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

### Same PR · signed-in guests customize their avatar (owner, 4 Dec: "signed in guests get to customize their avatar. Not signed in just gets their default avatar")

- **A door on the seat page.** "Make your avatar" sits under the room for a guest signed in to the event, while guest avatars are on. The switch had replaced "Walk the room in 3D", which was the seat page's only way to the maker. A visitor who is not signed in never sees it and keeps the default figure.
- **Signed in means either way in.** The avatar maker and its save and reset now ask `readGuestSessionForEvent`, the resolver the reply's save uses: this event's pass, or an account bound to a seat here. Before, only the pass cookie counted, so a guest signed in with their account was sent away. A pass kept in the pass book for another event was also missed.
- Held by test 5 in `lib/your-seat-grows-into-the-room.test.ts` (sabotage: the save back on the cookie alone turns it red).
