/**
 * 🧰 THE EVENT RECORD'S HELP ACTS — op names, who may run them, their tapped reasons, the outcome words, and the one
 * email the hosts get per act. Pure: the page, the handler (`event.server.ts`) and the test all read this file.
 *
 * Owner, 11 Dec 2026 (specs DECISION_LOG "ADMIN FIND AND HELP ANYONE", rulings 19–25; drawing board 4,
 * `record-event.html`): on `/admin/events/[eventId]` admin may open a guest (contact shown on the sheet only, every
 * opening logged), send a guest's invite again, fix a guest's name, group or reply, restore removed guests, change
 * the event's address, who can see its Event Hub and whether it is archived — each with a reason, the hosts told by
 * one email per act — and delete the event from its record (a reason and the typed event name).
 *
 * Every op posts to the ONE action `adminFindAndHelp` (`app/admin/find-and-help-actions.ts`) as `op = event.<verb>`.
 */

import type { AdminArea, AdminLevel } from '@/lib/admin/areas';
import { EVENT_VISIBILITIES, type EventVisibility } from '@/lib/event-visibility';

/** Every event op, by its posted name. */
export const EVENT_OPS = [
  'event.resend_invite',
  'event.fix_guest_name',
  'event.fix_guest_group',
  'event.fix_guest_reply',
  'event.restore_guests',
  'event.change_address',
  'event.set_visibility',
  'event.set_archived',
  'event.drive_retry',
] as const;
export type EventOp = (typeof EVENT_OPS)[number];

export function isEventOp(v: unknown): v is EventOp {
  return typeof v === 'string' && (EVENT_OPS as readonly string[]).includes(v);
}

/**
 * The admin area and level each op needs. Guest work and a job retry are support work (Help & messages · basic).
 * The event's own settings — its public address, who can open its Event Hub, its archive state — change what every
 * guest and stranger sees, so they ask Help & messages · escalated.
 */
export const EVENT_OP_GATE: Record<EventOp, { area: AdminArea; level: AdminLevel }> = {
  'event.resend_invite': { area: 'help', level: 'basic' },
  'event.fix_guest_name': { area: 'help', level: 'basic' },
  'event.fix_guest_group': { area: 'help', level: 'basic' },
  'event.fix_guest_reply': { area: 'help', level: 'basic' },
  'event.restore_guests': { area: 'help', level: 'basic' },
  'event.change_address': { area: 'help', level: 'escalated' },
  'event.set_visibility': { area: 'help', level: 'escalated' },
  'event.set_archived': { area: 'help', level: 'escalated' },
  'event.drive_retry': { area: 'help', level: 'basic' },
};

/** `admin_audit_log.action` per op (area 'help'). */
export const EVENT_OP_AUDIT: Record<EventOp, string> = {
  'event.resend_invite': 'guest_invite_resent_by_admin',
  'event.fix_guest_name': 'guest_name_fixed_by_admin',
  'event.fix_guest_group': 'guest_group_fixed_by_admin',
  'event.fix_guest_reply': 'guest_reply_fixed_by_admin',
  'event.restore_guests': 'guests_restored_by_admin',
  'event.change_address': 'event_address_changed_by_admin',
  'event.set_visibility': 'event_visibility_changed_by_admin',
  'event.set_archived': 'event_archive_changed_by_admin',
  'event.drive_retry': 'event_drive_copies_retried_by_admin',
};

/** Opening a guest's sheet shows their email and mobile, so every opening is one audit row (ruling 20). */
export const GUEST_SHEET_OPENED_ACTION = 'guest_contact_viewed_by_admin';

/** Ops that change something the hosts own — each sends the hosts ONE email (rulings 21 · 23). A retry does not. */
export const HOSTS_TOLD: ReadonlySet<EventOp> = new Set<EventOp>([
  'event.resend_invite',
  'event.fix_guest_name',
  'event.fix_guest_group',
  'event.fix_guest_reply',
  'event.restore_guests',
  'event.change_address',
  'event.set_visibility',
  'event.set_archived',
]);

