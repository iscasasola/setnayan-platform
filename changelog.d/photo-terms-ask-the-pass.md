## 2026-12-25 · fix(papic): photo terms are accepted on the server

- A guest accepts the photo terms from the guest camera as before. The date is written by the server, after it has checked that guest's own pass.
- The date belongs to the guest: other edits to a guest leave it alone.
- New database test covers the camera's path, a second guest on the same event, and a host's ordinary edits.
- Migration `20271398161023`. The app works the same before and after it.

SPEC IMPACT: None.
