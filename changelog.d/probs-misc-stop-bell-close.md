## 2026-12-15 · fix(problems): Stop recording, the bell's count, and /open-shop's ✕

Three rows from Admin › App performance › Problems, each marked fixed before and back once.

- **"Stop recording button on /papic/seat/… — no answer".** Stop ends the clip and saves it on the phone; the uploader's lane call (`/api/papic/seat-capture` and the other two lanes) starts within a second, and on a hall's weak signal its slow answer was filed against Stop. Nobody waits on that call: the queue keeps trying and the thumbnail shows how sending goes. A lane call's timeout is no longer filed. Its 5xx still is (`QUEUE_SEND_PATHS`, `lib/telemetry/fault-observer.ts`).
- **The guest sees the 3-second floor.** A Stop pressed before 3 s keeps the clip recording to 3 s (#9083). The timer tag now says "Finishing…", the shutter is named "Finishing the snippet", and it reads as working (`aria-busy`). Reduced motion draws no arc, so these words are its only sign.
- **A working button is not a dead or rage tap.** A press on a button marked `aria-busy="true"` already got its answer, so the observer skips it.
- **"Unread notifications badge button — failed".** The bell asks for its count when a phone wakes, before the phone's line is back. That is the same no-answer read the envelope fixed in November. The bell now goes through `readEnvelopeCount`: it waits for the line, asks once more, and the row says why (`readUnreadNotificationCount` takes `onFail`).
- **"Close button on /open-shop — tapped again and again".** ✕ stepped back once. After a refused form, which is its own /open-shop entry, one step landed on another /open-shop entry. The layer stayed up with its close already played, and ✕ then did nothing. Now ✕ steps back past every /open-shop entry (`stepOutOfOpenShop`), and goes Home when there is nowhere to go back to. While it leaves, ✕ says "Closing…" (`RiseScreen` `closing`).
- **Guards:**
  - `lib/telemetry/a-shot-on-its-way-up-is-not-a-press.test.ts`
  - `app/papic/guest/an-early-stop-says-it-is-finishing.test.ts`
  - `lib/the-bell-asks-again-when-the-line-returns.test.ts`
  - `app/open-shop/the-close-leaves-the-door.test.ts`

SPEC IMPACT: None. These are fixes and detector misfires. No new behaviour was ruled.