/** The ops that ask for a reason. Try again is safe and asks nothing (drawing: "they ask nothing"). */
export const NEEDS_REASON: ReadonlySet<EventOp> = HOSTS_TOLD;

/**
 * Tapped reasons, per kind of act — never typed, except "Other", which needs a short note. The first is picked by
 * default, so a reason always goes.
 */
export const GUEST_FIX_REASONS = ['Host asked for help', 'Guest wrote to support', 'Typed wrong', 'Other'] as const;
export const SETTINGS_REASONS = ['Host asked for help', 'Privacy request', 'Safety concern', 'Other'] as const;
export const DELETE_REASONS = ['Host asked to delete it', 'Duplicate event', 'Test or spam event', 'Other'] as const;

export const OTHER_REASON = 'Other';

/** The reasons an op offers. */
export function reasonsFor(op: EventOp | 'event.delete'): readonly string[] {
  if (op === 'event.delete') return DELETE_REASONS;
  if (op === 'event.change_address' || op === 'event.set_visibility' || op === 'event.set_archived') return SETTINGS_REASONS;
  return GUEST_FIX_REASONS;
}

/**
 * The reason that is recorded: a listed reason as tapped, or "Other: <note>" when Other carries a 3–200 character
 * note. Anything else (an unlisted word, Other with no note) → null, and the act is refused.
 */
export function eventActReason(op: EventOp | 'event.delete', picked: unknown, note: unknown): string | null {
  if (typeof picked !== 'string') return null;
  const list = reasonsFor(op);
  if (!list.includes(picked)) return null;
  if (picked !== OTHER_REASON) return picked;
  const n = typeof note === 'string' ? note.replace(/\s+/g, ' ').trim() : '';
  return n.length >= 3 && n.length <= 200 ? `${OTHER_REASON}: ${n}` : null;
}

/** Replies admin may set for the host — the same four the host's own Set reply takes. */
export const FIXABLE_REPLIES = ['attending', 'declined', 'pending'] as const;
export type FixableReply = (typeof FIXABLE_REPLIES)[number];
export function isFixableReply(v: unknown): v is FixableReply {
  return typeof v === 'string' && (FIXABLE_REPLIES as readonly string[]).includes(v);
}

/** The visibilities admin may set — exactly the stored allow-list (`lib/event-visibility.ts`). */
export function isEventVisibility(v: unknown): v is EventVisibility {
  return typeof v === 'string' && (EVENT_VISIBILITIES as readonly string[]).includes(v);
}

/** A guest's name part: trimmed, at most 80 characters. Empty → null. */
export function cleanNamePart(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return s.slice(0, 80);
}

/**
 * Delete event (ruling 24): the typed name must be the event's name as stored, compared without case or extra
 * spaces. Server-checked against the row it read — never against a posted copy of the name.
 */
export function typedNameMatches(typed: unknown, storedName: string | null | undefined): boolean {
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
  if (typeof typed !== 'string' || !storedName) return false;
  const want = norm(storedName);
  return want.length > 0 && norm(typed) === want;
}

/** Every outcome code an event op can land on, and what the page prints. */
export const EVENT_HELP_NOTICE: Record<string, string> = {
  help_invite_marked: 'Marked as sent again, and the hosts were emailed. Setnayan sends nothing to the guest itself.',
  help_name_fixed: 'Name fixed. The hosts were emailed.',
  help_group_fixed: 'Group fixed. The hosts were emailed.',
  help_reply_fixed: 'Reply fixed. The hosts were emailed.',
  help_reply_same: 'That guest already had that reply. Nothing changed.',
  help_guests_restored: 'Guests restored. They are back on the list, and the hosts were emailed.',
  help_guests_restored_song_lost:
    'Guests restored, and the hosts were emailed. A song one of them asked for was taken by someone else meanwhile.',
  help_address_changed: 'Address changed. The old address forwards to the new one, and the hosts were emailed.',
  help_address_same: 'That is already the address. Nothing changed.',
  help_visibility_changed: 'Who can see the Event Hub is changed. The hosts were emailed.',
  help_archived: 'Event archived. The hosts were emailed.',
  help_unarchived: 'Event brought back from the archive. The hosts were emailed.',
  help_drive_retried: 'Drive copies tried again.',
  help_same: 'That is already how it is set. Nothing changed.',
  help_drive_nothing: 'No Drive copy on this event was waiting. Nothing to try.',
};

