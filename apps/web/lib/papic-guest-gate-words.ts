/**
 * lib/papic-guest-gate-words.ts — 📷 WHAT A GUEST READS WHEN THEIR CAMERA IS NOT OPEN TODAY.
 *
 * ONE wording for both guest doors that ask `guestCaptureGate` (lib/papic-guest-window.ts): the camera page
 * (`/papic/guest`) and the personal-QR page (`/papic/me/[token]`). Walkthrough 4 (1 Dec 2026): the QR page said "Your
 * camera’s ready" while the gate — the same one the upload route refuses by, and the one Memories' "Guests’ cameras
 * open Sat 13 Mar 2027" reads — kept guest cameras closed until the event day. The QR page now asks the gate and says
 * these words; the camera page always did.
 *
 * Pure — no I/O. Held by `the-qr-page-asks-the-camera-gate.test.ts`.
 */
import { formatPapicDayInWords } from '@/lib/papic-window';

export function guestGateWords(
  state: 'not_open_yet' | 'closed',
  eventDay: string | null,
  eventName: string,
): { title: string; sub: string } {
  if (state === 'not_open_yet') {
    return {
      title: 'Guest cameras open on the day',
      sub:
        `Your camera for ${eventName} switches on ${formatPapicDayInWords(eventDay) ?? 'the day of the event'}. ` +
        'Your host can open it earlier if they’d like shots of the preparations.',
    };
  }
  return {
    title: 'Guest cameras have closed',
    sub: `Thanks for shooting at ${eventName} — the cameras are closed now. Your photos are still in your Memories.`,
  };
}
