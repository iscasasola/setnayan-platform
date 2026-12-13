'use client';

/**
 * ⭐ APPLE'S OWN RATING SHEET, FROM THE WEB PAGE THE IPHONE APP WRAPS (1.1 build 12, owner 8 Dec 2026: "Yes, add it").
 *
 * The app had never asked anyone for a rating. This file is the ONLY door to the `requestReview` method of the
 * `SetnayanStore` plugin (apps/mobile/ios/App/App/SetnayanStorePlugin.swift), and it reaches the plugin the same way
 * `lib/iap/native-store.ts` does: `window.Capacitor.nativePromise`, iOS only.
 *
 *   · `hasNativeReview(ua)` — a build announcing `SetnayanReview/1` or higher (apps/mobile/capacitor.config.ts, iOS
 *     only). 1.0 and 1.0.1 lack the token, so they are never called; the website, the PWA, the desktop app and
 *     Android never are either.
 *   · `scheduleRatingAsk(key)` — waits until the page is really on screen (never under the launch splash), then
 *     `askForRatingOnce(key)`: once per device key and at most once per app open, then fire-and-forget. The key is
 *     written BEFORE the call, because Apple never says whether a sheet appeared; the same event or booking never asks
 *     twice on this device.
 *
 * 🚫 What this file never does (App Review 5.6.1; CLAUDE.md § 5.4 honest states):
 *   · no screen of ours, no pre-prompt, no "Rate us" line, nothing that gates, rewards or nudges a rating;
 *   · no record of whether a person rated. StoreKit never tells the app, so any such field would be a guess shown as
 *     a fact. We ask once per successful event; Apple suppresses the sheet for someone who already rated.
 *   · no error shown: a failure is swallowed, because there is nothing to tell the person.
 *
 * The two callers (held by lib/native-review.test.ts): My Home's `RateAfterEvent` (a host's finished event) and the
 * supplier Bookings' `RateAfterBooking` (a completed booking).
 */

export const NATIVE_REVIEW_UA_MARKER = 'SetnayanReview/1';
const PLUGIN = 'SetnayanStore';
/**
 * One ask per app open, across both roles (a host who is also a supplier is asked at most once per open). Session
 * storage lives as long as the app's web view; the plugin's own in-memory flag is the native twin. Checked BEFORE a
 * key is written, so a second finished event or booking keeps its key for a later open instead of burning it.
 */
const ASKED_THIS_OPEN = 'setnayan.rate-asked-this-open';

/**
 * How long after the page mounts the ask waits. Seen in the Simulator (8 Dec 2026): a sheet asked for while the launch
 * splash is still up (or fading; `NativeBridge` hides it in the same first commit) never appears, yet the device key is
 * already written, so that event would never be asked again. The splash's own backstop is 2 s
 * (apps/mobile/capacitor.config.ts `launchShowDuration`), so the ask waits past it, and only while the page is shown.
 */
export const RATING_ASK_DELAY_MS = 3000;

/** The device keys: one per finished event (`events.public_id`), one per completed booking (`event_vendors.public_id`). */
export const rateAskedEventKey = (eventPublicId: string) => `setnayan.rate-asked.${eventPublicId}`;
export const rateAskedBookingKey = (bookingPublicId: string) => `setnayan.rate-asked.booking.${bookingPublicId}`;

/** `SetnayanReview/1` or higher — `/1`–`/9`, then any two-or-more-digit version; never `/0`. */
export function hasNativeReview(ua: string | null | undefined): boolean {
  return /\bSetnayanReview\/(?:[1-9]|[1-9]\d)/.test(ua ?? '');
}

type CapacitorGlobal = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  nativePromise?: (plugin: string, method: string, options?: Record<string, unknown>) => Promise<unknown>;
};

function capacitor(): CapacitorGlobal | null {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
  if (!cap?.isNativePlatform?.() || cap.getPlatform?.() !== 'ios' || typeof cap.nativePromise !== 'function') return null;
  return hasNativeReview(navigator.userAgent) ? cap : null;
}

/** Is Apple's rating sheet reachable here at all? (The iPhone app, a build that carries `requestReview`.) */
export function nativeReviewAvailable(): boolean {
  return capacitor() !== null;
}

/** Has this device already asked for this key? A storage that cannot be read counts as asked: never risk a repeat. */
export function ratingAlreadyAsked(key: string): boolean {
  try {
    return window.localStorage.getItem(key) !== null;
  } catch {
    return true;
  }
}

/**
 * Ask once the page is on screen: after `RATING_ASK_DELAY_MS`, and only if the page is visible then. Returns the
 * cancel, so a page the person left (an effect's cleanup) never asks.
 */
export function scheduleRatingAsk(key: string, delayMs: number = RATING_ASK_DELAY_MS): () => void {
  const timer = setTimeout(() => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    askForRatingOnce(key);
  }, delayMs);
  return () => clearTimeout(timer);
}

/**
 * Ask Apple once for this key, on this device. Returns true only when StoreKit was asked (NOT that a sheet showed).
 * Never throws, never awaits Apple: the page keeps going whatever happens.
 */
export function askForRatingOnce(key: string): boolean {
  const cap = capacitor();
  if (!cap?.nativePromise) return false;
  if (ratingAlreadyAsked(key)) return false;
  try {
    if (window.sessionStorage.getItem(ASKED_THIS_OPEN) !== null) return false;
    window.localStorage.setItem(key, new Date().toISOString());
    window.sessionStorage.setItem(ASKED_THIS_OPEN, '1');
  } catch {
    return false;
  }
  try {
    void cap.nativePromise(PLUGIN, 'requestReview').catch(() => {});
  } catch {
    /* swallowed: nothing to tell the person */
  }
  return true;
}
