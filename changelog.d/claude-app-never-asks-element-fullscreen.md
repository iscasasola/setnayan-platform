## 2026-12-06 · fix(app): the page never asks for element fullscreen inside the iPhone app

Tapping an Event Hub's Save-the-Date cover CLOSED the whole iPhone app (owner, ana-ben-2, App Store build 1.0 (10), iOS 27.2.1). Crash log `App-2026-12-06-040556.ips`: SIGABRT in `-[WKFullScreenWindowController _enterFullScreen:…]` → UIKit's view-controller hierarchy check — the cover's tap called `document.documentElement.requestFullscreen()`, which the Capacitor web view cannot honour. Now `canRequestElementFullscreen()` (`lib/capacitor.ts`) is false inside the native shell: the film stays edge-to-edge without asking, and a scene clip uses iOS's own video player (`webkitEnterFullscreen`). Browsers are unchanged. Guard: `lib/no-element-fullscreen-in-the-app.test.ts` fails any new element-fullscreen call that skips the check (sabotage-proved). Web-only: reaches the live app on release, no App Store update.

SPEC IMPACT: None.