export const EVENT_HELP_ERROR: Record<string, string> = {
  help_not_allowed: 'Your admin areas do not allow this, so nothing changed.',
  help_reason_missing: 'Pick why. If you pick Other, write a short note. Nothing changed.',
  help_event_unread: 'Couldn’t read this event. Nothing changed. Try again.',
  help_guest_missing: 'No guest was named, or that guest is not on this event. Nothing changed.',
  help_guest_unread: 'Couldn’t read that guest. Nothing changed. Try again.',
  help_invite_no_link: 'That guest has no invitation link yet, so there is nothing to send. Nothing changed.',
  help_invite_refused: 'The invite could not be marked as sent. Nothing changed.',
  help_name_missing: 'Give a first or a last name. Nothing changed.',
  help_name_failed: 'The name could not be saved. Nothing changed.',
  help_group_missing: 'That group is not on this event. Nothing changed.',
  help_group_failed: 'The group could not be saved. The guest may be in the old group still. Reload and check.',
  help_reply_missing: 'Pick a reply. Nothing changed.',
  help_reply_locked:
    'The guest list is finalized, so replies can’t be changed. Reopen the guest list first (Guest list fold), then fix the reply.',
  help_reply_refused: 'The reply could not be saved. Nothing changed.',
  help_reply_fixed_role: 'This guest is the couple or the honoree, who always attend. Their reply cannot change.',
  help_restore_missing: 'Pick at least one removed guest. Nothing changed.',
  help_restore_locked:
    'The guest list is finalized, so nobody can be added back. Reopen the guest list first, then restore.',
  help_restore_refused: 'The database refused the restore. Nothing changed.',
  help_restore_nothing: 'Those guests were not removed (or were already back). Nothing changed.',
  help_address_invalid: 'An address is 3 to 32 small letters, numbers or hyphens. Nothing changed.',
  help_address_taken: 'That address is taken, reserved, or still forwarding for someone else. Nothing changed.',
  help_address_unverified: 'Couldn’t check whether that address is free. Nothing changed. Try again.',
  help_address_failed: 'The address could not be saved. Nothing changed.',
  help_visibility_missing: 'Pick who can see the Event Hub. Nothing changed.',
  help_visibility_failed: 'Who can see the Event Hub could not be saved. Nothing changed.',
  help_archive_failed: 'The archive state could not be saved. Nothing changed.',
  help_drive_failed: 'Couldn’t reach the event’s Drive copies. Nothing changed. Try again later.',
};

/**
 * Delete event lands here (`deleteEvent` in `app/admin/events/actions.ts`). A refused delete goes back to the record;
 * a done one goes to the Events list, where the event no longer is.
 */
export const EVENT_DELETE_ERROR: Record<string, string> = {
  delete_not_allowed: 'Removing an event needs Deletions · escalated. Nothing changed.',
  delete_reason_missing: 'Pick why the event is being deleted. If you pick Other, write a short note. Nothing changed.',
  delete_name_mismatch: 'The typed name does not match this event’s name. Nothing changed.',
  delete_event_unread: 'Couldn’t read this event before deleting it. Nothing changed.',
  delete_files_unread: 'We couldn’t delete it just now. Nothing was removed. Please try again. Problems names the table that did not answer.',
  delete_failed: 'The database refused the delete. Nothing changed.',
};

/** The words for a reply, as the host's list says them (`RSVP_LIST_WORDS`). Kept as the three admin may set. */
export const REPLY_WORDS: Record<FixableReply, string> = {
  attending: 'Coming',
  declined: 'Can’t come',
  pending: 'No reply',
};

/**
 * THE ONE EMAIL THE HOSTS GET per act (rulings 21 · 23): what changed and why. No link, no code, no contact detail of
 * the guest — only the guest's name, which the hosts already hold.
 */
