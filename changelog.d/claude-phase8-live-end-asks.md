## 2026-12-13 · feat(phase 8 · live): ending a live asks once; guests are told it ended

Phase 8, board `build-sessions/phase8-layouts-2026-12-08/layout-lock-card.html` (owner answered all 49, 8 Dec).

- **Question 41:** "End broadcast" asks once before it ends: "End the broadcast? Guests stop watching now. You can go live again later; it starts a new video."
  - It uses one `END_BROADCAST_CONFIRM`, beside `GO_LIVE_CONFIRM`.
  - Every End control a host can press uses it: the control room (`/panood/control/[eventId]`), the setup page's Go live card, and the broadcast console's toggle.
  - This replaces the 5 Nov "ending never asks".
- **Question 42:** a guest with the Event Hub open sees "The live has ended. Thank you for watching." once the broadcast ends. Before, it kept saying to check back later.
- **Question 40** (Alaala's Music Maker chip) was already done on main (#8898).
- **Guard:** `lib/ending-a-live-asks-once.test.ts`, checked by breaking it on purpose. `live-studio-go-live-confirm` stays green.

SPEC IMPACT: None
