/**
 * Capacitor detection utility.
 *
 * Capacitor injects `window.Capacitor` at runtime inside the native shell.
 * This is the single check point — import `isNativeApp` anywhere (client
 * components only; always call inside useEffect / after mount so SSR never
 * tries to access `window`).
 *
 * WHY: Setnayan ships a Capacitor remote-URL shell wrapping the hosted
 * Next.js site. On mobile the store-channel SRP prices are shown (higher
 * due to store fees). A "Buy on web for less" banner guides vendors to the
 * web checkout where the canonical DB prices apply.
 *
 * Reference: project_setnayan_native_shell_capacitor memory entry.
 */

// Returns true when running inside the Capacitor native shell.
export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  return !!(window as any).Capacitor?.isNativePlatform?.();
}

/**
 * May this page ask for ELEMENT fullscreen (`requestFullscreen` / `webkitRequestFullscreen`)?
 *
 * 🛑 NEVER inside the iPhone app. On 6 Dec 2026 the owner tapped ana-ben-2's Save-the-Date cover in the
 * App Store build (1.0 (10), iOS 27.2.1) and the WHOLE APP closed. The crash log
 * (`App-2026-12-06-040556.ips`): SIGABRT in `-[WKFullScreenWindowController _enterFullScreen:…]` →
 * `-[UIView _addSubview:…]` → UIKit's view-controller hierarchy check. The Capacitor web view is its view
 * controller's root view, so WebKit cannot move it into a fullscreen window, and iOS kills the app.
 * In a browser the same call is harmless (refused or honoured), so only the app is excluded. Inside the app,
 * the film already fills the screen edge to edge; a video uses `webkitEnterFullscreen` (iOS's own player,
 * which does not go through that window controller).
 *
 * Every element-fullscreen request in `apps/web` goes through this check:
 * `lib/no-element-fullscreen-in-the-app.test.ts` fails a file that calls it without importing this.
 */
export function canRequestElementFullscreen(): boolean {
  return !isNativeApp();
}
