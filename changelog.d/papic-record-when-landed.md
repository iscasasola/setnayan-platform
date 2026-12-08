## 2026-12-08 · feat(papic): record a shot when it lands (app 1.1, PR 2, inert on live)

The server half of Papic background sending. A camera can hand its bytes to the phone's own uploader and walk away. The shot is recorded when its file is in R2, not when the page answers. Nothing changes on live: no shipped build announces the token, so nothing is staged.

- **`stage`, a fourth op on each capture route** (guest, supplier, seat). It runs only for a user-agent carrying `SetnayanBackgroundSend/1` (`lib/papic-upload/background-send.ts`). Without the token `stage` is an unknown op, as before.
  - It signs the phase's pieces through the lane's own `sign`, with a longer PUT life for the app lane only (`APP_BACKGROUND_PUT_TTL_SECONDS`). The web keeps `CAPTURE_PUT_TTL_SECONDS`.
  - It writes one row to the new `papic_pending_records` and answers a one-time landing token. Only the token's sha256 is stored.
- **`POST /api/papic/landed`, cookie-less.** It takes the token, claims it once (an atomic `token_used_at IS NULL` compare-and-set), checks each piece is in R2, and records through the lane's ONE record function.
  - A second use answers `token_used` and records nothing.
  - A refusal (credits, window, put away) deletes the pending rows, handing the shot back to the phone's own record.
- **One record function per lane, shared, never copied.** Each route's body moved unchanged into `lib/papic-upload/{guest,vendor,seat}-lane.server.ts`. The route and the landed path both call it, so the screen still runs before promotion.
  - The supplier lane restates its insert policy on the service role for a landed shot (owner or owner/admin member, booked).
  - The seat lane reads its claimer from an AsyncLocalStorage context only the landed path sets (`lib/papic-landed-claimer.server.ts`). `recordSeatCapture` takes no new argument.
- **The sweep's job 0** (`runPapicUploadSweep`) records staged rows whose file landed and forgets the expired ones. `SETTLED_FORGET_AFTER_MS` now follows the app's PUT life.
- **Ugat:** a `TYPE-PAPIC-PENDING` node; its writer is `stage.server.ts`, its readers `landed.server.ts` and the Ugat console count.
- **Guards:** `lib/papic-upload/a-shot-records-when-it-lands.test.ts` holds four promises: inert without the token, a token works once, the web lane is unchanged, and the record function is shared. Route-reading guards now read the route and its lane together (`capture-route-source.test-helper.ts`).

SPEC IMPACT: None. Implements the approved plan (PLAN § 2 and § 9.1b, branch `claude/apple-next-version-plan-d7d274`) under the owner's advance migration GO of 8 Dec 2026 (one new table, nothing existing touched).
