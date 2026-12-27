/**
 * ⏳ PHOTOS THAT WAIT ON THIS PHONE, IN WORDS (27 Dec 2026). While they wait the page says how many, and that they are
 * only here; from the fifth day it names the day they are deleted (`SHOT_TTL_MS`, the queue's own seven days). What was
 * deleted is said once (`./lost.ts`). The one wording for the Event Hub's line, the lost note and the question before a
 * sign-out.
 */
import { formatPapicDayInWords } from '../papic-window';
import type { Lost } from './lost';
import { SHOT_TTL_MS, agesOut, shotLandedForTheChip, type QueuedShot } from './schedule';
import { loadShots } from './store';

export { loadShots };

/** The event's shots that are on THIS phone only: the photo itself is not on Setnayan yet. */
export async function shotsWaitingHere(eventId: string): Promise<QueuedShot[]> {
  return (await loadShots()).filter((s) => s.eventId === eventId && !shotLandedForTheChip(s));
}

/** From the fifth day on, the day of the deletion is named. */
export const SAY_THE_DAY_AFTER_MS = 4 * 24 * 60 * 60 * 1000;

type Waiting = Pick<QueuedShot, 'media' | 'queuedAtMs' | 'hold' | 'keptReason' | 'adopted'>;

/** When the first of these is deleted from the phone; null when none is. A wait for its own camera is forgotten when the
 *  page loads again, so such a shot counts as one that ages out. */
export function firstDeletedAt(shots: readonly Waiting[]): number | null {
  const at = shots.filter((s) => agesOut(s.hold === 'context' ? { ...s, hold: null } : s)).map((s) => s.queuedAtMs + SHOT_TTL_MS);
  return at.length > 0 ? Math.min(...at) : null;
}

const manilaDay = (ms: number) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
const dayWords = (ms: number, nowMs: number) => formatPapicDayInWords(manilaDay(ms), nowMs);

function things(photos: number, videos: number): string {
  const n = photos + videos;
  const word = videos === 0 ? 'photo' : photos === 0 ? 'video' : null;
  return word ? `${n} ${word}${n === 1 ? '' : 's'}` : `${n} photos and videos`;
}
const countOf = (shots: readonly Waiting[]) => {
  const videos = shots.filter((s) => s.media === 'clip').length;
  return things(shots.length - videos, videos);
};

export function waitingLabel(shots: readonly Waiting[]): string {
  return `${countOf(shots)} waiting`;
}

/** Under the count: where they are, and from the fifth day until when. */
export function waitingWhere(shots: readonly Waiting[], nowMs: number): { words: string; day: boolean } {
  const at = firstDeletedAt(shots);
  if (at !== null && nowMs >= at - SHOT_TTL_MS + SAY_THE_DAY_AFTER_MS) {
    // Past its day and still here: it goes the next time the page looks, so no day that has already gone is named.
    return { words: at <= nowMs ? 'Deleted from this phone today' : `Deleted from this phone on ${dayWords(at, nowMs)}`, day: true };
  }
  return { words: 'Only on this phone', day: false };
}

/** The question before a sign-out. */
export function leaveQuestion(shots: readonly Waiting[], nowMs: number): { title: string; body: string } {
  const one = shots.length === 1;
  const at = firstDeletedAt(shots);
  const until = at !== null && at > nowMs ? `, until ${dayWords(at, nowMs)}` : '';
  return {
    title: `${countOf(shots)} ${one ? 'is' : 'are'} still waiting`,
    body: `${one ? 'It is' : 'They are'} only on this phone and not sent yet. If you go on, ${one ? 'it' : 'they'} can only be sent when this invitation is opened here again${until}.`,
  };
}

/** What was lost, and why — never that a guest was blocked: only that the photos could not be added. */
export function lostWords(rows: readonly Lost[]): string {
  return rows
    .map((r) => {
      const n = things(r.photos, r.videos);
      const one = r.photos + r.videos === 1;
      if (r.why === 'waited') return `${n} ${one ? 'was' : 'were'} deleted from this phone: ${one ? 'it' : 'they'} waited 7 days and could not be sent.`;
      if (r.why === 'phone') return `${n} ${one ? 'is' : 'are'} gone: this phone cleared its storage before ${one ? 'it was' : 'they were'} sent.`;
      return `${n} couldn’t be added to this event.`;
    })
    .join(' ');
}
