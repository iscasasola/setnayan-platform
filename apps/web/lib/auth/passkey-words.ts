/**
 * 🗣 THE WORDS OF FACE ID SIGN-IN (passkeys; plan #8879 § 5.3, drawing frames P1 · P1b · P4 · P6).
 *
 * The button says what the device has: Face ID · Touch ID · fingerprint · Windows Hello, and "Face ID or fingerprint"
 * when we can't tell (drawing, Words). The row is "Quick sign-in". Never "passkey", "WebAuthn" or "biometric" in what
 * a person reads.
 *
 * 🔒 EACH OUTCOME HAS ITS OWN WORDS, and none of them looks like success: cancelled (the person closed the phone's
 * sheet, or this device had no passkey for Setnayan; the browser does not say which), already on this device, needs
 * the code first (Supabase asks for it when the account has two-step sign-in), and a failure.
 *
 * Plain module (no React, no Supabase): the sign-in card, the profile row and the tests all read it.
 */

/** What this device calls its own check. Read from the user agent; a guess only picks the word, never the behaviour. */
import { deviceOs } from '@/lib/apple-device';

export type DeviceCheck = 'Face ID' | 'Touch ID' | 'fingerprint' | 'Windows Hello' | 'Face ID or fingerprint';

export function deviceCheckOf(userAgent: string | null | undefined, touchPoints = 0): DeviceCheck {
  // The one device reader (lib/apple-device.ts): an iPad that says "Macintosh" is told apart by its touch screen there.
  switch (deviceOs(userAgent, touchPoints)) {
    case 'iphone':
      return 'Face ID';
    case 'ipad':
      return 'Face ID or fingerprint';
    case 'android':
      return 'fingerprint';
    case 'windows':
      return 'Windows Hello';
    case 'mac':
      return 'Touch ID';
    default:
      return 'Face ID or fingerprint';
  }
}

/** "this phone" / "this computer", for the row's lines. */
export function thisDevice(check: DeviceCheck): string {
  return check === 'Face ID' || check === 'fingerprint' ? 'this phone' : 'this device';
}

export const PASSKEY_WORDS = {
  signInWith: (c: DeviceCheck) => `Sign in with ${c}`,
  insteadLabel: (c: DeviceCheck) => `Use ${c} instead`,
  turnOn: (c: DeviceCheck) => `Turn on ${c}`,
  checking: 'Checking…',
  // Sign-in outcomes (never success-shaped).
  cancelled: (c: DeviceCheck) => `${c} didn't finish. Try again, or sign in another way.`,
  failed: "Couldn't sign in that way. Try again, or sign in another way.",
  // On a phone with no Face ID sign-in saved for Setnayan, the phone's own sheet finds nothing and closes: the same
  // "didn't finish" as a cancel. Say what to do (owner's iPhone test, 13 Dec 2026).
  signInCancelled: (c: DeviceCheck) =>
    `${c} didn't finish. If ${c} isn't on for this account on this phone yet, sign in another way, then turn it on in Profile › Sign-in & security.`,
  /** The small line under a failure: what the step refused with, to read back to us. */
  details: (code: string) => `Details: ${code}`,
  // Profile › Sign-in & security › Quick sign-in (P1 / P1b).
  rowTitle: 'Quick sign-in',
  rowOff: (c: DeviceCheck) => `Off · ${c} on ${thisDevice(c)}`,
  rowOn: 'On',
  listCouldntRead: "Couldn't read your quick sign-ins. Try again.",
  addThis: 'Add this device',
  added: (c: DeviceCheck) => `${c} sign-in is on for ${thisDevice(c)}.`,
  exists: 'This device can already sign you in.',
  addFailed: (c: DeviceCheck) => `Couldn't turn on ${c}. Try again.`,
  addCancelled: (c: DeviceCheck) => `${c} didn't finish. Nothing was added.`,
  notHere: 'Add it from a phone or computer with Face ID or a fingerprint.',
  remove: 'Remove',
  removed: 'Removed. That device signs in the usual way now.',
  removeFailed: "Couldn't remove it. Try again.",
  // Supabase asks for the two-step code before a passkey is added or removed on an account that has two-step sign-in.
  confirmAddLead: 'To add a quick sign-in, enter the code from your authenticator app.',
  confirmRemoveLead: 'To remove a quick sign-in, enter the code from your authenticator app.',
  unnamed: 'Saved sign-in',
  // "Sign in faster next time?" — once, right after a sign-in (owner, 13 Dec 2026; drawing P6o).
  offerTitle: (c: DeviceCheck) => `Sign in faster next time with ${c}?`,
  offerLead: (c: DeviceCheck) => `Use ${c} on ${thisDevice(c)} instead of typing your password.`,
  notNow: 'Not now',
} as const;

/** "Added 2 Dec · last used 5 Dec" (P1b). `day` formats an ISO time as "5 Dec"; a time it can't read is left out. */
export function passkeyLine(
  createdAt: string,
  lastUsedAt: string | null | undefined,
  day: (iso: string) => string | null,
): string {
  const added = day(createdAt);
  const used = lastUsedAt ? day(lastUsedAt) : null;
  return [added ? `Added ${added}` : null, used ? `last used ${used}` : null].filter(Boolean).join(' · ');
}
