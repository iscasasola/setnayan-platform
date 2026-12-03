/**
 * 🚚 MOVING A MISFILED GUEST SHOT — the pure half (owner 2026-12-03: *"Make a build to safely transfer them"*).
 *
 * His Papic shots from his own event (Kale & Ice) were filed to another couple's event (Ana & Miguel) under a seat
 * his account holds there — the active-pass camera bug fixed in PR #8709. The database door is
 * `papic_move_guest_captures` (migration 20271376112502); the runner is `papic-move-guest-captures.server.ts`.
 *
 * This file decides ONE thing, with no I/O: where each stored file goes. Every guest-capture file lives in its seat's
 * own folder, `papic/guest/<guest_id>/…` (the writer, `/api/papic/guest-capture`), and every sweep — compression, a
 * deleted event, a removed photo — derives which folder it may touch from the row's `guest_id`
 * (`papicGuestCaptureScope`). So a shot that moved seat but kept its old folder would be a file nothing can ever clean
 * up or compress. The file moves with the row, to the same name in the new seat's folder.
 *
 * 🛑 A key OUTSIDE the old seat's folder is not guessed at: the whole move is refused and the key is named. A shot is
 * moved with every one of its files or not at all.
 */

export const GUEST_CAPTURE_FOLDER = (guestId: string) => `papic/guest/${guestId}/`;

export type MovePlan =
  | { ok: true; map: Record<string, string> }
  | { ok: false; reason: string; keys: string[] };

/** The new name of every key — same file name, the target seat's folder. Pure. */
export function planKeyMoves(keys: readonly string[], fromGuestId: string, toGuestId: string): MovePlan {
  const from = GUEST_CAPTURE_FOLDER(fromGuestId);
  const to = GUEST_CAPTURE_FOLDER(toGuestId);
  const outside = keys.filter((k) => !k.startsWith(from) || k.length === from.length || k.includes('://'));
  if (outside.length > 0) {
    return { ok: false, reason: 'Some files are not in this seat’s own folder, so they cannot be moved safely.', keys: outside };
  }
  const map: Record<string, string> = {};
  for (const k of keys) map[k] = to + k.slice(from.length);
  return { ok: true, map };
}

/** What the database reports a move will do (preview) or did (apply). Read from the RPC's JSON. */
export type MoveSummary = {
  applied: boolean;
  fromEventId: string;
  toEventId: string;
  sameperson: boolean;
  captureIds: string[];
  shots: number;
  credits: number;
  keys: string[];
  tagsDropped: number;
  kwentoMoved: number;
  kwentoDropped: number;
  wallMoved: number;
  storyItemsDropped: number;
  chapterLinksDropped: number;
  challengeCompletionsDropped: number;
  reviewsUnlinked: number;
  oldPotGivenBack: number;
};

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export function readMoveSummary(raw: unknown): MoveSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.from_event_id !== 'string' || typeof r.to_event_id !== 'string') return null;
  return {
    applied: r.applied === true,
    fromEventId: r.from_event_id,
    toEventId: r.to_event_id,
    sameperson: r.same_person === true,
    captureIds: strs(r.capture_ids),
    shots: num(r.shots),
    credits: num(r.credits),
    keys: strs(r.keys),
    tagsDropped: num(r.tags_dropped),
    kwentoMoved: num(r.kwento_moved),
    kwentoDropped: num(r.kwento_dropped),
    wallMoved: num(r.wall_moved),
    storyItemsDropped: num(r.story_items_dropped),
    chapterLinksDropped: num(r.chapter_links_dropped),
    challengeCompletionsDropped: num(r.challenge_completions_dropped),
    reviewsUnlinked: num(r.reviews_unlinked),
    oldPotGivenBack: num(r.old_pot_given_back),
  };
}

/**
 * The database's refusals, in words an admin can act on. The codes are the prefixes the function raises with
 * (`MOVE_…:`); an unknown refusal is shown as it came, never as success.
 */
export function moveRefusalWords(message: string): string {
  const code = /MOVE_[A-Z_]+/.exec(message)?.[0];
  switch (code) {
    case 'MOVE_SEATS':
      return 'Pick two different seats.';
    case 'MOVE_REASON':
      return 'Say why you are moving them (at least 10 characters). It goes in the audit log.';
    case 'MOVE_FROM_NOT_FOUND':
      return 'The seat the shots are on was not found.';
    case 'MOVE_TO_NOT_FOUND':
      return 'The seat to move them to was not found.';
    case 'MOVE_SAME_EVENT':
      return 'Both seats are at the same event. This tool only moves shots to a different event.';
    case 'MOVE_NOT_SAME_PERSON':
      return 'The two seats are not held by the same account. Link the target seat to the same person first, or tick "a different person" if you are sure.';
    case 'MOVE_NOT_THIS_SEATS':
      return 'Some of those shots are not on this seat.';
    case 'MOVE_NOTHING':
      return 'This seat has no shots to move.';
    case 'MOVE_KEYS_MISSING':
    case 'MOVE_KEYS_OUTSIDE':
      return 'The file copies did not line up with the shots. Nothing was moved; try again.';
    case 'MOVE_PINNED':
      return 'The database kept a shot where it was. Nothing was moved.';
    default:
      return `Could not move them: ${message}`;
  }
}
