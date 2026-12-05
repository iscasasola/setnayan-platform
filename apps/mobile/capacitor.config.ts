import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Setnayan native shell — REMOTE-URL pattern.
 *
 * The Setnayan web app is a server-rendered Next.js app (`output: 'standalone'`,
 * 111 Server Actions, 60 API routes, middleware-based Supabase auth). It CANNOT
 * be statically exported, so this shell does NOT bundle the app. Instead the
 * native WebView loads the live hosted app over HTTPS and bridges native
 * hardware (Camera / Network; Camera Bridge DSLR pairing is WiFi-SDK, arriving with the true-native capture binary, not a WebView plugin) to the web JS via Capacitor
 * plugins. This keeps the single Next.js codebase 100% intact.
 *
 * `webDir` (./www) is the LOCAL FALLBACK shown when the remote URL is
 * unreachable — not the app itself. NOTHING ABOUT THAT IS AUTOMATIC: Capacitor
 * does not fall back on its own, so each platform wires it by hand — Android in
 * `MainActivity.onReceivedError`, iOS in `SetnayanBridgeViewController`. This
 * sentence described only Android until 2026-09-22; on iOS there was no
 * `WKNavigationDelegate` at all, the splash auto-hid after 2s, and a first load
 * that never arrived left a blank white WebView with no error and no retry.
 *
 * Switch `server.url` per environment:
 *   - production : https://www.setnayan.com   (default below)
 *   - local dev  : http://10.0.2.2:3000 (Android emulator) / http://localhost:3000 (iOS sim)
 *                  + set `cleartext: true` for plain-HTTP dev servers.
 */
const SERVER_URL = process.env.CAP_SERVER_URL ?? 'https://www.setnayan.com';

