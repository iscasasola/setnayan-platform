## 2026-12-01 · fix(android): the Play build matches the iPhone app — microphone, launch colour, versionCode 3

- **Microphone.** The web asks for audio (chat voice notes, calls, clips with sound); Android never declared
  `RECORD_AUDIO`, so Capacitor could not prompt and every request was refused silently. Declared, with
  `MODIFY_AUDIO_SETTINGS` and an optional `android.hardware.microphone` feature.
- **Launch colour.** Android 12+ draws its system splash from `windowSplashScreenBackground` and ignores
  `android:background`, and the WebView had no colour before first paint — white, or black in dark mode, then
  Alabaster. Both are now Warm Alabaster `#FBFBFA`, the iOS N3 colour.
- **versionCode 2 → 3**, versionName stays `1.0` (iPhone is 1.0). A fresh number so the first Play upload can
  never collide with the September bundle.
- Guard: `apps/web/lib/the-android-app-matches-the-iphone.test.ts` (mic · launch colour · Android announces
  sign-in but never the store or push token — it has no Play Billing and no FCM, so the store shell keeps hiding
  every paid digital feature).

No money path, no migration. Play Store listing draft: `build-sessions/PLAY-STORE-LISTING-2026-12-01.md`.

SPEC IMPACT: None.
