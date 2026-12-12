/**
 * admin-guest-door.test.ts — the admin's door buttons (check in · undo · reissue QR) hold their promises.
 *
 *   1. The words: every outcome has a sentence, and the RPC's answers map to the right one (an unknown answer is a
 *      failure, never "New QR made").
 *   2. The gate comes FIRST in the action: Help & messages · basic is asked before any door write.
 *   3. Check-in keeps the door's rule (a request the couple has not accepted is refused) and "already" is not a write.
 *   4. Undo only says "undone" when a row came back.
 *   5. The reissue goes through `rotate_guest_qr_token` on the admin's OWN session (so the database types it 'admin'
 *      and keeps the reason), and the guest's email carries no token and no link.
 *   6. Every door write records an `admin_audit_log` row.
 *   7. The page never lists guests with buttons without a search, and shows a new link only after a reissue.
 *   8. Ruling 19 (owner 11 Dec 2026): Check in and Undo happen AT ONCE — no ask-first dialog — and the status line
 *      (the toast here; the app's toast has no buttons) names the guest and carries the opposite act. Replace QR keeps
 *      its confirm and its tapped reason.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import {
  DOOR_AUDIT_ACTION,
  DOOR_ERROR,
  DOOR_INTENTS,
  DOOR_NOTICE,
  DOOR_UNDO_OF,
  cleanReason,
  REISSUE_REASONS,
  isDoorIntent,
  reissueOutcome,
} from '@/lib/admin-guest-door';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const SERVER = read('lib/admin-guest-door.server.ts');
const ACTION = read('app/admin/events/actions.ts');
const PAGE = read('app/admin/events/[eventId]/page.tsx');

/** The body of `function <name>(` up to the next top-level function. */
function body(src: string, name: string): string {
  const at = src.search(new RegExp(`(?:^|\\n)(?:export )?async function ${name}\\(`));
  assert.ok(at >= 0, `${name} not found`);
  const rest = src.slice(at + 1);
  const next = rest.search(/\n(?:export )?(?:async )?function /);
  return next < 0 ? src.slice(at) : src.slice(at, at + 1 + next);
}

test('1 · every outcome the server can answer has a sentence, and none is both', () => {
  const codes = [...SERVER.matchAll(/return '([a-z_]+)';/g)].map((m) => m[1]!);
  assert.ok(codes.length >= 8, `expected the server's outcome codes, found ${codes.length}`);
  for (const c of codes) {
    assert.ok(c in DOOR_NOTICE || c in DOOR_ERROR, `outcome "${c}" has no sentence on the page`);
  }
  for (const c of Object.keys(DOOR_NOTICE)) assert.ok(!(c in DOOR_ERROR), `"${c}" is both a notice and an error`);
});

test('1 · the rotate answer maps to the true outcome; anything unknown is a failure', () => {
  assert.equal(reissueOutcome({ ok: true }), 'guest_qr_reissued');
  assert.equal(reissueOutcome({ ok: false, reason: 'not_found' }), 'door_guest_not_on_event');
  assert.equal(reissueOutcome({ ok: false, reason: 'not_authorized' }), 'door_reissue_not_authorized');
  assert.equal(reissueOutcome({ ok: false, reason: 'rate_limited' }), 'door_reissue_failed');
  assert.equal(reissueOutcome(null), 'door_reissue_failed');
  assert.equal(reissueOutcome({}), 'door_reissue_failed');
});

test('1 · intents and reasons', () => {
  for (const i of DOOR_INTENTS) {
    assert.ok(isDoorIntent(i));
    assert.ok(DOOR_AUDIT_ACTION[i], `${i} has no audit action`);
  }
  assert.equal(isDoorIntent('reopen_guest_list'), false);
  assert.equal(isDoorIntent(null), false);
  assert.equal(cleanReason(''), null);
  assert.equal(cleanReason('anything typed'), null);
  assert.equal(cleanReason(null), null);
  for (const r of REISSUE_REASONS) assert.equal(cleanReason(r), r);
});

test('2 · the area gate comes before every door write in the action', () => {
  const fn = body(ACTION, 'setEventFaceMode');
  const gate = fn.indexOf('adminCanRefusal(DOOR_AREA, DOOR_LEVEL)');
  assert.ok(gate > 0, 'the door intents are not gated by area');
  for (const call of ['adminCheckInGuest(', 'adminUndoCheckIn(', 'adminReissueGuestQr(']) {
    const at = fn.indexOf(call);
    assert.ok(at > gate, `${call} runs before (or without) the area gate`);
  }
  // A reissue without a reason never reaches the database.
  assert.ok(fn.indexOf("backToDoor('door_reason_missing')") < fn.indexOf('adminReissueGuestQr('));
});

