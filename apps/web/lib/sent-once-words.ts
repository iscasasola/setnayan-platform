/**
 * 🧾 ONE SHEET, ONE ROW — the browser's half and the words (the server's half: `lib/sent-once.ts`).
 *
 * A sheet that records money makes an id when it opens (`SentOnceField`, `useSentId`). Sent twice, it carries the same
 * id, so the server writes one row. After a save the sheet takes a new id: two real payments of the same amount stay
 * two. A form without an id (a page opened before this, a phone without JavaScript) works as it always did.
 */
import { formatPhp } from './php';

export const SENT_FIELD = 'sent_id';

/** What the server found when the same sheet came twice. */
export type Repeat =
  | { state: 'same' }
  /** Saved the first time with another amount, day or way. */
  | { state: 'other'; amountPhp: number; day?: string | null; how?: string | null }
  /** Saved, but a note or a picture changed after the first press was not. */
  | { state: 'partly' }
  | { state: 'unread' };

const SAVED_ALREADY = 'This was saved already as ';
const PARTLY = 'This was saved, but without what you changed after the first press. Look at it in the list.';
const UNREAD = 'We couldn’t check whether this was saved. Look at the list before you record it again.';

const dayText = (iso: string) => {
  const d = new Date(`${iso}T00:00:00+08:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' });
};

/** The words for a repeat; null = it is saved as sent. */
export function repeatWords(r: Repeat): string | null {
  if (r.state === 'same') return null;
  if (r.state === 'partly') return PARTLY;
  if (r.state === 'unread') return UNREAD;
  return savedAlreadyAs([r.amountPhp < 0 ? `${formatPhp(-r.amountPhp)} off` : formatPhp(r.amountPhp), r.day ? dayText(r.day) : null, r.how?.trim() || null].filter(Boolean).join(' · '));
}

export const savedAlreadyAs = (what: string) => `${SAVED_ALREADY}${what}. Check it, then record again.`;

/** For an answer that travels as a flag in a link: `repeatWords` on the other side. */
export function repeatFlag(r: Repeat): `again_${string}` {
  return r.state === 'other' ? `again_${r.amountPhp}${r.day ? `_${r.day}` : ''}` : `again_${r.state}`;
}
export function repeatFlagWords(flag: string | null | undefined): string | null {
  if (!flag) return null;
  if (flag === 'again_partly') return PARTLY;
  if (flag === 'again_unread') return UNREAD;
  const m = /^again_(-?\d+(?:\.\d+)?)(?:_(\d{4}-\d{2}-\d{2}))?$/.exec(flag);
  return m ? repeatWords({ state: 'other', amountPhp: Number(m[1]), day: m[2] ?? null }) : null;
}

/** "Check it, then record again": the next press is a new record. Every other refusal keeps the id. */
export const nextPressIsNew = (words: string | null | undefined) => Boolean(words?.startsWith(SAVED_ALREADY));

const FRESH = 'sent-once:fresh';

/** Tells the form's `SentOnceField` what the answer was: saved (null) or refused with these words. */
export function sentHeard(form: EventTarget | null, words: string | null): void {
  if (form && (words === null || nextPressIsNew(words))) form.dispatchEvent(new Event(FRESH));
}

/** Runs `renew` when the form was saved (it is emptied) or its next press is a new record. */
export function onFreshSheet(form: EventTarget, renew: () => void): () => void {
  // A refused form cancels the reset to keep what was typed (`lib/safe-form.ts`), so it is read once everybody heard it.
  const onReset = (e: Event) => setTimeout(() => e.defaultPrevented || renew(), 0);
  form.addEventListener('reset', onReset);
  form.addEventListener(FRESH, renew);
  return () => {
    form.removeEventListener('reset', onReset);
    form.removeEventListener(FRESH, renew);
  };
}

/** One of this file's sentences: a caller that hides other errors passes these on. */
export const isRepeatWords = (words: string) => nextPressIsNew(words) || words === PARTLY || words === UNREAD;
