import { createHash } from 'node:crypto';

/**
 * THE HOSTS HEAR WHEN A WAY TO GIVE CHANGES (1 Jan 2027). Whoever adds, changes, shows, hides or removes one, the event's
 * other hosts get one notice in the app. Pure: the words, and how several saves become one. Who is told, and when:
 * `lib/egift-changed.server.ts`.
 *
 * 🔒 The account's name, its number and its bank are never in the notice.
 */
export const EGIFT_CHANGED_TITLE = 'Your e-gift accounts changed';

/** `both`: one person removed one and changed another within the same half hour. */
export type EgiftChange = 'changed' | 'removed' | 'both';

export function egiftChangedBody(change: EgiftChange, name: string | null): string {
  const who = name?.trim() || 'Someone';
  switch (change) {
    case 'changed':
      return `${who} changed where guests can send gifts. Please check it.`;
    case 'removed':
      return `${who} removed a way to send gifts.`;
    case 'both':
      return `${who} changed and removed ways to send gifts. Please check them.`;
  }
}

/** Several saves by one person within this time are one notice. */
export const EGIFT_NOTICE_WINDOW_MS = 30 * 60_000;

/** A removal stays said: nothing on the page shows it afterwards. */
export const egiftChangeWith = (standing: EgiftChange, now: 'changed' | 'removed'): EgiftChange => (standing === now ? now : 'both');

/** Who the notice is about, kept on its own link: a mark that names nobody. */
export const egiftChangedMark = (eventId: string, userId: string) => createHash('sha256').update(`egift|${eventId}|${userId}`).digest('hex').slice(0, 16);
export const egiftChangedParam = (mark: string, change: EgiftChange) => `changed_by=${mark}.${change}`;
export function readEgiftChanged(url: string | null | undefined): { mark: string; change: EgiftChange } | null {
  const m = /[?&]changed_by=([0-9a-f]{16})\.(changed|removed|both)$/.exec(url ?? '');
  return m ? { mark: m[1]!, change: m[2] as EgiftChange } : null;
}

const WHEN = new Intl.DateTimeFormat('en-PH', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Manila' });

export type EgiftStamp = { added_by_user_id: string | null; added_at: string | null; changed_by_user_id: string | null; changed_at: string | null };

/** "Changed by Ana Cruz · Fri, Jan 1, 9:05 AM", or "Added by …" while nobody changed it since. Null: nothing is kept. */
export function egiftStampLine(stamp: EgiftStamp | null | undefined, nameOf: (userId: string) => string | null): string | null {
  if (!stamp) return null;
  const [verb, by, at] = stamp.changed_at ? ['Changed', stamp.changed_by_user_id, stamp.changed_at] : ['Added', stamp.added_by_user_id, stamp.added_at];
  if (!at || Number.isNaN(Date.parse(at))) return null;
  const name = by ? nameOf(by) : null;
  return `${verb}${name ? ` by ${name}` : ''} · ${WHEN.format(new Date(at))}`;
}
