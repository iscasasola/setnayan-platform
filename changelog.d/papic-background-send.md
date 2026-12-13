## 2026-12-08 · feat(app 1.1): Papic sends in the background

PR 3 of app version **1.1 (build 12)**, built to the plan's § 9.1c (specs DECISION_LOG `81c8fee1`; plan on branch
`claude/apple-next-version-plan-d7d274`, `build-sessions/next-app-version-plan-2026-12-08/PLAN.md` § 2.3). Before
this, a Papic shot still on its way up stopped when the person left the app and waited for them to open it again.

- **Native (iOS):** `SetnayanBackgroundSendPlugin.swift` (new).
  - **Level 1:** `beginBackgroundTask` when the app is left while the page still has shots to send.
  - **Level 2:** a background `URLSession`.
    - The page writes each shot phase's bytes into the app's own files in 512 KiB chunks. The plugin refuses any chunk over 1 MiB, so a clip is never one base64 string.
    - iOS then PUTs the files to the presigned URLs the lane's `stage` call signed, even with the app suspended or relaunched.
    - Every phase, the original included, sends on any connection, mobile data too (owner, 9 Dec 2026: "Mobile data too, right away"). One session, `allowsCellularAccess = true`.
  - When every PUT of a phase is in, the plugin sends the `landed` ping (`/api/papic/landed`, no cookie) at once under a short background task. It falls back to the background session only if that ping gets no answer.
  - A small ledger keeps each finished phase until the page reads it on the next open.
  - `AppDelegate` gets `handleEventsForBackgroundURLSession`. `SetnayanBridgeViewController.capacitorDidLoad` registers the plugin.
  - `capacitor.config.ts`: the iOS user-agent gains `SetnayanBackgroundSend/1`. Android's is unchanged.
- **Web (inert without the token):**
  - `lib/papic-upload/native-send.ts` (new) is the page's half of the bridge.
    - It exists only in an iOS build whose user-agent carries `SetnayanBackgroundSend/1` (PR 2's `hasBackgroundSend`).
    - The uploader installs it at start (`browser.ts`).
  - `transport.ts`: the transport may carry `phases` (the background sender).
  - `replayer.ts`: with `phases`, the replayer hands **one job per shot phase** to iOS.
    1. It asks iOS first, so a phase already sent is never staged twice.
    2. It calls `stage` on the shot's lane.
    3. It hands over the PUTs and the landing token.
    - Today's `record` / `attach` still runs afterwards. It is idempotent, so it is the last fallback, never a second row.
    - A lane that cannot stage sends that phase the web's way.
  - Without the token the page sends every byte itself, exactly as before.
- **Tests:** `lib/papic-upload/papic-sends-in-the-background.test.ts` (new) holds three rules: no hand-off without the token, one job per phase, and no base64 of a whole clip. The two user-agent tests from PR 1 are extended, and the Android app never claims `SetnayanBackgroundSend`.
  PR 2's `a-shot-records-when-it-lands.test.ts` held "no build announces it" and "the web never stages" until this PR; those two now say: only the iOS build announces it, only the replayer stages, and only `native-send.ts` names the landed path (for the app, never a page fetch).
- **Review 1 fixes:**
  - The user-agent reader moved to `lib/papic-upload/background-send-ua.ts` (no `node:` import), so the uploader no longer pulls `node:crypto` into every browser's bundle. New guard `lib/no-client-module-reaches-node.test.ts`: no module a `'use client'` file reaches imports `node:*`.
  - An original iOS still has (on its way, or waiting for any connection) is its own state: not a network failure, not an attempt, and it frees its slot after 2 s, so a new shot's web copy never waits on it. The plugin ends every held `wait` itself.
  - iOS gives a task up when its 12-hour PUT URL dies, ends a job it never hears about by age (so `begin` never answers `already_sending` for ever), logs a ledger it cannot write, stores the background-events handler first (Apple's order), and ends the landed ping's background task inside the expiration handler.
- **Review 2 fixes:**
  - The phone refusing a hand-off (no space, a chunk or job it won't take, a bridge error) is not a network failure. That phase goes the web's way at once, record first. That shot sends the web's way for the rest of the visit, and when the phone is out of space no shot is handed over again.
  - A send's budget grows with its size (`putTimeoutMs(bytes)` plus the hold), so a large original's copy is not given up and staged again. iOS refuses `begin` with `already_writing` while an earlier copy is still being written, and the page waits for that copy.
  - Every iOS task carries its job's generation, so a late answer for an earlier job of the same key, or for one that already ended, is ignored.
  - A finished job keeps no presigned URL in the ledger.
  - An unreadable ledger is moved aside and logged, never replaced by an empty one in silence.
- **Owner ruling, 9 Dec 2026 ("Mobile data too, right away"):** in the iPhone app an original sends at once on any connection, the same as the web on an iPhone today; not Wi-Fi only.
  - No Wi-Fi hold anywhere: one background session with cellular allowed; Low Data Mode and expensive networks keep iOS's default (allowed); the page's `fullAllowed` says yes in the app (`hasBackgroundSend`).
  - A shot whose photo landed but whose original still wasn't sent after 7 days now says only that: "Full quality not sent", and "These photos are saved at the event." A shot that never reached the event still says it couldn't be saved, without guessing "without signal".
- **Limits, said plainly:**
  - iOS decides when background uploads run.
  - A person who swipes the app away cancels them; those shots send on the next open.
  - A shot not yet prepared (the face pass runs in the page) waits for the app.

SPEC IMPACT: The owner's 9 Dec 2026 ruling ("Mobile data too, right away") replaces the plan's Wi-Fi-only original (PLAN § 2.3) for the iPhone app. DECISION_LOG row `81c8fee1` (8 Dec 2026) still decides Papic background sending in 1.1.