const config: CapacitorConfig = {
  appId: 'com.setnayan.app',
  appName: 'Setnayan',
  webDir: 'www',
  // Marks every WebView request as app-originated so the web middleware can
  // apply the login-first entry redirect (0052 design addition 2026-06-10)
  // from the very first request of a fresh install — before the
  // `setnayan-client-type` cookie exists. Keep in sync with
  // `isCapacitorClient()` in apps/web/middleware.ts.
  //
  // `SetnayanSignIn/1` (B3, 2026-10-04): this build carries the native sign-in
  // plugin (ios/App/App/SetnayanAuthPlugin.swift · android …/SetnayanAuthPlugin.java),
  // so the web shows Google + Apple and runs them natively
  // (apps/web/lib/oauth-shell-gate.ts). An older build lacks the token and
  // stays email-only — never a button with nothing behind it.
  appendUserAgent: 'SetnayanApp SetnayanSignIn/1',
  server: {
    url: SERVER_URL,
    // Only HTTPS in production. Flip to true (and use http://) when you point
    // SERVER_URL at a local dev server during development.
    cleartext: SERVER_URL.startsWith('http://'),
  },
  ios: {
    // ☀ The web view's colour before the first page paints (N3, 2026-10-19).
    // Capacitor's default is `systemBackground` — pure white, or BLACK on a
    // phone in dark mode — so the launch went Alabaster → white/black →
    // Alabaster. This is the same Warm Alabaster as the launch screen
    // (ios/App/App/Base.lproj/LaunchScreen.storyboard), the splash below and
    // the web's own theme-color. Held by apps/web/lib/the-app-runs-on-scenes.test.ts.
    backgroundColor: '#FBFBFA',
    // Lets the WebView surface camera/mic permission prompts natively.
    limitsNavigationsToAppBoundDomains: false,
    // 🍎 `SetnayanIAP/2` (1.0 build 6 — owner 2026-10-23 resubmits 1.0 WITH In-App
    // Purchase after App Review's 2.1(b); first ruled for 1.1 on 2026-10-21; `/1` from 2026-10-18 is what
    // 1.0 (build 5) announces, and the web NEVER sells to `/1` — that build was
    // submitted as an app that sells nothing). This iOS build carries the StoreKit 2
    // plugin (ios/App/App/SetnayanStorePlugin.swift), so the web may offer Apple
    // In-App Purchase — only when the owner's NEXT_PUBLIC_APPLE_IAP_ENABLED is
    // also on (apps/web/lib/iap/iap-gate.ts). iOS ONLY: the Android shell has no
    // Play Billing, so it must never claim the token. This REPLACES the global
    // `appendUserAgent` on iOS, so the two shared tokens are repeated here.
    // 📱 `SetnayanPush/1` (owner 2026-10-31, "The notification on the phone not on
    // the app"): this build carries @capacitor/push-notifications, so the web may
    // offer the native ask and register an APNs token (apps/web/lib/native-push.ts).
    // An older build lacks the token and is never shown an ask with nothing behind
    // it. iOS ONLY — Android has no FCM wiring yet.
    // 💝 `SetnayanIAP/3` (1.0 build 9, owner 2026-11-22): this build's plugin passes a QUANTITY (1–10) to StoreKit, so a
    // shop's gift cart pays line by line — one Apple purchase per line. `/2` builds still sell couple products; only `/3`+
    // is shown the gift store (apps/web/lib/iap/iap-gate.ts `hasStoreQuantity`).
    appendUserAgent: 'SetnayanApp SetnayanSignIn/1 SetnayanIAP/3 SetnayanPush/1',
  },
  android: {
    // ☀ Android half of the iOS N3 fix above (2026-12-01): the WebView's colour before
    // the first page paints. Without it Android showed white (black in dark mode)
    // between the splash and the page. No `appendUserAgent` here ON PURPOSE: Android
    // takes the global one — the sign-in token yes, but never the store token (no
    // Play Billing) nor the push token (no FCM wiring).
    backgroundColor: '#FBFBFA',
  },
  plugins: {
    SplashScreen: {
      // Backstop only — the web-side NativeBridge calls SplashScreen.hide() as
      // soon as the remote page paints, so the splash normally clears well
      // before this. The 2s ceiling covers slow PH mobile data / offline (where
      // the page never loads and the MainActivity fallback takes over) so the
      // splash never hangs indefinitely.
      launchShowDuration: 2000,
      launchAutoHide: true,
      backgroundColor: '#FBFBFA', // Warm Alabaster — Clean Editorial palette
    },
    Keyboard: {
      // Resize the WebView (not the body) when the keyboard opens, so focused
      // inputs aren't hidden behind it — the default reads as broken on first use.
      resize: 'native',
    },
    // 🏪 THE SECOND iPHONE APP: Supnayan (owner, DECISION_LOG 24 Nov 2026 "Three iOS apps: Setnayan · Supnayan ·
    // Chatnayan"). The same Xcode target builds it from the "Debug Supnayan" / "Release Supnayan" configurations
    // (scheme Supnayan), and its name, bundle id, icon, entitlements and build number live in ios/supnayan.xcconfig.
    // That build names itself in Info.plist `SetnayanShell`, and `SetnayanShell.swift` puts THIS block onto Capacitor's
    // own descriptor before the web view exists. Everything above stays the Setnayan app's, untouched.
    //   · url: supplier.setnayan.com, the supplier door (#8263). Coordinators use the same app.
    //   · appendUserAgent: `SetnayanApp` keeps it the store shell (Apple's in-app-purchase rules, lib/store-shell.ts);
    //     `SetnayanSignIn/1` is the same native sign-in plugin; `SetnayanBusiness` turns on the ONE door flag on every
    //     page (lib/doors.ts `DOOR_APP_UA`), so the signed-in dashboard has no way out to the host side or Discover.
    //     Deliberately NOT announced yet: `SetnayanIAP/*` (no In-App Purchase products exist under this app's record)
    //     and `SetnayanPush/1` (lib/apns.ts sends to one topic, com.setnayan.app). Each comes with its own build.
    //   · allowNavigation: the hosts the app opens in place. A door hands sign-in and every other page to the site
    //     (one auth origin), so without the site's hosts here Capacitor would throw those pages out to Safari.
    SetnayanShell: {
      supnayan: {
        url: process.env.CAP_SUPNAYAN_URL ?? 'https://supplier.setnayan.com',
        appendUserAgent: 'SetnayanApp SetnayanSignIn/1 SetnayanBusiness',
        allowNavigation: ['www.setnayan.com', 'setnayan.com', 'supplier.setnayan.com', 'coordinator.setnayan.com', 'business.setnayan.com'],
      },
    },
  },
};

export default config;
