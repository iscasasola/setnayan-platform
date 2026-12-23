## 2026-12-23 · fix(post-event): the story says only what happened

Five untruths found on the first real wedding's Post Event page.

- **Suppliers:** "The team" and the supplier count credit only booked suppliers (`isBookedStatus`, or a recorded payment to a hand-added one). Suppliers still being considered are no longer named.
- **Replay:** only a finished broadcast that started on the event's own days is offered. A rehearsal is never the replay.
- **Photos:** the Captures tab points to Memory lane when the day's photos are there, instead of "Nothing was shot".
- **Memory lane:** a guest's video no longer draws as a broken picture. Memory lane is photos only; `wall_ingest` files every guest capture as a photo, so the tile reader refuses video files.
- **City:** one `cityFromAddress` replaces four copies that printed "1105 Metro Manila" for Quezon City (story cover, Real Stories, supplier recaps, storytellers).

SPEC IMPACT: None. Each brings the page back to a rule already recorded.
