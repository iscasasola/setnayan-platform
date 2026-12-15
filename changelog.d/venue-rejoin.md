## 2026-12-15 · fix(seat plan): the guests' room lays a joined serpentine where the host's plan does

Follow-up to "the 3D room and the guests' preview put a serpentine's chairs where the 2D plan does". A serpentine laid in one room size comes apart when the room changes size: a spot is saved as a percent of the room, but a piece is its real size in metres. The host's 2D plan, Guests › 3D room and the print lay it welded again (`relayJoinedSets`). The guests' room did not.

- **Guests' 3D room (`/[slug]/venue`, and the 3D room behind "Your seat", the same component):** the published scene's tables now pass through `relaidVenueSceneTables` (`lib/seating-3d.ts`) before the whole-curve chairs. It uses the same call in the same room (`roomBoxM`, with walls when the venue has a size). 1A/1B stand as one curve, every chair stands where the host's plan puts it, and a guest's glowing seat is their seat number's.
- **Guest's 2D seat map (`/[slug]/find-seat` and the hub's "Your table"):** `loadYourSeatPicture` reads each piece's set and turn beside the guest-safe reader and lays the set again (`relaidGuestMapTables`, `lib/your-seat-room.ts`). The set id is never handed to the page. A refused read draws the tables as saved.
- **Not changed:** stored data, the published scene RPC and seat numbers. Nothing is written on the guest side. A plan that needs nothing is drawn as before.
- **Guard:** `lib/the-guests-room-rejoins-a-serpentine.test.ts` stores the pieces apart and checks that the guests' piece spots, chairs and `worldSeatPose` equal the host plan's re-joined ones, for 1A (4 · 5 · 5 · 6), 1B (5 · 5 · 5 · 5) and a one-side S. It fails on main.
- **Shots:** `build-sessions/2026-12-15-venue-rejoin/`.

SPEC IMPACT: None. Only where the guests' room and seat map draw an existing joined serpentine that was saved apart changes.
