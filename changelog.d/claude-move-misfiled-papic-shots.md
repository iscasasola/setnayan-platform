## 2026-12-03 · feat(admin): move a seat's misfiled Papic shots to the event they were taken for

The active-pass camera bug (#8709) filed the owner's Kale & Ice shots to Ana & Miguel, under a seat his account holds there. This is the repair for shots already misfiled.

- Migration `20271376112502`: `papic_move_guest_captures`, service_role only. It previews by default and writes nothing. An apply moves the shots plus their own Kwento and wall rows, and rewrites every storage key. It drops what belonged to the old event (tags, story items, chapter links, challenge completions, other guests' Kwento), gives the old event's credits back conservatively, never charges the target, and writes one `admin_audit_log` row. By default it refuses seats held by two different accounts. The guest_id pin on `papic_guest_captures` stays shut for everyone else; the trigger opens one runtime hatch only inside this function.
- `lib/papic-move-guest-captures(.server).ts`: copy every file into the new seat's folder and prove it (same size) → move the rows in one transaction → only then remove the old files. Any refusal removes the copies and changes nothing.
- `/admin/papic-storage` → "Move shots to the right event": "Check what moves" names both seats and events and counts everything; "Move them" asks first.
- Guards: `tests/db/a-misfiled-guest-shot-moves-to-its-event.db.test.ts` (5) and `lib/papic-move-guest-captures.test.ts` (4). Three sabotages all turned them red.

SPEC IMPACT: None (admin repair tool; the "a capture does not move between guests" rule is unchanged for every other writer).
