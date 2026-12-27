/**
 * ⏳ PHOTOS THAT WAIT ON THIS PHONE, IN WORDS (27 Dec 2026). While they wait the page says how many, and that they are
 * only here; from the fifth day it names the day they are deleted (`SHOT_TTL_MS`, the queue's own seven days). What was
 * deleted is said once (`./lost.ts`). The one wording for the Event Hub's line, the lost note and the question before a
 * sign-out.
 */
import { formatCount } from '../format-number';
import { formatPapicDayInWords } from '../papic-window';
import type { Lost } from './lost';
import { SHOT_TTL_MS, agesOut, phaseDone, shotLandedForTheChip, type QueuedShot } from './schedule';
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
  return word ? `${formatCount(n)} ${word}${n === 1 ? '' : 's'}` : `${formatCount(n)} photos and videos`;
}
const countOf = (shots: readonly Waiting[]) => {
  const videos = shots.filter((s) => s.media === 'clip').length;
  return things(shots.length - videos, videos);
};

/** Why the event would not take a photo, where nothing the guest does lets it in: [one photo, several]. Refusals that end
 *  by themselves or by a tap (the photo terms, a payment, a full storage) are not here: those photos still wait. */
const HOURS = ['It was taken outside the hours this event takes photos.', 'They were taken outside the hours this event takes photos.'] as const;
const PART = ['That part of the event was not open for photos.', 'That part of the event was not open for photos.'] as const;
const FILE = ['The event could not take the file.', 'The event could not take the files.'] as const;
const HANDED = ['Its camera was handed to someone else.', 'Their camera was handed to someone else.'] as const;
const NO_REASON = ['', ''] as const;
const NOT_ADDED: Readonly<Record<string, readonly [string, string]>> = {
  guest_capture_closed: HOURS,
  guest_capture_not_open_yet: HOURS,
  capture_not_started: HOURS,
  capture_window_closed: HOURS,
  event_over: HOURS,
  not_event_day: ['It was not taken on the event’s day.', 'They were not taken on the event’s day.'],
  event_put_away: ['The hosts have put this event away.', 'The hosts have put this event away.'],
  uploads_closed: ['The hosts turned off adding photos.', 'The hosts turned off adding photos.'],
  chapter_not_open: PART,
  chapter_closed: PART,
  not_in_chapter: PART,
  not_a_chapter: PART,
  bad_type: FILE,
  too_large: FILE,
  too_small: FILE,
  too_long: FILE,
  revoked: HANDED,
  not_your_seat: HANDED,
  invalid_guest: NO_REASON,
  no_event: NO_REASON,
};

/** The event refused this one, and it is only on this phone. One that got in after all is not. */
export function notAdded(shot: QueuedShot): boolean {
  return !!shot.keptReason && Object.hasOwn(NOT_ADDED, shot.keptReason) && !phaseDone(shot, 'record');
}

export const notAddedTitle = (shots: readonly Waiting[]) => `${countOf(shots)} couldn’t be added`;

/** Why, each reason once — and that they are only here. */
export function notAddedWhy(shots: readonly Waiting[]): string {
  const why = [...new Set(shots.map((s) => NOT_ADDED[s.keptReason ?? '']?.[shots.length === 1 ? 0 : 1] ?? ''))].filter(Boolean);
  // Two reasons cannot both be true of all of them.
  return [why.length === 1 ? why[0] : '', shots.length === 1 ? 'It is only on this phone.' : 'They are only on this phone.'].filter(Boolean).join(' ');
}

/** While nobody has answered whose photos these are (no signal), Save is not offered yet: say when it is. True for
 *  anyone who reads it on a shared phone, and it says nothing about who may still come in. */
export const SAVE_NEEDS_SIGNAL = 'With signal, whoever took them can save them here.';

/** Photos on this phone that this page does not speak for: how many and where, never why. */
export function onlyHere(shots: readonly Waiting[]): { head: string; line: string } {
  return { head: countOf(shots), line: 'Only on this phone' };
}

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

/** The question before a sign-out: every photo that is only on this phone counts, one the event refused too. */
export function leaveQuestion(shots: readonly QueuedShot[], nowMs: number): { title: string; body: string } {
  const one = shots.length === 1;
  const refused = shots.filter(notAdded);
  const going = shots.filter((s) => !notAdded(s));
  const at = firstDeletedAt(going);
  const until = at !== null && at > nowMs ? `, until ${dayWords(at, nowMs)}` : '';
  const title = `${countOf(shots)} ${one ? 'is' : 'are'} only on this phone`;
  if (going.length === 0) {
    return { title, body: `${one ? 'It' : 'They'} couldn’t be added to this event. If you go on, ${one ? 'it' : 'they'} can only be saved when this invitation is opened here again.` };
  }
  const waits = refused.length === 0 ? `${one ? 'It is' : 'They are'} not sent yet.` : `${countOf(going)} ${going.length === 1 ? 'is' : 'are'} not sent yet, and ${countOf(refused)} couldn’t be added.`;
  return {
    title,
    body: `${waits} If you go on, ${one ? 'it' : 'they'} can only be sent${refused.length === 0 ? '' : ' or saved'} when this invitation is opened here again${until}.`,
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
