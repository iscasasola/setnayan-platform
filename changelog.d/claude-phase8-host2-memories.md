## 2026-12-12 · feat(phase 8 · host 2): Memories' outline, its ⚙ keeps Galleries' three doors, Life-Flash "Show more"

Phase 8 · Host 2, from the board `build-sessions/phase8-layouts-2026-12-08/layout-photo-gallery.html` (owner answered all 49, 8 Dec).

- **Memories' loading** drew list rows where a grid loads. It now draws a grey outline of the page:
  - the Papic block, with "Papic", "credits left" and the button words shown at once;
  - the top row ("All");
  - grey square tiles, edge to edge: 3 across on a phone, 6 from 1024.
- **Question 27:** Galleries' three extra doors are now rows at the end of the Memories ⚙ sheet (hosts only), each shown only when it has something to open:
  - the Live Watch recording, only when the event holds Live Watch, and never in the iPhone app;
  - Photo delivery;
  - Guest Stories.

  Galleries and the ⚙ read the one list, `lib/memories-more-doors.ts`.
- **Question 31:** Life-Flash gets one "Show more" under the cards. It pages through the address (`?more=N`, 48 moments a page), clamped to what exists, so moment 49 can be seen. Only surfaced moments are signed.
- **Question 30 (the originals' months by plan) is held.** The true per-event figure lives only in SQL (`papic_events_past_fullres_clock`). An admin-comped plan keeps the plain 3 months there, but reads as the plan in TypeScript. Reading the months honestly needs a small SQL reader, which is a migration, so the controller decides.
- **Guards:** `lib/memories-more-doors.test.ts` and `app/dashboard/[eventId]/memories/memories-waits-on-its-own-ghost.test.ts`. Both were checked by breaking them on purpose.
- **Lab:** `/dev/home-lab?view=memories-loading`.

SPEC IMPACT: None
