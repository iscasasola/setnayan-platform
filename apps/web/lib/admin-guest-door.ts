/**
 * 🚪 THE ADMIN AT THE DOOR — check a guest in, undo it, or reissue their QR, from the admin event page.
 *
 * ── WHY (admin support audit, 10 Dec 2026; owner "Yes, build both") ─────────────────────────────────────────────
 * On the day, the hosts' check-in desk is the only thing that could check a guest in or replace a guest's QR. When
 * the desk could not run (no signal at the venue, the helper's phone dead, a guest who lost the phone holding their
 * code), support could only tell the couple to try again. The database already allowed an admin to do both —
 * `guest_checkins_member_manage` admits `is_admin()`, and `rotate_guest_qr_token` types an admin caller as 'admin' —
 * and nothing in the console called either. These are the two buttons.
 *
 * Pure: the intents, the audit action keys, and the words. The writes live in `admin-guest-door.server.ts`.
 * Held by `admin-guest-door.test.ts`.
 */

/** The three intents, posted to `setEventFaceMode` (the server-action budget is at its ceiling; see that action). */
export const DOOR_INTENTS = ['guest_check_in', 'guest_undo_check_in', 'guest_reissue_qr'] as const;
export type DoorIntent = (typeof DOOR_INTENTS)[number];

export function isDoorIntent(v: unknown): v is DoorIntent {
  return typeof v === 'string' && (DOOR_INTENTS as readonly string[]).includes(v);
}

/** `admin_audit_log.action` per intent. Recorded in area 'help' (the support desk). */
export const DOOR_AUDIT_ACTION: Record<DoorIntent, string> = {
  guest_check_in: 'guest_checked_in_by_admin',
  guest_undo_check_in: 'guest_check_in_undone_by_admin',
  guest_reissue_qr: 'guest_qr_reissued_by_admin',
};

/** The admin area these sit in, and the level they need. Support work: Help & messages · basic. */
export const DOOR_AREA = 'help' as const;
export const DOOR_LEVEL = 'basic' as const;

/**
 * A reissue carries a reason: the old code dies for good, and `guest_qr_rotations.reason` keeps it beside the rotation.
 * Tapped from these, never typed — only a listed reason is accepted.
 */
export const REISSUE_REASONS = ['Lost phone', 'Code shared by mistake', 'Pass printed wrong', 'Other'] as const;

export function cleanReason(raw: unknown): string | null {
  return typeof raw === 'string' && (REISSUE_REASONS as readonly string[]).includes(raw) ? raw : null;
}

/** The outcomes the page says in its banner. Check in, undo and "already" are said by the Door's toast (DOOR_TOAST). */
export const DOOR_NOTICE: Record<string, string> = {
  guest_qr_reissued:
    'New QR made. The old code and old links no longer work. Send the new link below to the guest or the hosts.',
};

export const DOOR_ERROR: Record<string, string> = {
  door_not_allowed: 'Your admin areas do not include Help & messages, so nothing changed.',
  door_missing_guest: 'No guest was named, so nothing changed.',
  door_guest_not_on_event: 'That guest is not on this event’s list (or was removed). Nothing changed.',
  door_guest_read_failed: 'Couldn’t read that guest. Nothing changed — try again.',
  door_not_confirmed: 'Not confirmed yet — the couple hasn’t accepted this request, so the door would refuse it too.',
  door_check_in_failed: 'The database refused the check-in. Nothing changed.',
  door_undo_failed: 'The database refused the undo. Nothing changed.',
  door_undo_nothing: 'That guest was not checked in, so there was nothing to undo.',
  door_reason_missing: 'Pick why the QR is being replaced. Nothing changed.',
  door_reissue_not_authorized:
    'The database did not accept you as an admin for this, so the QR was not replaced. Ask the owner to check your account.',
  door_reissue_failed: 'The QR could not be replaced. The old code still works.',
};

/** The rotate RPC's answer, mapped to an outcome code. Anything unknown is a failure, never a success. */
export function reissueOutcome(res: { ok?: boolean; reason?: string } | null | undefined): string {
  if (res?.ok === true) return 'guest_qr_reissued';
  if (res?.reason === 'not_found') return 'door_guest_not_on_event';
  if (res?.reason === 'not_authorized') return 'door_reissue_not_authorized';
  return 'door_reissue_failed';
}

