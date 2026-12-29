## 2026-12-29 · test(load): a rush test for guests who all reply, or all send photos, at once

- `scripts/load-test-rsvp-papic.mjs`: sends many replies or photos together against a LOCAL build, then compares what was sent with what was stored (nothing lost, nothing stored twice).
- `scripts/event-day-lab-stub.mjs --rush 1`: the stand-in keeps what guests write, with a limited connection pool. Without `--rush` it behaves as before.
- `scripts/lab-only-network.cjs`: the server under test cannot reach anything outside the computer.
- Guard: `lib/the-rush-test-stays-on-this-computer.test.ts`.

SPEC IMPACT: None (test tooling only; no app code changes).
