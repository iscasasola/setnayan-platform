## 2026-12-12 · test(guest hub speed): depth counts causes, not the clock

`lib/guest-hub-speed.test.ts` failed on PRs that did not touch the guest pages (#8974: findSeatStranger 7 deep; #8933: hub and Me 9 deep), then passed on a re-run. The harness counted a request's depth as `returned + 1` off one global counter, so on a loaded runner a request that really runs beside a sibling, sent just after the sibling's timer fired, counted one level deeper.

- `lib/guest-hub-speed.harness.ts` now follows the real chain: through `node:async_hooks`, every promise, timer and reaction knows the deepest response that caused it (made by, chained from, resolved by), and `Promise.all` / `allSettled` learn every input's depth. Each view starts from a context that has waited on nothing.
- Same numbers as before when nothing is loaded (redeem 4, find-seat 8, stranger 6, hub 8, Me 8, guest context 5; same call counts and fingerprints). Under stress (8 copies on one core, 0–20 ms random latency per request) every run reports the same. The old harness, given 0–6 ms random latency, reproduced the CI failures (stranger 7, hub and Me 9, guest context 6).
- New knob `GUEST_HUB_SPEED_JITTER_MS` adds random latency per round trip, to prove the depth ignores timing. The DEPTH caps and fingerprints in the test are unchanged.

SPEC IMPACT: None.
