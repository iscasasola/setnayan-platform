## 2026-12-01 · fix(papic): a send that stops says so; the seat camera shows its challenges and says "closed" before the first shot

Live fault, 1 Dec 2026, ~03:28 UTC. The owner opened his own seat camera for his wedding (`/papic/seat/<token>`, event `cale-ice`), took one photo, and the chip read "Sending 1 of 1" for good. No challenge showed.

- **Why it never sent:**
  - Nothing reached the server. The seat had no new `papic_photos` row (its last was 22 Nov). Since the seat moved onto the one camera (22 Nov), the only seat shots that landed were on a `mode_b` event.
  - `papic_upload_intents` cannot show a seat shot, because the seat lane writes none.
  - Before its first request, a seat shot on a `mode_a` event waited on the on-device face pass. After it came the R2 PUT and the lane calls.
  - None of those three waits had an end: `putTimeoutMs` was written but never passed. A shot stuck "in progress" showed "Sending".
- **Fix: every wait now has an end** (`lib/papic-upload/replayer.ts`):
  - face pass: `FACE_PASS_BUDGET_MS` (a missed tag, never a held shot);
  - small copies and poster: `PIECES_BUDGET_MS`;
  - clip web copy: `CLIP_WEB_BUDGET_MS`;
  - lane calls: `LANE_CALL_BUDGET_MS`;
  - the PUT: aborted at `putTimeoutMs`, with its signal passed.
- **Fix: the chip only says "Sending" while something is moving** (`lib/papic-upload/schedule.ts`):
  - `stuckReason` checks for a shot that waited `STUCK_AFTER_MS` with nothing in flight, failing sends, or another tab holding the send.
  - When one is found, the chip reads "Not sent · N on this phone". Its ⓘ gives the reason in plain words (`stuckWords`), and it has a **Try again** button.
  - Try again takes the send from another tab: Web Locks `steal` in `lib/papic-upload/browser.ts`. The chip re-reads itself every few seconds while shots wait.
- **Why no challenge showed:** the code, not a setting. The event has 26 live challenges and a board. The one camera turned challenges off on a seat (`off: !!seat`), because the board is read from a guest session.
  - Now `fetchSeatChallenges` (`lib/papic-games.ts`) reads a seat's board. A seat handed to a guest uses the guest reader. Any other seat gets the event's live general board, in the event's own words.
  - The seat page hands this board to the camera, which draws the same pill. On a seat the challenges are prompts for the next shot: a seat's photos are not guest captures, so nothing is completed.
- **Closed before the first shot:**
  - A seat camera outside its window (`captureWindowState`) or on a put-away event now shows a closed door (`SeatCameraClosed`, `seatGateWords`) instead of a shutter.
  - These are the same rules `recordSeatCapture` enforces at the shutter.
- **Guards:**
  - `lib/papic-upload/a-send-that-stops-says-so.test.ts`
  - `app/papic/seat-camera-shows-challenges.test.ts`
  - Two existing camera tests were updated: a seat now shows challenges.
- **Lab:** `/dev/papic-camera-lab?lane=seat&challenges=1` · `?lane=seat-closed&gate=not_started|closed|put_away`.

SPEC IMPACT: Minor. A seat camera now shows its event's challenges as prompts. This reverses the 22 Nov one-camera note "Challenges are a guest's game". There is no change to points, completion or pricing.