export function hostsEmail(input: {
  op: EventOp;
  eventName: string;
  reason: string;
  /** What changed, in one plain line ("Maria Cruz: reply set to Coming."). */
  change: string;
}): { subject: string; text: string } {
  const subject = `Setnayan support made a change to ${input.eventName}`;
  const text = [
    'Hi,',
    '',
    `Setnayan support made this change to ${input.eventName}:`,
    '',
    input.change,
    '',
    `Why: ${input.reason}`,
    '',
    'You can see it on your event now. If you did not expect this, reply to this email and we will look at it with you.',
  ].join('\n');
  return { subject, text };
}

/**
 * THE DELETE CONSEQUENCE (moved from the Events list, ruling 24): Setnayan's own money on the event is named first,
 * because it is the part the couple cannot remove themselves; then the paid suppliers. An unread check SAYS it could
 * not check, in the direction of caution — never the reassuring sentence.
 */
export function deleteConsequence(input: {
  /** Distinct paid suppliers, or null when the read failed. */
  paidSuppliers: number | null;
  /** Lines like "2 settled bills paid to Setnayan", or null when the read failed. */
  setnayanMoney: string[] | null;
}): string[] {
  const out: string[] = [];
  if (input.setnayanMoney === null) out.push('We could not check what was paid to Setnayan on this event.');
  else if (input.setnayanMoney.length > 0)
    out.push(`It carries ${input.setnayanMoney.join(' · ')}. Deleting it ends what was bought, and no money goes back by itself.`);
  if (input.paidSuppliers === null)
    out.push('We could not read this event’s paid suppliers, so it may have orders that will lose their event link.');
  else if (input.paidSuppliers > 0)
    out.push(
      `It has ${input.paidSuppliers} paid supplier${input.paidSuppliers === 1 ? '' : 's'}. Their order rows stay but lose the event link.`,
    );
  out.push('Guests, members, seating, budget and schedule are deleted with it. Photos and files are removed from storage.');
  return out;
}

/** "2 settled bills paid to Setnayan · 1 official receipt · …" from the three counts. */
export function setnayanMoneyLines(c: { settled: number; receipts: number; unchecked: number }): string[] {
  const parts: string[] = [];
  if (c.settled > 0) parts.push(`${c.settled} settled bill${c.settled === 1 ? '' : 's'} paid to Setnayan`);
  if (c.receipts > 0) parts.push(`${c.receipts} official receipt${c.receipts === 1 ? '' : 's'}`);
  if (c.unchecked > 0) parts.push(`${c.unchecked} payment${c.unchecked === 1 ? '' : 's'} nobody has checked yet`);
  return parts;
}

/** Order statuses that mean the bill reached a paying state (as the Events list counted them). */
export const SETTLED_ORDER_STATUSES = ['paid', 'fulfilled', 'refunded', 'lapsed'] as const;

/** Manila midnight today, as an ISO instant — "today" for photo space is the event's own day in the Philippines. */
export function manilaDayStartIso(now: Date = new Date()): string {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return new Date(`${ymd}T00:00:00+08:00`).toISOString();
}

/** Bytes → "1.2 GB" (decimal GB, as storage is billed). */
export function gbWords(bytes: number): string {
  const gb = bytes / 1_000_000_000;
  return `${gb.toLocaleString('en-PH', { maximumFractionDigits: gb < 10 ? 2 : 1 })} GB`;
}

/** Which part of the record an outcome code belongs to — that fold opens itself when the page lands on the code. */
export function foldOfCode(code: string | undefined): 'sheet' | 'guests' | 'settings' | 'jobs' | 'danger' | null {
  if (!code) return null;
  if (/^help_(invite|name|group|reply|guest)_/.test(code)) return 'sheet';
  if (/^help_(restore|guests_restored)/.test(code)) return 'guests';
  if (/^help_(address|visibility|archive|archived|unarchived)/.test(code)) return 'settings';
  if (/^help_drive_/.test(code)) return 'jobs';
  if (/^delete_/.test(code)) return 'danger';
  return null;
}
