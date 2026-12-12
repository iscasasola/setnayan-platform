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
