## 2026-12-05 · feat(seat): both views walk the guest to their seat; the 3D view follows from behind them at the door

Owner, 5 Dec 2026: "they should both animate going to the seat" · "it needs to be in the perspective like the GTA6. so they see on the correct perspective where to go from the entrance".

- **2D** (`wayfinding-map.tsx` → `PathWalker`): a dot leaves the entrance and follows the dotted path to the guest's table (0.45 s pause, 2.6 s ease-in-out, fades into the YOU pin). On the hub's "Your seat" it walks on arrival and again each time the map is back after 3D; the seat pass's two maps walk once. Reduced motion draws no dot. The path is memoised so a re-render never restarts it.
- **3D** (`guest-venue-3d.tsx` → `ChaseCam`): on "Your seat" the glide now lands behind the guest standing at the door, a little above their shoulder, looking into the room (`RoomGlide` takes a `restTarget`); the camera then follows them to their chair, turning with each step, held inside the walls. A drag hands the view back to look-around at once; sitting down hands it back after 1.6 s. "Back to my seat" replays the door-to-chair walk. `/venue` and reduced motion are unchanged. Look-around may now come to 2 m (was 6) on "Your seat", so it does not jump back out.

SPEC IMPACT: MOTION_STANDARD — the 2D map walk is a named JS-driven exception like the seat glide (2.6 s path walk); recorded beside the glide's exception (specs a28b1fbd).
