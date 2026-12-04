## 2026-12-04 · fix(seat plan): after switching 3D → 2D, the address says 2D

Live walk, 4 Dec: the seat plan opened straight into 3D (`?gview=seats&seat=3d`) and switched to 2D still read `seat=3d`, so a reload or a shared link reopened 3D. The cause: the switches wrote the address with `replaceState(window.history.state, …)`. That state carries Next's `__NA` marker, so Next treats the write as its own and does not update its router's URL. Leaving 3D then re-reads the plan (`router.refresh()`), and Next writes back the URL it still holds.

- Every address write on the Guests screen, the seat plan and its 3D room now passes `null`, the pattern Settings and Details already use after the same fault. Next copies its internals across and its router follows the new address.
- Held by `lib/the-seat-view-address-follows-the-view.test.ts` (sabotage: putting the old call back in `leave3d` turns it red). `r4-seats-march-forwards.test.ts` was updated for the new call.

SPEC IMPACT: None.
