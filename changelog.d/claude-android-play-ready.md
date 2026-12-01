## 2026-12-01 · fix(android): the Play build matches the iPhone app — microphone, launch colour, versionCode 3

- **Microphone.** The web asks for audio (chat voice notes, calls, clips with sound); Android never declared
  `RECORD_AUDIO`, so Capacitor could not prompt and every request was refused silently. Declared, with
  `MODIFY_AUDIO_SETTINGS` and an optional `android.hardware.microphone` feature.
- **Launch colour.** Android 12+ draws its system splash from `windowSplashScreenBackground` and ignores
  `android:background`, and the WebView had no colour before first paint — white, or black in dark mode, then
  Alabaster. Both are now Warm Alabaster `#FBFBFA`, the iOS N3 colour.
- **No location.** The owner ruled the app declares no location (DECISION_LOG 2026-10-19); Android still asked
  for `ACCESS_FINE_LOCATION` (≤ API 32) and `NEARBY_WIFI_DEVICES` for a Camera Bridge that has no Android code.
  Both removed, so the Play Data safety form can truthfully say "location: not collected".
- **versionCode 2 → 3**, versionName stays `1.0` (iPhone is 1.0). A fresh number so the first Play upload can
  never collide with the September bundle.
- **App Links**: `assetlinks.json` carried a placeholder; it now names the upload key's public SHA-256
  (`A0:84:…:30:A0`, read from the signed bundle). Play re-signs installs with its own app-signing key, so that
  second fingerprint is added once the owner copies it from Play Console › App signing.
- **CI**: `build-android.yml` now asks `setup-android` for `platform-tools` only. Its default also asked for the
  retired `tools` package, which sdkmanager now refuses (exit 1), so every build died before compiling.
- Guard: `apps/web/lib/the-android-app-matches-the-iphone.test.ts` (mic · launch colour · no location · Android announces
  sign-in but never the store or push token — it has no Play Billing and no FCM, so the store shell keeps hiding
  every paid digital feature).

No money path, no migration. Play Store listing draft, Data safety + content-rating answers and the owner's
Play Console click list: `build-sessions/PLAY-STORE-LISTING-2026-12-01.md`; 512 px store icon:
`build-sessions/play-store-assets/icon-512.png`.

SPEC IMPACT: None.
