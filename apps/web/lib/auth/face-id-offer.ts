/**
 * 🫆 "SIGN IN FASTER NEXT TIME WITH FACE ID?" — asked once, right after a sign-in (owner, 13 Dec 2026: "for the
 * face-id, we would want it to be asked once they login like other apps"; plan #8879 § 5.3, drawing P6o).
 *
 * How it knows a sign-in just happened: every way a sign-in completes on the server (password, Google, Apple, the
 * magic link, the email-confirm link) already stamps `last_login_at` (`stampLastLogin`); beside it,
 * `markJustSignedIn` sets the short cookie below. The first page after the sign-in (after the two-step code, if
 * the account has one) reads it and deletes it, so the question is asked at most ONCE per sign-in.
 *
 * Pure and client-safe (no React, no `server-only`): the server marker, the browser gate, the sheet and the tests read
 * it.
 */

/** The one-sign-in marker. Not httpOnly: the browser reads it once and deletes it. 10 minutes is plenty to land. */
export const JUST_SIGNED_IN_COOKIE = 'sn-just-signed-in';
export const JUST_SIGNED_IN_MAX_AGE_S = 600;

/** "Not now" on this device: not asked again for 30 days (localStorage, per device). */
export const FACE_ID_OFFER_SNOOZE_KEY = 'sn-face-id-offer-snoozed-until';
export const FACE_ID_OFFER_SNOOZE_DAYS = 30;

export function snoozedUntil(nowMs: number): number {
  return nowMs + FACE_ID_OFFER_SNOOZE_DAYS * 24 * 60 * 60 * 1000;
}

/** Does this cookie header carry the marker? */
export function hasJustSignedIn(cookieHeader: string): boolean {
  return cookieHeader.split(';').some((c) => c.trim().startsWith(`${JUST_SIGNED_IN_COOKIE}=`));
}

/** The sign-in pages themselves (and the code step) never ask: the marker waits for the page after. */
export function isSignInPath(pathname: string): boolean {
  return pathname === '/login' || pathname.startsWith('/login/') || pathname.startsWith('/auth/') || pathname.startsWith('/signup');
}

/**
 * A web view inside another app (Facebook, Instagram, LINE, WeChat, an Android web view) where a passkey can't be
 * made. The Setnayan iPhone app is NOT one: build 11 lists `webcredentials:www.setnayan.com` (plan § 5.1). The desktop
 * app (Tauri) is checked separately (`isTauri`).
 */
export function inEmbeddedWebView(userAgent: string): boolean {
  return /FBAN|FBAV|Instagram|\bLine\/|MicroMessenger|;\s*wv\)/.test(userAgent);
}

export type OfferInput = {
  /** The Face ID switch (`NEXT_PUBLIC_PASSKEYS_ENABLED`). */
  switchOn: boolean;
  justSignedIn: boolean;
  pathname: string;
  /** Tauri desktop app, or another app's web view. */
  embedded: boolean;
  /** `localStorage[FACE_ID_OFFER_SNOOZE_KEY]` as a number, or null. */
  snoozedUntilMs: number | null;
  nowMs: number;
};

/** Pure: may the first checks pass (before asking the device and the account)? */
export function mayOffer(i: OfferInput): boolean {
  if (!i.switchOn || !i.justSignedIn || i.embedded) return false;
  if (isSignInPath(i.pathname)) return false;
  if (i.snoozedUntilMs !== null && i.nowMs < i.snoozedUntilMs) return false;
  return true;
}

/** Pure: ask only when the device can AND the account's passkey list was READ and is empty (never on a guess). */
export function offerFits(deviceCan: boolean, listed: { ok: true; count: number } | { ok: false }): boolean {
  return deviceCan && listed.ok && listed.count === 0;
}
