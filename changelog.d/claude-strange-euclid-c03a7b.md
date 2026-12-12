## 2026-12-09 · fix(dashboard): the app stops freezing — no screen recorder in the browser

The owner, 9 Dec: "there are parts when the app just stops responding … it just froze while browsing events dashboard."

- **The cause:** Sentry Session Replay ran on every signed-in screen in buffer mode (`replaysOnErrorSampleRate: 1.0`).
  - It recorded every DOM change all the time.
  - Every 60 s it re-serialised the whole page (every node and every stylesheet). It did this synchronously, inside the next change it saw, which is the person's next tap.
- **Measured on the live event Guests page** (shipped build, Mac; a phone is about 4–5× slower):

  | Case | Recorder on | Recorder off |
  |---|---|---|
  | One change, minute snapshot due (5 guests) | 825 ms | 7.5 ms |
  | One change, minute snapshot due (305 rows) | 924 ms | 1.4 ms |
  | Drawing 300 guest rows | 110 ms | 0.7–2 ms (one first draw: 30 ms) |
  | Drawing 300 guest rows, snapshot due | 741 ms | (no snapshot) |

- **Real users showed the same thing** (`app_load_timings`, 3 days):
  - Guests page, desktop: the slowest tap took 1–4.3 s on 14 loads.
  - Phones opening an event: main-thread tasks of 0.7–0.9 s.
- **The fix:**
  - `app/_components/deferred-observability.tsx` no longer adds the replay integration or replay sampling. Error reporting is unchanged.
  - Removed: `lib/telemetry/sentry-replay.ts`, `lib/telemetry/replay-scope.ts` and its test.
  - The Sentry subprocessor line now says "stack traces" only.
- **New guard:** `lib/telemetry/the-app-records-no-session-replay.test.ts`. It fails if any shipped source turns a recorder on (a replay integration, replay sampling, or a Sentry import that names one). Its probe flags the old shape.
- No migration. No new server action.

SPEC IMPACT: Reverses the owner's 23 Oct 2026 rule "keep replay on signed-in screens" (error reporting everywhere is kept). It matches the house observability rule "session recordings disabled" (0035). The privacy page and `docs/privacy/npc-registration.md` still mention an on-error screen replay. That is now an over-disclosure; the wording is the owner's call.