test('3 · check-in keeps the door rule, and "already" writes nothing', () => {
  const fn = body(SERVER, 'adminCheckInGuest');
  assert.ok(fn.indexOf("doorVerdict(") < fn.indexOf(".from('guest_checkins')"), 'the confirmed-request rule must come first');
  assert.match(fn, /'23505'[\s\S]*?return 'guest_already_checked_in'/);
  assert.match(fn, /method: 'manual_search'/);
  assert.match(fn, /checked_in_by_user_id: adminUserId/);
});

test('4 · undo says "undone" only when a row came back', () => {
  const fn = body(SERVER, 'adminUndoCheckIn');
  assert.match(fn, /\.delete\(\)[\s\S]*?\.select\(/);
  assert.ok(fn.indexOf("return 'door_undo_nothing'") < fn.indexOf("return 'guest_check_in_undone'"));
});

test('5 · the reissue uses the audited RPC on the admin session; the email leaks nothing', () => {
  const fn = body(SERVER, 'adminReissueGuestQr');
  assert.match(fn, /const supabase = await createClient\(\);[\s\S]*supabase\.rpc\('rotate_guest_qr_token', \{ p_guest_id: guestId, p_reason: reason \}\)/);
  assert.doesNotMatch(fn, /admin\.rpc\(/, 'a service-role call would not be typed as admin by the database');
  const mail = body(SERVER, 'sendQrReplacedBySupportNotice');
  assert.doesNotMatch(mail, /qr_token|buildInvitationUrl|https?:\/\//, 'the notice must carry no code and no link');
});

test('6 · every door write records an admin_audit_log row', () => {
  for (const [name, intent] of [
    ['adminCheckInGuest', 'guest_check_in'],
    ['adminUndoCheckIn', 'guest_undo_check_in'],
    ['adminReissueGuestQr', 'guest_reissue_qr'],
  ] as const) {
    assert.match(body(SERVER, name), new RegExp(`await audit\\(admin, '${intent}'`), `${name} writes no audit row`);
  }
  assert.match(body(SERVER, 'audit'), /from\('admin_audit_log'\)\.insert/);
});

test('7 · the page acts on a searched guest only, and shows a link only after a reissue', () => {
  assert.match(PAGE, /find\.length >= 2 && faceRows !== null/);
  assert.match(PAGE, /doorMatches\.slice\(0, DOOR_MATCH_CAP\)/);
  assert.match(PAGE, /sp\.saved === 'guest_qr_reissued' && sp\.guest && UUID_RE\.test\(sp\.guest\)/);
  for (const intent of DOOR_INTENTS) assert.ok(PAGE.includes(`value="${intent}"`), `no button posts ${intent}`);
});

test('8 · check in and undo happen at once; the status line offers the opposite act', () => {
  // No ask-first dialog on either (PR #8982 had them; ruling 19 removed them).
  assert.doesNotMatch(PAGE, /Check this guest in\?|Undo this check-in\?/, 'an ask-first dialog came back');
  for (const intent of ['guest_check_in', 'guest_undo_check_in'] as const) {
    const at = PAGE.indexOf(`value="${intent}"`);
    const before = PAGE.slice(Math.max(0, at - 400), at);
    assert.match(before, /<form action=\{setEventFaceMode\}>/, `${intent} must post from a plain form, at once`);
    assert.doesNotMatch(before.slice(before.lastIndexOf('<form')), /ConfirmForm/, `${intent} sits in a ConfirmForm`);
  }
  // Replace QR still asks, with its reason.
  assert.match(PAGE, /title="Replace this guest's QR\?"/);
  // The opposite act, per outcome — and every one of them is a real door intent.
  assert.equal(DOOR_UNDO_OF.guest_checked_in, 'guest_undo_check_in');
  assert.equal(DOOR_UNDO_OF.guest_already_checked_in, 'guest_undo_check_in');
  assert.equal(DOOR_UNDO_OF.guest_check_in_undone, 'guest_check_in');
  for (const [code, intent] of Object.entries(DOOR_UNDO_OF)) {
    assert.ok(code in DOOR_NOTICE, `${code} is not a door notice`);
    assert.ok(isDoorIntent(intent), `${intent} is not a door intent`);
  }
  assert.match(PAGE, /data-admin-door-status=""[\s\S]*?<input type="hidden" name="intent" value=\{doorUndo\} \/>/);
  // The action carries the guest back on every door landing, so the line can name them.
  const fn = body(ACTION, 'setEventFaceMode');
  assert.doesNotMatch(fn, /intent === 'guest_reissue_qr' \? `&guest=/, 'only a reissue carried the guest back');
});
