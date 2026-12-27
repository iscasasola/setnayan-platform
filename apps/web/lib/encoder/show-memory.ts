/**
 * Where the show's timeline stands, kept for a reload of this page.
 *
 * The desktop app goes on holding the line to YouTube while the page is loaded again, and it stamps everything on one
 * timeline that may only go forward. A page that began at zero again would have its pictures pressed onto the last
 * moment sent. So the page writes down how far it got, and the next one goes on from there, plus the time that passed.
 *
 * `sessionStorage`: it belongs to this window and goes when the app closes. It holds an event id and two numbers.
 */

const KEY = 'setnayan.show-timeline';
/** A little further than the clock says, so nothing lands on top of what was still on its way. */
export const RESUME_MARGIN_MS = 250;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const store = (): Store | null => {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null; // storage switched off: a reload then starts a new line, as before
  }
};

export function rememberShow(eventId: string, sentToMicros: number, now = Date.now(), at: Store | null = store()): void {
  try {
    at?.setItem(KEY, JSON.stringify({ eventId, sentToMicros, now }));
  } catch {
    // full or refused: the same as not having it
  }
}

export function forgetShow(at: Store | null = store()): void {
  try {
    at?.removeItem(KEY);
  } catch {
    // nothing to forget
  }
}

/** Where this event's show goes on, in microseconds; null when this window was not sending it. */
export function resumeShowAt(eventId: string, now = Date.now(), at: Store | null = store()): number | null {
  try {
    const kept = JSON.parse(at?.getItem(KEY) ?? 'null') as { eventId?: unknown; sentToMicros?: unknown; now?: unknown } | null;
    if (!kept || kept.eventId !== eventId) return null;
    if (typeof kept.sentToMicros !== 'number' || typeof kept.now !== 'number') return null;
    if (!Number.isFinite(kept.sentToMicros) || !Number.isFinite(kept.now)) return null;
    return Math.round(kept.sentToMicros + (Math.max(0, now - kept.now) + RESUME_MARGIN_MS) * 1_000);
  } catch {
    return null;
  }
}

/** When nobody can say whether the event is on air: as it last was on this page, or after a reload as remembered. */
export function showGoesOn(wasLive: boolean | null, remembered: boolean): boolean {
  return wasLive ?? remembered;
}

/** The event whose show this window was sending, when it is not this one. */
export function otherShow(eventId: string, at: Store | null = store()): string | null {
  try {
    const kept = (JSON.parse(at?.getItem(KEY) ?? 'null') as { eventId?: unknown } | null)?.eventId;
    return typeof kept === 'string' && kept !== eventId ? kept : null;
  } catch {
    return null;
  }
}
