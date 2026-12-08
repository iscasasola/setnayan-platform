## 2026-12-08 · feat(app 1.1): Papic sends in the background

PR 3 of app version **1.1 (build 12)**, built to the plan's § 9.1c (specs DECISION_LOG `81c8fee1`; plan on branch
`claude/apple-next-version-plan-d7d274`, `build-sessions/next-app-version-plan-2026-12-08/PLAN.md` § 2.3). Before
this, a Papic shot still on its way up stopped when the person left the app and waited for them to open it again.

- **Native (iOS):** `SetnayanBackgroundSendPlugin.swift` (new).
  - **Level 1:** `beginBackgroundTask` when the app is left while the page still has shots to send.
  - **Level 2:** a background `URLSession`.
    - The page writes each shot phase's bytes into the app's own files in 512 KiB chunks. The plugin refuses any chunk over 1 MiB, so a clip is never one base64 string.
    - iOS then PUTs the files to the presigned URLs the lane's `stage` call signed, even with the app suspended or relaunched.
    - The original (`full` phase) runs on a second session with `allowsCellularAccess = false`, the web's Wi-Fi-only rule.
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
  - An original iOS still has (waiting for Wi-Fi, or on its way) is its own state: not a network failure, not an attempt, and it frees its slot after 2 s, so a new shot's web copy never waits on it. The plugin ends every held `wait` itself.
  - iOS gives a task up when its 12-hour PUT URL dies, ends a job it never hears about by age (so `begin` never answers `already_sending` for ever), logs a ledger it cannot write, stores the background-events handler first (Apple's order), and ends the landed ping's background task inside the expiration handler.
- **Limits, said plainly:**
  - iOS decides when background uploads run.
  - A person who swipes the app away cancels them; those shots send on the next open.
  - A shot not yet prepared (the face pass runs in the page) waits for the app.

SPEC IMPACT: None new. The DECISION_LOG row `81c8fee1` (8 Dec 2026) already decides Papic background sending in 1.1.
