## 2026-12-13 · feat(phase 8 · host 1): Invite your guests on the one QR card; the join link has one builder

Phase 8 · Host 1, the part that waited on Build F's files. The controller confirmed on 13 Dec that no open PR touches them. Board: `build-sessions/phase8-layouts-2026-12-08/layout-qr-share-card.html`, question 45.

- **Invite your guests** shows its code on `QrCard`, which adds Share and the full-screen plate. The link still reads under it, and the group-chat message and Regenerate (with its confirm) stay below.
- **`QrCard` gains `styled`** for a guest's styled code: no "S" painted over the event's own mark, and the plate is the round-capable `qr-slot`.
- **One join-link builder:** the guest list's `fetchJoinUrl` and Invite's panel now build the link with `sharedJoinUrl`, like the crew page and its poster. Each page keeps its `/join/<event>?token=` fallback for an event with no address.
- **Removed:** `invite-link.tsx` is gone, with its baseline line.
- **Guards:**
  - `every-qr-carries-the-strip`: the panel's strip is now the card's one mount.
  - `the-join-link-has-one-builder` now covers all four pages and Invite's styled card.

SPEC IMPACT: None
