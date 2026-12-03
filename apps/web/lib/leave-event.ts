/**
 * 🚪 LEAVE THIS EVENT · ‹ SETNAYAN — the words and the rules (owner, 3 Dec 2026: *"when we open the event hub. there is
 * no exit. and also no option to uninvite myself? or leave that event."* → *"Approve as is"* on
 * `prototypes/event_hub_exit_and_leave_2026-12-03_fable.html`; specs DECISION_LOG 2026-12-03 "A WAY OUT OF THE EVENT
 * HUB, AND "LEAVE THIS EVENT" ON ME").
 *
 *   · The way out: "‹ SETNAYAN" in the top-left corner of every page of the event, for a SIGNED-IN MEMBER only. It
 *     always opens their own Home (`HOME_FROM_THE_HUB`), never "the page before".
 *   · Leave this event: the third pill at the foot of Me, for a signed-in member who holds this seat and is NOT a host,
 *     before the day only (`leaveIsOffered`). The reply becomes Can't make it, the seat is freed, the event leaves
 *     Home; the invitation link brings them back with a fresh reply.
 *
 * PURE: the server action (`lib/account-autosurface-actions.ts` · `leaveEvent`) and the page both read these, so the
 * offer and the guard can never disagree. 🔒 lib/leave-event.test.ts
 */

/** Where the way out goes — the person's own Home, the switcher's `?hub=1` (it always wins over the auto-jump). */
export const HOME_FROM_THE_HUB = '/dashboard?hub=1';

/** The way out's words (drawing frame 1). */
export const WAY_OUT_WORD = 'SETNAYAN';
export const WAY_OUT_LABEL = 'Back to your Setnayan Home';
export const WAY_OUT_GOING = 'Opening your Home…';

/** Home's one-shot "You left <event>." — the event's id rides the address; Home reads the name from the person's OWN
 *  (now hidden) membership, so the address cannot make Home name an event that is not theirs. */
export const LEFT_EVENT_PARAM = 'left_event';

export function homeAfterLeaving(eventId: string): string {
  return `${HOME_FROM_THE_HUB}&${LEFT_EVENT_PARAM}=${encodeURIComponent(eventId)}`;
}

/** How the event is called in the leave words: "Maria & Jose’s wedding" for a wedding, its own name otherwise. */
export function eventCalled(displayName: string | null | undefined, eventType: string | null | undefined): string {
  const name = (displayName ?? '').trim() || 'this event';
  if (name === 'this event') return name;
  return !eventType || eventType === 'wedding' ? `${name}’s wedding` : name;
}

/** Home's line after leaving (drawing frame 5). */
export function leftEventLine(called: string): string {
  return `You left ${called}.`;
}

/** The leave box's words (drawing frame 4), word for word. */
export const LEAVE_EVENT_TITLE = 'Leave this event?';
export function leaveEventLead(called: string): string {
  return `You stop being a guest at ${called}.`;
}
/** "Maria & Jose" on a wedding; "the hosts" anywhere the event's name is not the people who invited you. */
export function replyGoesTo(displayName: string | null | undefined, eventType: string | null | undefined): string {
  const name = (displayName ?? '').trim();
  return name && (!eventType || eventType === 'wedding') ? name : 'the hosts';
}
export const LEAVE_EVENT_CHATS = 'You leave this event’s chats.';
export const LEAVE_EVENT_HOME = 'The event leaves your Home. Your invitation link brings you back.';
export const LEAVE_EVENT_REFUSED = 'You did not leave the event just now. Try again.';
export function leavingLine(called: string): string {
  return `Leaving ${called}…`;
}

/**
 * Is "Leave this event" offered? Every condition is the ruling's:
 *   · signed in, and the seat drawn is the account's OWN (`ownSeat`) — a pass held for somebody else never leaves;
 *   · not a host (a couple / coordinator member or an accepted co-host — `isSignedInEventHost`);
 *   · before the day: strictly before The Day opens at the venue (the one clock, `theDayWindow`). An event with no
 *     date has no day yet, so it is "before".
 *   · never in the Maker's canvas.
 */
export function leaveIsOffered(f: {
  signedIn: boolean;
  ownSeat: boolean;
  isHost: boolean;
  canvas: boolean;
  dayOpensMs: number;
  nowMs: number;
}): boolean {
  if (!f.signedIn || !f.ownSeat || f.isHost || f.canvas) return false;
  return !Number.isFinite(f.dayOpensMs) || f.nowMs < f.dayOpensMs;
}

/** The way out shows to a signed-in member of THIS event (any `event_members` row of theirs), and never to a visitor
 *  Discover sent (they keep their own ‹ Discover) or in the Maker's canvas. */
export function wayOutShows(f: { signedIn: boolean; member: boolean; canvas: boolean }): boolean {
  return f.signedIn && f.member && !f.canvas;
}

/** Under "You left <event>.", their own note, kept for them only (`event_leave_notes`). */
export const leftNoteLine = (note: string): string => `Your note, for you only: “${note}”`;
