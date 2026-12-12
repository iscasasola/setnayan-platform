/**
 * apps/web/lib/join-door-refusal-copy.ts
 *
 * B1(b) — the join door must name the REAL reason it turned someone away.
 *
 * 🛑 THE LIE THIS FILE EXISTS TO KILL. `app/join/[eventId]/actions.ts` had two
 * gates guarding the join write: is the token itself valid, and — a SEPARATE
 * question, added later (2026-08-06) — is the event's effective visibility
 * `private`? Both redirected with the exact same `error=invalid_token`, so a
 * guest who scanned a perfectly good poster and typed a perfectly good token
 * was told:
 *
 *     "This invite link is no longer valid. Ask the couple to send you a
 *      fresh one."
 *
 * The link IS valid. The token IS valid. The event is private. Asking for "a
 * fresh one" sends the guest chasing a link that was never the problem, while
 * the actual fix — the host needs to open the event up, or send a personal
 * invite instead of the poster — never reaches anyone.
 *
 * This is the one place the refusal-reason → user-visible message mapping
 * lives for this door, so a reword can never quietly collapse the two reasons
 * back into one sentence. PURE + unit-testable. No DB, no I/O, no React.
 */

/** The event's own word for whoever is throwing it — see `event-words.ts`. */
export type JoinDoorOrganizerWords = {
  /** e.g. "the couple" · "the host" · "the family". */
  theOrganizer: string;
};

export const JOIN_DOOR_ERROR_KEYS = [
  'invalid_token',
  'event_is_private',
  'invalid_role',
  'missing_name',
  'already_member',
  'join_closed',
  'join_failed',
  // The ask-to-join request (lib/guest-requests.ts readRequestAnswers).
  'missing_answer',
  'missing_contact',
  'bad_email',
  'missing_terms',
  'too_many_attempts',
  'no_match',
  // 🎟 One QR for everyone, on a list the host has finalized (join_open_event_as_guest → 'locked').
  'list_finalized',
  // 📬 The couple's reply window (lib/reply-window.ts, owner 2026-10-14): a request carries an answer.
  'replies_not_yet',
  'replies_closed',
] as const;

export type JoinDoorErrorKey = (typeof JOIN_DOOR_ERROR_KEYS)[number];

/**
 * The refusal sentences, resolved from the event's own word for whoever is
 * throwing it (see `event-words.ts` for why there is no "host" fallback).
 *
 * `event_is_private` is its OWN code with its OWN sentence — never folded
 * back into `invalid_token`. A private event's guest is told the event is
 * private, not that their link died.
 */
export function joinDoorRefusalMessages(w: JoinDoorOrganizerWords): Record<JoinDoorErrorKey, string> {
  return {
    invalid_token: `This invite link is no longer valid. Ask ${w.theOrganizer} to send you a fresh one.`,
    event_is_private: `This event is set to private right now — ask ${w.theOrganizer} to make it visible, or to send you a personal invite instead.`,
    invalid_role: 'Please pick a valid role.',
    missing_name: `Please enter your name so ${w.theOrganizer} can find you on their list.`,
    already_member: "You're already on this event's guest list.",
    join_closed: `This event has reached its sign-up limit. Please ask ${w.theOrganizer} to add you.`,
    join_failed: `Something went wrong adding you. Please try again, or ask ${w.theOrganizer}.`,
    missing_answer: 'Please tell us whether you will be there.',
    missing_contact: `Please leave an email or a mobile number so ${w.theOrganizer} can reach you.`,
    bad_email: 'That email address does not look right — please check it.',
    missing_terms: 'Please tick that you agree to the Terms and the Privacy Notice.',
    too_many_attempts: 'Too many tries from this connection — please wait a minute and try again.',
    // 🔎 The generic-QR last-4 check (lib/find-me.ts). Never says WHICH part
    // was wrong — the name or the digits.
    no_match: `That doesn’t match. Try again, or ask ${w.theOrganizer} to confirm you.`,
    list_finalized: `The guest list is final, so no one new can be added. Please ask ${w.theOrganizer}.`,
    replies_not_yet: 'Replies are not open yet.',
    // 💬 No "Message …" line: a guest at this door has no way to message the hosts here (walk M2, `replyWindowWords`).
    replies_closed: 'Replies are closed.',
  };
}

/** Look up one refusal sentence; an unrecognised key echoes itself back
 *  (matches the previous inline fallback in `join-flow.tsx`).
 *
 *  📬 `shut` — the couple's reply window as the door reads it NOW (`replyWindowWords(replyWindow(…))`,
 *  lib/reply-window.ts, on the venue's clock). With it, a `replies_*` refusal says exactly what the Reply
 *  card says — "Replies open on Saturday, 14 November" — ONE source for the words and the date, never a
 *  date carried in the address. Without it (unread, or the window has opened since), the plain sentence. */
export function joinDoorRefusalMessage(
  errorKey: string | null | undefined,
  w: JoinDoorOrganizerWords,
  shut?: { line: string; sub: string | null } | null,
): string | null {
  if (!errorKey) return null;
  if ((errorKey === 'replies_not_yet' || errorKey === 'replies_closed') && shut) {
    return shut.sub ? `${shut.line} ${shut.sub}` : shut.line;
  }
  const messages = joinDoorRefusalMessages(w) as Record<string, string>;
  return messages[errorKey] ?? errorKey;
}
