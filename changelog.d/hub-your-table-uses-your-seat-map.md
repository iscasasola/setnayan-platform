## 2026-12-05 · feat(hub): the event hub's "Your table" draws the Your seat map — its walk and the 3D room

Owner, 5 Dec 2026, shown the hub's printed seat-plan picture: "Yes, use it".

- `lib/your-seat-picture.server.ts` (`loadYourSeatPicture`) — ONE reader for the guest's seat picture: guest-safe tables under their shown names, the entrance, the room's real shape and stage, the couple's seat-view choice, the booths. "Your seat" (`find-seat/page.tsx`) now reads through it; the hub's loader reads it beside the printed plan (a refused read keeps the plan).
- `YourSeatBlock` (map style): couple's Both with the 3D room open → `YourSeatRoom` (2D | 3D switch, the walk, the chase view); 2D only → the map with the walk; 3D only or nothing read → the printed plan as before. Table-number and Place-card styles unchanged. The room's address is given only behind its door's rule (seating on + seats shown).
- **The 3D camera moves with the avatar** (owner, 5 Dec 2026: "the camera must move with the avatar"): `ChaseCam` follows EVERY walk — door to chair, a tap on the floor, "Back to my seat" — and no touch stops it (a finger scrolling the page used to end the chase for good). Standing still or seated, the guest may drag to look around; the next step takes the view back. Tighter follow (≈ 0.2 s behind, was ≈ 0.5 s).
- **The landing clears the entrance arch:** at the door the view starts at 3.8 m, above the arch and its flowers (≈ 3.3 m), and comes down to the shoulder (2.4 m) over the first 3.5 m — the live walk landed inside the arch's balloons for its first two seconds.
- **The YOU pin never covers another table's name** (owner, 5 Dec 2026: "Yes, fix it" — on the live map it sat on "Sweetheart"): `youPinSide` puts it above the guest's table when that is clear, else right, left, below. A short table's name wraps ("Sweet-heart") instead of being cut to "Sweetl".
- Guards moved with the code: `table-names-have-one-reader`, `a-guest-sees-their-seat-the-hosts-way`, `your-seat-grows-into-the-room` (new test 9).

SPEC IMPACT: DECISION_LOG row 2026-12-05 (b84cfafd) — reverses the 2026-10-01 step-2 build that drew `seatPlanPreviewSvg` in this block.
