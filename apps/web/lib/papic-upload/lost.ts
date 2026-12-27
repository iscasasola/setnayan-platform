/**
 * 🗒 PHOTOS THAT LEFT THIS PHONE WITHOUT REACHING THE EVENT, until the page has said so (27 Dec 2026: nobody loses a
 * photo silently). The uploader's own chip says it only while its page is open; this note waits for the guest. Counts
 * and a reason only — no picture, no name. Storage refused (a private window): the chip is all there is.
 */
import type { QueuedShot } from './schedule';

export type LostWhy = 'waited' | 'phone' | 'refused';
export type Lost = { photos: number; videos: number; why: LostWhy };

const KEY = 'setnayan.papic.lost.';
export const LOST_EVENT = 'setnayan:papic-lost';

function whyOf(code: string): LostWhy {
  return code === 'expired' ? 'waited' : code === 'lost_on_phone' ? 'phone' : 'refused';
}

export function readLost(eventId: string): Lost[] {
  try {
    const rows = JSON.parse(window.localStorage.getItem(KEY + eventId) ?? '[]') as Lost[];
    return Array.isArray(rows) ? rows.filter((r) => r && r.photos + r.videos > 0) : [];
  } catch {
    return [];
  }
}

export function noteLost(shot: Pick<QueuedShot, 'eventId' | 'media'>, code: string): void {
  try {
    const why = whyOf(code);
    const rows = readLost(shot.eventId);
    let row = rows.find((r) => r.why === why);
    if (!row) rows.push((row = { photos: 0, videos: 0, why }));
    if (shot.media === 'clip') row.videos += 1;
    else row.photos += 1;
    window.localStorage.setItem(KEY + shot.eventId, JSON.stringify(rows));
    window.dispatchEvent(new Event(LOST_EVENT));
  } catch {
    /* storage refused — see above */
  }
}

/** The guest has read it. */
export function forgetLost(eventId: string): void {
  try {
    window.localStorage.removeItem(KEY + eventId);
  } catch {
    /* storage refused */
  }
}
