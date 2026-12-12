/**
 * admin-help/event.test.ts — the event record's help acts keep their promises (owner 11 Dec 2026, "ADMIN FIND AND
 * HELP ANYONE" rulings 20–25; drawing board 4, `record-event.html`).
 *
 *   1. Every op has a gate, an audit action and a sentence for every outcome it can land on.
 *   2. A reason is tapped from the act's own list; Other needs a note; anything else is refused.
 *   3. The handler asks the admin area BEFORE it reads or writes anything.
 *   4. Each act goes through the HOST'S OWN shipped path (invite stamp · Set reply · restore · rename), never a copy;
 *      a reply on a finalized list is refused in words before the database is asked.
 *   5. Every write records one audit row; the hosts' email carries no link and no contact detail.
 *   6. The guest's email and mobile appear on the sheet only, and every opening is logged.
 *   7. Delete moved to the record: reason + typed name checked on the server; the Events list has no Delete.
 *   8. Photo space: no cap exists, so none is invented — the row is read-only and says so.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import {
  DELETE_REASONS,
  EVENT_DELETE_ERROR,
  EVENT_HELP_ERROR,
  EVENT_HELP_NOTICE,
  EVENT_OPS,
  EVENT_OP_AUDIT,
  EVENT_OP_GATE,
  GUEST_FIX_REASONS,
  HOSTS_TOLD,
  deleteConsequence,
  eventActReason,
  foldOfCode,
  hostsEmail,
  isEventOp,
  manilaDayStartIso,
  typedNameMatches,
} from './event';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const SERVER = read('lib/admin-help/event.server.ts');
const PAGE = read('app/admin/events/[eventId]/page.tsx');
const ACTION = read('app/admin/events/actions.ts');
const SURFACE = read('app/admin/accounts/_surfaces/events-surface.tsx');

function body(src: string, name: string): string {
  const at = src.search(new RegExp(`(?:^|\\n)(?:export )?async function ${name}\\(`));
  assert.ok(at >= 0, `${name} not found`);
  const rest = src.slice(at + 1);
  const next = rest.search(/\n(?:export )?(?:async )?function /);
  return next < 0 ? src.slice(at) : src.slice(at, at + 1 + next);
}

test('1 · every op has a gate and an audit action; unknown ops are not ops', () => {
  assert.ok(EVENT_OPS.length >= 9);
  for (const op of EVENT_OPS) {
    assert.ok(isEventOp(op));
    assert.ok(EVENT_OP_GATE[op], `${op} has no gate`);
    assert.ok(EVENT_OP_AUDIT[op], `${op} has no audit action`);
    assert.match(op, /^event\.[a-z_]+$/);
  }
  assert.equal(isEventOp('event.delete'), false, 'delete stays on deleteEvent, not on the help action');
  assert.equal(isEventOp('person.change_email'), false);
});

test('1 · every outcome the handler can land on has a sentence, and none is both', () => {
  const codes = [...SERVER.matchAll(/(?:fail|done)\('([a-z_]+)'/g)].map((m) => m[1]!);
  assert.ok(codes.length >= 25, `expected the handler's outcome codes, found ${codes.length}`);
  for (const c of codes) assert.ok(c in EVENT_HELP_NOTICE || c in EVENT_HELP_ERROR, `outcome "${c}" has no sentence`);
  for (const c of Object.keys(EVENT_HELP_NOTICE)) assert.ok(!(c in EVENT_HELP_ERROR), `"${c}" is both`);
  const refusals = [...ACTION.matchAll(/refuse\('([a-z_]+)'\)/g)].map((m) => m[1]!);
  assert.ok(refusals.length >= 4);
  for (const c of refusals) assert.ok(c in EVENT_DELETE_ERROR, `delete refusal "${c}" has no sentence`);
  // The page prints these maps.
  for (const map of ['EVENT_HELP_NOTICE', 'EVENT_HELP_ERROR', 'EVENT_DELETE_ERROR']) assert.ok(PAGE.includes(`...${map}`), `${map} is not printed`);
});

test('2 · a reason is tapped from the list; Other needs a note; anything else is refused', () => {
  assert.equal(eventActReason('event.fix_guest_reply', GUEST_FIX_REASONS[0], ''), GUEST_FIX_REASONS[0]);
  assert.equal(eventActReason('event.fix_guest_reply', 'anything typed', ''), null);
  assert.equal(eventActReason('event.fix_guest_reply', 'Other', ''), null);
  assert.equal(eventActReason('event.fix_guest_reply', 'Other', 'ok'), null, 'a 2-letter note is not a reason');
  assert.equal(eventActReason('event.fix_guest_reply', 'Other', '  wrote by email  '), 'Other: wrote by email');
  assert.equal(eventActReason('event.delete', DELETE_REASONS[1], null), DELETE_REASONS[1]);
  assert.equal(eventActReason('event.delete', GUEST_FIX_REASONS[0], null), null, 'a reason from another act is refused');
  assert.equal(eventActReason('event.change_address', null, null), null);
});

test('3 · the handler asks the area before it reads or writes', () => {
  const fn = body(SERVER, 'handleEventOp');
  const gate = fn.indexOf('adminCanRefusal(gate.area, gate.level)');
  assert.ok(gate > 0, 'no area gate');
  assert.ok(gate < fn.indexOf('createAdminClient()'), 'a client is made before the gate');
  assert.ok(gate < fn.indexOf(".from('"), 'a read runs before the gate');
  assert.ok(fn.indexOf("fail('help_reason_missing')") < fn.indexOf(".from('events')"), 'the reason is checked before the read');
});

test('4 · the host\'s own paths, never a copy — and the finalized lock is said in words', () => {
  const fn = body(SERVER, 'handleEventOp');
  for (const call of ['setGuestInvitationSent(', 'setGuestRsvp(', 'restoreDeletedGuests(', 'renameEventSlug(']) {
    assert.ok(fn.includes(call), `${call} is not used`);
  }
  assert.doesNotMatch(SERVER, /invitation_sent_at\s*:/, 'a second writer of the sent stamp');
  assert.doesNotMatch(SERVER, /\.rpc\('restore_deleted_guests'/, 'the restore must be the host\'s own function');
  const reply = fn.slice(fn.indexOf("case 'event.fix_guest_reply'"), fn.indexOf("case 'event.restore_guests'"));
  const lock = reply.indexOf("if (ev.guest_count_locked_at) return fail('help_reply_locked')");
  assert.ok(lock > 0 && lock < reply.indexOf('setGuestRsvp('), 'the lock is read first');
  const restore = fn.slice(fn.indexOf("case 'event.restore_guests'"), fn.indexOf("case 'event.change_address'"));
  const rlock = restore.indexOf("if (ev.guest_count_locked_at) return fail('help_restore_locked')");
  assert.ok(rlock > 0 && rlock < restore.indexOf('restoreDeletedGuests('), 'a finalized list takes nobody back');
});

test('5 · every write records one audit row; the hosts email is one per act and leaks nothing', () => {
  const fn = body(SERVER, 'handleEventOp');
  const audits = (fn.match(/await audit\(admin, \{[\s\S]*?action: EVENT_OP_AUDIT\[op\]/g) ?? []).length;
  assert.equal(audits, EVENT_OPS.length, `expected one audit per op (${EVENT_OPS.length}), found ${audits}`);
  const told = (fn.match(/tellHosts\(/g) ?? []).length;
  assert.equal(told, HOSTS_TOLD.size, 'each act the hosts own tells them once');
  assert.match(body(SERVER, 'audit'), /from\('admin_audit_log'\)\.insert/);
  const mail = hostsEmail({ op: 'event.fix_guest_reply', eventName: 'Ana & Ben', reason: 'Typed wrong', change: 'Maria Cruz: reply set to Coming.' });
  assert.doesNotMatch(mail.text, /https?:\/\/|@/, 'no link and no address in the hosts email');
  assert.match(mail.text, /Why: Typed wrong/);
  assert.match(mail.text, /Maria Cruz: reply set to Coming\./);
});

test('6 · contact shows on the sheet only, and every opening is logged', () => {
  const sheetAt = PAGE.indexOf('<GuestSheet');
  assert.ok(sheetAt > 0, 'no guest sheet');
  for (const field of ['sheet.email', 'sheet.mobile']) {
    const at = PAGE.indexOf(field);
    assert.ok(at > sheetAt, `${field} is drawn outside the sheet`);
  }
  assert.match(PAGE, /after\(\(\) => logGuestSheetOpened\(admin, \{ adminUserId, eventId, guestId: sheetGuestId \}\)\)/);
  assert.match(body(SERVER, 'logGuestSheetOpened'), /GUEST_SHEET_OPENED_ACTION/);
  assert.doesNotMatch(PAGE, /\.from\('guests'\)\s*\.select\([^)]*email/, 'the page must not read guest email itself');
});

test('7 · delete lives on the record: reason and typed name are checked on the server', () => {
  const fn = body(ACTION, 'deleteEvent');
  const del = fn.indexOf(".from('events').delete()");
  for (const check of ["refuse('delete_reason_missing')", "refuse('delete_name_mismatch')", "refuse('delete_not_allowed')"]) {
    const at = fn.indexOf(check);
    assert.ok(at > 0 && at < del, `${check} must come before the delete`);
  }
  assert.match(fn, /buildEventDeleteAuditRow\(\{[^}]*reason/, 'the reason goes on the audit row');
  assert.doesNotMatch(SURFACE, /deleteEvent|Trash2/, 'the Events list must not carry a Delete');
  assert.match(PAGE, /action=\{deleteEvent\}/);
  assert.match(PAGE, /(?:field)?[nN]ame="typed_name"/, "the typed name posts as typed_name (TypedRow fieldName)");
  assert.equal(typedNameMatches(' ana  &  ben ', 'Ana & Ben'), true);
  assert.equal(typedNameMatches('Ana', 'Ana & Ben'), false);
  assert.equal(typedNameMatches('x', null), false);
  assert.equal(typedNameMatches('', ''), false);
});

test('7 · the delete words keep Setnayan\'s money first, and say an unread check', () => {
  assert.match(deleteConsequence({ paidSuppliers: 3, setnayanMoney: ['2 settled bills paid to Setnayan'] })[0]!, /2 settled bills paid to Setnayan/);
  assert.match(deleteConsequence({ paidSuppliers: null, setnayanMoney: null }).join(' '), /could not check what was paid[\s\S]*could not read this event’s paid suppliers/);
  assert.doesNotMatch(deleteConsequence({ paidSuppliers: 0, setnayanMoney: [] }).join(' '), /paid supplier/);
});

test('8 · photo space: no cap exists, so none is invented', () => {
  assert.match(PAGE, /no daily cap is set, so there is nothing to raise/);
  assert.doesNotMatch(PAGE, /label="Raise"/, 'a Raise button over a cap that does not exist');
  assert.match(manilaDayStartIso(new Date('2026-12-12T15:30:00Z')), /^2026-12-11T16:00:00\.000Z$/);
  assert.match(manilaDayStartIso(new Date('2026-12-12T17:30:00Z')), /^2026-12-12T16:00:00\.000Z$/);
});

test('the fold an outcome belongs to opens itself', () => {
  assert.equal(foldOfCode('help_reply_locked'), 'sheet');
  assert.equal(foldOfCode('help_guests_restored'), 'guests');
  assert.equal(foldOfCode('help_address_taken'), 'settings');
  assert.equal(foldOfCode('help_drive_retried'), 'jobs');
  assert.equal(foldOfCode('delete_name_mismatch'), 'danger');
  assert.equal(foldOfCode('face_mode_on'), null);
});