/**
 * ⚡ CHECK IN AND UNDO HAPPEN AT ONCE, WITH UNDO IN THE TOAST (owner ruling 19, admin people search, 2026-12-11:
 * "Check in and Undo: do it at once, with Undo in the toast? — Yes, at once." The house rule: ask only for what
 * cannot be undone). Replace QR cannot be undone, so it still asks, with a reason.
 *
 * These outcomes come back as `?door=<outcome>&guest=<id>`, NOT `?saved=`: the app-wide param toast reads `saved`
 * and would draw a second, generic "Saved — guest_checked_in" toast, and the page's tinted banner a third message.
 * Only the Door's own toast reads `door`.
 */
export const DOOR_TOAST_PARAM = 'door' as const;

export type DoorToastOutcome = 'guest_checked_in' | 'guest_check_in_undone' | 'guest_already_checked_in';

/** What the toast says, and the intent its Undo posts (null: nothing to undo). */
export const DOOR_TOAST: Record<DoorToastOutcome, { words: (name: string) => string; undo: DoorIntent | null }> = {
  guest_checked_in: { words: (name) => `${name} checked in`, undo: 'guest_undo_check_in' },
  guest_check_in_undone: { words: (name) => `${name}: check-in undone`, undo: 'guest_check_in' },
  guest_already_checked_in: { words: (name) => `${name} was already checked in`, undo: null },
};

export function isDoorToastOutcome(v: unknown): v is DoorToastOutcome {
  return typeof v === 'string' && Object.hasOwn(DOOR_TOAST, v);
}

/** The search typed in the Door, carried through a check-in so the rows stay on screen. Same shape the page reads. */
export function cleanDoorFind(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
}

/** The name parts a Door search matches against (every part of the name, as the admin reads it). */
export const DOOR_NAME_COLUMNS = ['display_name', 'first_name', 'middle_name', 'last_name'] as const;

/**
 * The Door's search as words, for a match on the SERVER over every guest (post-merge review of #8982: the search ran
 * over the face list's first 1,000 guests and said "no match" for a guest on a bigger list). Characters PostgREST reads
 * as syntax inside an `or=` filter, and LIKE's own wildcards, are dropped, so a typed name can never change the
 * filter. At most 4 words.
 */
export function doorSearchWords(find: string): string[] {
  return find
    .replace(/[,.()*%_\\"':]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0)
    .slice(0, 4);
}

/** One word, in any part of the name. */
export function doorWordFilter(word: string): string {
  return DOOR_NAME_COLUMNS.map((c) => `${c}.ilike.*${word}*`).join(',');
}

/** The whole search as ONE PostgREST `or=` value: every word (and), each in some part of the name (or). */
export function doorNameFilter(words: readonly string[]): string {
  return `and(${words.map((w) => `or(${doorWordFilter(w)})`).join(',')})`;
}

/**
 * ↩ UNDOING AN UNDO PUTS THE CHECK-IN BACK AS IT WAS (post-merge review of #8982). The toast's Undo after "check-in
 * undone" used to stamp a NEW check-in at the moment of the second tap: the guest's real arrival time, method and
 * who checked them in were lost. Now that Undo says `restore`, and the server puts the deleted row back — but only
 * when THIS admin's latest Door audit row for this guest is that undo, from the last few minutes. Anything else (an
 * old undo, someone else's, a check-in since) stamps now, as a plain Check in does.
 */
export const DOOR_RESTORE_PARAM = 'restore' as const;
export const DOOR_RESTORE_WINDOW_MS = 10 * 60 * 1000;

export type DoorAuditRow = {
  action: string | null;
  actor_user_id: string | null;
  created_at: string | null;
  before_json: unknown;
};

export type RestoredCheckIn = { checked_in_at: string; method: string | null; checked_in_by_user_id: string | null };

export function checkInToRestore(latest: DoorAuditRow | null | undefined, adminUserId: string, nowMs: number): RestoredCheckIn | null {
  if (!latest || latest.action !== DOOR_AUDIT_ACTION.guest_undo_check_in || latest.actor_user_id !== adminUserId) return null;
  const at = latest.created_at ? Date.parse(latest.created_at) : NaN;
  if (!Number.isFinite(at) || nowMs - at > DOOR_RESTORE_WINDOW_MS || at > nowMs + 60_000) return null;
  const before = latest.before_json as { checked_in_at?: unknown; method?: unknown; checked_in_by_user_id?: unknown } | null;
  const was = typeof before?.checked_in_at === 'string' ? before.checked_in_at : null;
  if (!was || !Number.isFinite(Date.parse(was))) return null;
  return {
    checked_in_at: was,
    method: typeof before?.method === 'string' ? before.method : null,
    checked_in_by_user_id: typeof before?.checked_in_by_user_id === 'string' ? before.checked_in_by_user_id : null,
  };
}
