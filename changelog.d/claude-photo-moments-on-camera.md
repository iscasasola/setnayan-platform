## 2026-12-24 · feat(papic): the hosts' photo moments are back, on the guest camera

The day template (approved 8 Dec 2026) took Photo moments off the Live page because it belongs to the camera, but the camera half was never built, so on the day no guest could read "phones down for the vows". The guest camera and the seat cameras now carry one small "Photo moments" door over the picture; it opens the hosts' list with each moment's time, note and rule.

- **Shown** on the event's day stage only, when the hosts set moments and "What guests see" shows the scene there. None set, hidden, or a failed read: no door, and the camera opens as before.
- **One overlay on the first frame** (13 Dec ruling): the door waits for the face chip and steps aside while recording, tagging or during an open challenge.
- **Not built from the drawing:** "2 of 6 done". That count is Challenges'; nothing records a photo moment as done.
- `lib/camera-photo-moments.server.ts` (+ test) · `camera-photo-moments.tsx` · the rule badge moved to its own file, unchanged · `eventStageOf` taken out of `hiddenPartDoors`, unchanged · `/dev/papic-camera-lab?moments=1`.

SPEC IMPACT: None. Builds the approved day template PLAN section 6.
