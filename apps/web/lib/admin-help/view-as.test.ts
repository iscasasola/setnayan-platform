/**
 * 👁 ADMIN "VIEW AS" HOLDS (owner 11 Dec 2026, rulings 8 · 14 · 26 and "view as 30 minutes"): read-only, timed,
 * logged, a reason, the person told.
 *
 * Pure half: the minutes, the time words, who is told, the support seat's grant. Guards on the wiring: the host path
 * opens a 'viewer' seat with no edit area; the event layout refuses an expired support seat (and ONLY a support seat —
 * an ordinary helper keeps its old invite-link date after accepting); the two view pages carry no server action and
 * no form.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DELEGATE_AREAS } from '@/lib/delegate-areas';
import {
  SUPPORT_SEAT_LABEL,
  SUPPORT_SEAT_ROLE,
  VIEW_AS_ERROR,
  VIEW_AS_NOTICE,
  cleanViewAsMinutes,
  isSessionLive,
  permissionsGrantAnyEdit,
  supportSeatPermissions,
  supportSeatStillOpen,
  timeLeftWords,
  viewAsAudience,
  viewAsEmail,
  viewAsEndsAt,
  viewAsLandingPath,
  viewAsSheetWords,
} from './view-as';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, '..', '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

const NOW = new Date('2026-12-12T04:00:00Z');
const LATER = new Date(NOW.getTime() + 10 * 60_000).toISOString();
const EARLIER = new Date(NOW.getTime() - 60_000).toISOString();

// ── pure ────────────────────────────────────────────────────────────────────

test('the minutes are the owner’s setting, inside its range, never guessed', () => {
  assert.equal(cleanViewAsMinutes(30), 30);
  assert.equal(cleanViewAsMinutes('30'), 30);
  assert.equal(cleanViewAsMinutes(5), 5);
  assert.equal(cleanViewAsMinutes(240), 240);
  for (const bad of [4, 241, 30.5, 0, -1, '', null, undefined, 'thirty', NaN]) assert.equal(cleanViewAsMinutes(bad), null, String(bad));
  assert.equal(viewAsEndsAt(NOW, 30).getTime() - NOW.getTime(), 30 * 60_000);
});

test('time-left words and liveness', () => {
  assert.equal(timeLeftWords(new Date(NOW.getTime() + 12 * 60_000 + 5_000).toISOString(), NOW), '12 minutes left');
  assert.equal(timeLeftWords(new Date(NOW.getTime() + 60_000).toISOString(), NOW), '1 minute left');
  assert.equal(timeLeftWords(new Date(NOW.getTime() + 20_000).toISOString(), NOW), 'Less than a minute left');
  assert.equal(timeLeftWords(EARLIER, NOW), 'Time is up');
  assert.equal(isSessionLive({ ends_at: LATER, ended_at: null }, NOW), true);
  assert.equal(isSessionLive({ ends_at: EARLIER, ended_at: null }, NOW), false);
  assert.equal(isSessionLive({ ends_at: LATER, ended_at: EARLIER }, NOW), false);
});

test('who is told: the person · the shop owner · every host — and the sheet says so', () => {
  assert.equal(viewAsAudience('person'), 'the_person');
  assert.equal(viewAsAudience('supplier'), 'the_shop_owner');
  assert.equal(viewAsAudience('host'), 'every_host');
  assert.equal(viewAsSheetWords('person', 'Maria Santos', 30).told, 'Maria Santos is told by email, now.');
  assert.equal(viewAsSheetWords('host', 'Carmina & Paolo', 30).told, 'Both hosts are told by email, now.');
  assert.equal(viewAsSheetWords('supplier', 'Lira Catering', 30).told, 'The owner is told by email, now.');
  assert.equal(viewAsSheetWords('person', 'Maria', 30).ends, 'It ends by itself after 30 minutes.');
  // An unread setting writes no number at all.
  assert.equal(viewAsSheetWords('person', 'Maria', null).ends, '');
  for (const k of ['person', 'supplier', 'host'] as const) assert.match(viewAsSheetWords(k, 'X', 30).cannot, /^You cannot /);
});

test('the email carries the reason and no link', () => {
  for (const kind of ['person', 'supplier', 'host'] as const) {
    const m = viewAsEmail({ kind, subjectName: 'Lira Catering', reason: 'Asked for help', minutes: 30 });
    assert.match(m.text, /Why: Asked for help/);
    assert.match(m.text, /within 30 minutes/);
    assert.doesNotMatch(m.text + m.subject, /https?:|www\.|setnayan\.com/i);
  }
});

test('the support seat is a view-only helper: every area View, nothing else', () => {
  assert.equal(SUPPORT_SEAT_ROLE, 'viewer');
  const p = supportSeatPermissions();
  assert.deepEqual([p.edit_all, p.checkout, p.invite_hosts, p.remove_hosts], [false, false, false, false]);
  for (const a of DELEGATE_AREAS) assert.equal(p.areas?.[a], 'view', a);
  assert.equal(permissionsGrantAnyEdit(p), false);
  assert.equal(permissionsGrantAnyEdit({ ...p, areas: { ...p.areas, guest_list: 'edit' } }), true);
  assert.equal(viewAsLandingPath('host', 'e1'), '/dashboard/e1');
});

test('the layout gate: an expired SUPPORT seat is no seat; an ordinary helper’s old link date is never asked', () => {
  const support = { role_subtype: 'viewer', display_label: SUPPORT_SEAT_LABEL, permissions_json: supportSeatPermissions() };
  assert.equal(supportSeatStillOpen({ ...support, invitation_expires_at: LATER }, NOW), true);
  assert.equal(supportSeatStillOpen({ ...support, invitation_expires_at: EARLIER }, NOW), false);
  assert.equal(supportSeatStillOpen({ ...support, invitation_expires_at: null }, NOW), false);
  // A host who turned it into a co-host, or gave it an Edit area, does not get support to write.
  assert.equal(supportSeatStillOpen({ ...support, role_subtype: 'co_host', invitation_expires_at: LATER }, NOW), false);
  assert.equal(
    supportSeatStillOpen({ ...support, invitation_expires_at: LATER, permissions_json: { ...supportSeatPermissions(), areas: { schedule: 'edit' } } }, NOW),
    false,
  );
  // An ordinary limited helper invited by link: accepted, its 7-day link date long past — still admitted.
  assert.equal(supportSeatStillOpen({ role_subtype: 'viewer', display_label: 'Tita Lita', invitation_expires_at: EARLIER }, NOW), true);
  assert.equal(supportSeatStillOpen(null, NOW), true);
});

// ── wiring guards ───────────────────────────────────────────────────────────

test('the host path opens a viewer seat with the view-only grant, born accepted, ending with the session', () => {
  const src = read('lib/admin-help/view-as.server.ts');
  const body = src.slice(src.indexOf('async function openSupportSeat'), src.indexOf('async function removeSupportSeat'));
  assert.ok(body.length > 200, 'openSupportSeat is where the seat is written');
  assert.match(body, /role_subtype: SUPPORT_SEAT_ROLE/);
  assert.match(body, /permissions_json: supportSeatPermissions\(\)/);
  assert.match(body, /invitation_expires_at: endsAt\.toISOString\(\)/);
  assert.match(body, /display_label: SUPPORT_SEAT_LABEL/);
  assert.doesNotMatch(body, /'edit'/, 'the support seat never names an edit level');
  // An admin who already belongs to the event is refused, never upgraded or overwritten.
  assert.match(body, /return 'member'/);
  // Every op gates on Help & messages · basic, and writes one audit row with area 'help'.
  assert.match(src, /adminCanRefusal\('help', 'basic'\)/);
  assert.match(src, /const AUDIT_AREA = 'help'/);
});

test('every code the server lands with has a sentence (never a raw code on the page)', () => {
  const src = read('lib/admin-help/view-as.server.ts');
  const codes = new Set([...src.matchAll(/'(viewas_[a-z_]+)'/g)].map((m) => m[1]!));
  assert.ok(codes.size >= 8, `found ${codes.size} codes`);
  for (const c of codes) assert.ok(c in VIEW_AS_ERROR || c in VIEW_AS_NOTICE, `${c} has no words`);
});

test('the event layout refuses an expired support seat before it admits it', () => {
  const src = read('app/dashboard/[eventId]/layout.tsx');
  assert.match(src, /\.select\('moderator_id, role_subtype, permissions_json, invitation_expires_at, display_label'\)/);
  const gate = src.indexOf('supportSeatStillOpen(moderator)');
  const admit = src.indexOf('const seat = moderator as');
  assert.ok(gate > 0 && admit > gate, 'the support-seat gate runs before the seat is used');
  const branch = src.slice(gate, admit);
  assert.match(branch, /notFound\(\)/);
  assert.match(branch, /expireSupportSeat\(/);
});

test('the two view pages carry no server action and no form; the bar is mounted on every admin page', () => {
  for (const rel of ['app/admin/users/[userId]/view-as/page.tsx', 'app/admin/vendors/[vendorProfileId]/view-as/page.tsx']) {
    const src = read(rel);
    assert.doesNotMatch(src, /'use server'|"use server"/, rel);
    assert.doesNotMatch(src, /actions'|actions"|find-and-help-actions/, `${rel} imports no action`);
    assert.doesNotMatch(src, /<form\b|formAction|action=\{/, `${rel} draws no form`);
    assert.match(src, /readViewAsGate\(/, `${rel} is gated on a live session`);
  }
  const bar = read('app/admin/_components/view-as-bar.tsx');
  assert.equal((bar.match(/<form\b/g) ?? []).length, 1, 'the bar has one form: End');
  assert.match(bar, /VIEW_AS_OPS\.end/);
  assert.match(read('app/admin/layout.tsx'), /<ViewAsBar adminUserId=\{user\.id\} \/>/);
});
