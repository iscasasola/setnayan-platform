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
  /** The day the gate opens (`guestCaptureGate().opensDay`). When it is not the event day, the host opened the cameras
   *  early and the six-month floor holds them (owner 13 Dec 2026) — said as that day, never as "on the day". */
  opensDay?: string | null,
): { title: string; sub: string } {
  if (state === 'not_open_yet' && opensDay && opensDay !== eventDay) {
    return {
      title: 'Guest cameras aren’t open yet',
      sub: `Your camera for ${eventName} switches on ${formatPapicDayInWords(opensDay) ?? 'closer to the event'}.`,
    };
  }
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

/**
 * 📷 WHAT A SEAT CAMERA'S HOLDER READS WHEN IT IS NOT OPEN NOW (live fault 1 Dec 2026: a camera that will refuse
 * every shot must say so BEFORE the first one, not show a shutter and a "Sending" that never ends). The same three
 * refusals `recordSeatCapture` raises at the shutter — its window (`captureWindowState` over the seat's own
 * `valid_from` / `valid_until`) and a put-away event — in words, with the day on the venue's clock.
 */
export function seatGateWords(
  state: 'not_started' | 'closed' | 'put_away',
  validFrom: string | null,
  eventName: string,
): { title: string; sub: string } {
  if (state === 'not_started') {
    return {
      title: 'This camera isn’t open yet',
      sub: `Your camera for ${eventName} switches on ${formatPapicDayInWords(validFrom) ?? 'the day it opens'}. Come back then and shoot away.`,
    };
  }
  if (state === 'put_away') {
    return {
      title: 'This event isn’t taking photos now',
      sub: 'The host put this event away, so the cameras are off. They can turn photos back on any time.',
    };
  }
  return {
    title: 'This camera has closed',
    sub: `Thanks for shooting at ${eventName} — this camera is closed now. Every photo it sent is in Memories.`,
  };
}
