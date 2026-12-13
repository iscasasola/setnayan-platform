## 2026-12-08 · feat(papic): record a shot when it lands (app 1.1, PR 2)

The server half of Papic background sending. A camera can hand its bytes to the phone's own uploader and walk away. The shot is recorded when its file is in R2, not when the page answers. No shipped build announces the token, so today's apps keep the old path. The token is a user-agent, though, which any client can send, so every stage is held to the phone's own rules (below).

- **`stage`, a fourth op on each capture route** (guest, supplier, seat). It runs only for a user-agent carrying `SetnayanBackgroundSend/1` (`lib/papic-upload/background-send.ts`). Without the token `stage` is an unknown op, as before.
  - It signs the phase's pieces through the lane's own `sign`, with a longer PUT life for the app lane only (`APP_BACKGROUND_PUT_TTL_SECONDS`). The web keeps `CAPTURE_PUT_TTL_SECONDS`.
  - It writes one row to the new `papic_pending_records` and answers a one-time landing token. Only the token's sha256 is stored.
- **`POST /api/papic/landed`, cookie-less.** It takes the token, claims it once (an atomic `token_used_at IS NULL` compare-and-set), checks each piece is in R2, and records through the lane's ONE record function.
  - A second use answers `spent` and records nothing.
  - A refusal (credits, window, put away) deletes the pending rows, handing the shot back to the phone's own record.
- **One record function per lane, shared, never copied.** Each route's body moved unchanged into `lib/papic-upload/{guest,vendor,seat}-lane.server.ts`. The route and the landed path both call it, so the screen still runs before promotion.
  - The supplier lane restates its insert policy on the service role for a landed shot (owner or owner/admin member, booked).
  - The seat lane reads its claimer from an AsyncLocalStorage context only the landed path sets (`lib/papic-landed-claimer.server.ts`). `recordSeatCapture` takes no new argument.
- **One claim per phase** (`lib/papic-upload/staged-claim.ts`). The phone's own `record`, the ping and the sweep all take the same compare-and-set lease on the staged row before recording. Two of them never record one shot at once, so a seat shot is never charged twice. A phone that finds the lease taken hears `record_busy` and retries.
  - A lease is never cleared to null. Giving it back expires it, and only where it is still the holder's own (`tried_at = leasedAt`): the phase is free at once, so a ping is not stuck behind it, and it goes to the back of the sweep.
  - A re-stage never writes `tried_at` or `recorded_at`.
  - Only the holder whose lease is still the row's marks the phase recorded.
  - A holder calls the lane's record only while its lease has at least 20 s left (`PENDING_RECORD_MIN_LEASE_LEFT_MS`); otherwise it gives the lease back and records nothing. Each R2 HEAD a landing asks has a hard 10 s ceiling (`r2Head`'s new optional `timeoutMs`), so the sweep, which runs in the admin layout's `after()`, cannot record on a lease that ran out while it waited.
  - The four routes that can hold a lease end before it runs out (`maxDuration` 60 s, under the 2-minute lease).
- **A guest's pass is asked again when the shot lands.** The stage keeps a sha-256 of the pass's QR token. A pass the couple rotated or removed records nothing (`landedPassStillCurrent`, the same rule `readGuestSession` applies).
- **A phase the phone already recorded is marked recorded**, asked of the lane's row before R2, so it never blocks the phases behind it.
- **The sweep's job 0** (`runPapicUploadSweep`) records staged rows whose file landed and forgets the expired ones. It takes never-tried rows first, then the longest since a try. A row that never lands keeps the time of its last try, so it rotates to the back instead of starving newer ones. `SETTLED_FORGET_AFTER_MS` now follows the app's PUT life.
- **Data export:** `papic_pending_records` is decided as excluded in `lib/export-completeness.ts`, with the reason. It is a hand-off note, not the shot: its copy of the record body (`face_vectors`, `geo`, `captured_at_ms`) is recorded in, and exported from, the capture tables. An unrecorded note is forgotten 13 h after it is staged, a recorded one a day after it is recorded.
- **Ugat:** a `TYPE-PAPIC-PENDING` node; its writer is `stage.server.ts`, its readers `landed.server.ts` and the Ugat console count.
- **Guards:** `lib/papic-upload/a-shot-records-when-it-lands.test.ts` holds eight promises: no token no stage, a token works once, the web lane is unchanged, the record function is shared, one claim, the pass asked again, a recorded phase never blocks, and the sweep rotates. `tests/db/papic-a-staged-shot-lands-once.db.test.ts` holds the table, the claim and the sweep order against the replayed schema. Route-reading guards now read the route and its lane together (`capture-route-source.test-helper.ts`).

SPEC IMPACT: None. Implements the approved plan (PLAN § 2 and § 9.1b, branch `claude/apple-next-version-plan-d7d274`) under the owner's advance migration GO of 8 Dec 2026 (one new table, nothing existing touched).
