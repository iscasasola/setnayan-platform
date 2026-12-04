## 2026-12-02 · perf(memories): the photo grid paints first; every read starts together

Owner: *"memories loading time so long. it should be memories for that event only."* Memories already WAS this event's
gallery (one `readEventMemories` read for Papic, guest captures, supplier shots, Challenges, Event Hub and Your uploads).
The slowness was the page's own waiting: every read sat in a queue, and the whole page waited for the slowest card.

- `lib/papic-gallery.ts` — the hidden-suppliers and tags reads join the first Promise.all; the shop names run beside
  the seat → name chain. 6 serial round trips → 3.
- `lib/event-memories.server.ts` — the challenges' supplier names are chained onto the challenge read inside the one
  Promise.all, and that read now also says `event_id = this event`.
- `app/dashboard/[eventId]/memories/page.tsx` — the album read, the ⚙ role read, the camera chain (mint → camera →
  pot), the keepsake reads and the Papic card reads all start together. The Papic card, the keepsake row and the
  uploader are streamed in behind their own `<Suspense>` (`PapicCardRead`, `KeepsakeRowRead`, `HostAddToLibrary`), so
  the grid no longer waits for them. Same calls, same arguments, same honesty guards (`memoriesUnreadable`,
  `refused.*`, the coordinator's `HostsKeepThis` still returns before any frame is read).
- Guards updated on purpose (same rule, not weakened): `lib/memories-rules.test.ts`,
  `lib/the-uploads-camera-has-no-back-door.test.ts`.

SPEC IMPACT: None — a speed fix on the approved Memories redesign (20 Nov); nothing drawn changes.
