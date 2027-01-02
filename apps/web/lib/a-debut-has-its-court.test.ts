/**
 * 🌹 A DEBUT'S COURT AND A CHRISTENING'S GODPARENTS ARE ON THE GUEST LIST (owner 1 Oct 2026, answer 7: 18 Roses ·
 * 18 Candles · 18 Treasures · Escort; Ninong · Ninang).
 * Each is a role a guest holds; one guest may hold more than one. Eighteen is the custom, never a limit. Only on those
 * event types; only the hosts give them.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { guestRoleLabel, youAreOfTheCourt, type GuestRole, type GuestRow } from './guests';
import { ROLE_SETS, resolveRoleSet } from './role-sets';
import { roleGroupOf, ROSTER_ROLE_ORDER } from './role-groups';
import { roleWordFor, parseGuestInput } from './guest-parse';
import { planGuestImport, readGuestFile, type ExistingGuest } from './guest-import-file';
import { guestListCsv, type ExportGuest } from './guest-export-file';
import { rosterSections } from './guest-roster-view';
import { planRoleDrop } from './guest-role-drop';
import { resolveGuestDressCode } from './role-dress-code';
import { roleChipWord } from './guest-word-chips';
import { quickAddTips } from './quick-add-tips';
import { studioAttireRows } from './studio-attire-rows';
import { roleWordOfGuest } from './entourage';
import { checklistItemHref } from './checklist';
import { checklistDefForEventType } from './checklist-event-type-defs';
import { stripComments } from './strip-comments';

const COURT: GuestRole[] = ['debut_escort', 'debut_rose', 'debut_candle', 'debut_treasure'];
const GODPARENTS: GuestRole[] = ['ninong', 'ninang'];
const DEBUT = resolveRoleSet('debut').offeredRoles;
const CHRISTENING = resolveRoleSet('christening').offeredRoles;
const src = (rel: string) => stripComments(readFileSync(join(import.meta.dirname, '..', rel), 'utf8'));
const guest = (id: string, role: GuestRole, extra_roles: GuestRole[] = []) =>
  ({ guest_id: id, event_id: 'e', first_name: id, last_name: 'Cruz', role, extra_roles, rsvp_status: 'pending', invitation_sent_at: null, side: 'both', group_category: 'other', custom_tags: [], plus_one_count: 0 }) as unknown as GuestRow;

test('only a debut offers the court, only a christening the godparents, and a guest who joins by the link never picks it', () => {
  for (const [key, set] of Object.entries(ROLE_SETS)) {
    for (const role of COURT) {
      assert.equal(set.offeredRoles.includes(role), key === 'debut', `${key} ${role}`);
    }
    for (const role of GODPARENTS) assert.equal(set.offeredRoles.includes(role), key === 'christening', `${key} ${role}`);
    for (const role of [...COURT, ...GODPARENTS]) {
      assert.equal(set.selfClaimableRoles.includes(role), false, `${key} ${role} by the link`);
      assert.equal(set.singletonRoles.includes(role), false, 'eighteen is not a limit, and neither is one');
    }
  }
  // What a debut offered before is still there.
  for (const role of resolveRoleSet('generic').offeredRoles) assert.ok(DEBUT.includes(role) && CHRISTENING.includes(role), role);
  // 🔒 The join door writes `guest`, whatever a form posts.
  const join_ = src('app/join/[eventId]/actions.ts');
  assert.equal((join_.match(/const role: GuestRole = 'guest';/g) ?? []).length, 2);
  assert.doesNotMatch(join_, /formData\.get\('role'\)/);
  // 🔒 Every door a host uses asks the event's own list.
  for (const rel of ['guests/new/actions.ts', 'guests/[guestId]/actions.ts', 'guests/quick-add-actions.ts']) {
    // The card alone also lets a role through that this copy of the app does not know, and only for the guest who has it.
    const card = rel === 'guests/[guestId]/actions.ts';
    assert.match(src(`app/dashboard/[eventId]/${rel}`), card ? /if \(!keepsUnknownRole && !roleSet\.offeredRoles\.includes\(role\)\) \{\s*return refuse\('invalid_role'\);/ : /if \(!roleSet\.offeredRoles\.includes\(role\)\)/, rel);
  }
});

test('the seat plan keeps the court close, after the guests of honor', () => {
  for (const role of COURT) assert.ok(resolveRoleSet('debut').tier2Roles.has(role), role);
});

test('"+Rose" is the role on a debut and a group elsewhere; a guest named Rose keeps her name', () => {
  assert.equal(roleWordFor('Rose', DEBUT), 'debut_rose');
  assert.equal(roleWordFor('roses', DEBUT), 'debut_rose');
  assert.equal(roleWordFor('18Roses', DEBUT), 'debut_rose');
  assert.equal(roleWordFor('Escort', DEBUT), 'debut_escort');
  assert.equal(roleWordFor('Rose', resolveRoleSet('wedding').offeredRoles), null);
  const named = parseGuestInput('Rose Cruz +Candle', { offeredRoles: DEBUT });
  assert.deepEqual([named.firstName, named.lastName, named.roleHint], ['Rose', 'Cruz', 'debut_candle']);
});

test('a file: "18 Roses", "Rose" and "roses" land on the role, on a debut only, and our own file comes back unchanged', () => {
  const ctx = (offeredRoles: readonly GuestRole[], existing: ExistingGuest[] = []) => ({ offeredRoles, singletonRoles: [], hasSides: false, existing, roleNames: null });
  const roleOf = (word: string, offered: readonly GuestRole[]) => {
    const row = planGuestImport(readGuestFile(`First name,Last name,Role\nMarco,Santos,${word}\n`), ctx(offered)).rows[0]!;
    return row.status === 'look' ? 'look' : row.record?.role;
  };
  for (const w of ['18 Roses', 'Rose', 'roses', 'debut_rose']) {
    assert.equal(roleOf(w, DEBUT), 'debut_rose', w);
    for (const other of ['wedding', 'birthday', 'generic']) assert.equal(roleOf(w, resolveRoleSet(other).offeredRoles), 'look', `${w} on ${other}`);
  }
  assert.equal(roleOf('18 Candles', DEBUT), 'debut_candle');
  assert.equal(roleOf('Treasure', DEBUT), 'debut_treasure');
  assert.equal(roleOf('Escort', DEBUT), 'debut_escort');
  // Ninong and Ninang: a christening's own, never a wedding's sponsor nor the other way round.
  assert.equal(roleOf('Ninong', CHRISTENING), 'ninong');
  assert.equal(roleOf('ninang', CHRISTENING), 'ninang');
  for (const other of ['wedding', 'debut', 'birthday']) assert.notEqual(roleOf('Ninong', resolveRoleSet(other).offeredRoles), 'ninong', other);

  for (const [roles, offered] of [[COURT, DEBUT], [GODPARENTS, CHRISTENING]] as const) {
  const list = roles.map((role, i) => ({ guest_id: `g${i}`, name_prefix: null, first_name: `Ana${i}`, middle_name: null, last_name: 'Reyes', name_suffix: null, side: 'both', group_category: 'friends', role, plus_one_count: 0, plus_one_allowed: false, mobile: null, rsvp_status: 'pending', household: null }));
  const back = planGuestImport(readGuestFile(guestListCsv(list as unknown as ExportGuest[], { hasSides: false })), ctx(offered, list as unknown as ExistingGuest[]));
  assert.deepEqual(back.rows.map((r) => r.status), roles.map(() => 'same'));
  }
});

test('the add bar: the chip writes a word the box reads back', () => {
  assert.deepEqual(COURT.map((r) => roleChipWord(r, DEBUT)), ['Escort', 'Rose', 'Candle', 'Treasure']);
  for (const r of COURT) assert.equal(parseGuestInput(`Lola Reyes +${roleChipWord(r, DEBUT)}`, { offeredRoles: DEBUT }).roleHint, r);
  assert.ok(quickAddTips({ hasSides: false, offeredRoles: DEBUT }).examples.some((e) => e.endsWith('+Rose')));
});

test('"ninong" typed on a christening is the role; on a wedding it stays the sponsor', () => {
  assert.equal(parseGuestInput('Ben Cruz ninong', { offeredRoles: CHRISTENING }).roleHint, 'ninong');
  assert.equal(parseGuestInput('Ana Cruz +Ninang', { offeredRoles: CHRISTENING }).roleHint, 'ninang');
  assert.equal(parseGuestInput('Ben Cruz ninong', { offeredRoles: resolveRoleSet('wedding').offeredRoles }).roleHint, 'principal_sponsor_ninong');
  assert.equal(parseGuestInput('Ninong Ben Cruz', { offeredRoles: DEBUT }).roleHint, null);
  const sections = rosterSections([guest('ben', 'ninong'), guest('ana', 'ninang')], 'role', { hasSides: false, groupsOf: () => [], tableOf: () => null });
  assert.deepEqual(sections.map((x) => [x.label, x.guests.length, x.ofEighteen]), [['Godparents', 2, undefined]]);
});

test('the list: one heading each, "2 of 18" counting whoever also holds it, and no limit at eighteen', () => {
  const facts = { hasSides: false, groupsOf: () => [], tableOf: () => null };
  const all = [guest('ben', 'debut_rose', ['debut_candle']), guest('cy', 'debut_candle'), guest('dan', 'debut_escort'), guest('eve', 'guest')];
  const by = new Map(rosterSections(all, 'role', facts).map((s) => [s.label, [s.guests.length, s.ofEighteen]]));
  assert.deepEqual(by.get('18 Roses'), [1, 1]);
  assert.deepEqual(by.get('18 Candles'), [1, 2]);
  assert.deepEqual(by.get('Escort'), [1, undefined]);
  assert.deepEqual(by.get('Guests'), [1, undefined]);
  const twenty = Array.from({ length: 20 }, (_, i) => guest(`r${i}`, 'debut_rose'));
  assert.equal(rosterSections(twenty, 'role', facts)[0]!.ofEighteen, 20);
  assert.match(src('app/dashboard/[eventId]/guests/_components/guests-screen.tsx'), /sec\.ofEighteen <= EIGHTEEN \? ` of \$\{formatCount\(EIGHTEEN\)\}` : null/);
  for (const role of COURT) assert.ok((ROSTER_ROLE_ORDER as readonly string[]).includes(roleGroupOf(role)), role);
});

test('words: the hosts read the heading, the guest reads a sentence', () => {
  assert.equal(guestRoleLabel('debut_rose'), '18 Roses');
  const you = (role: GuestRole) => resolveGuestDressCode({ role, roles: {}, palette: null })?.roleLabel;
  assert.equal(you('debut_rose'), 'one of the 18 Roses');
  assert.equal(you('debut_escort'), 'the Escort');
  assert.equal(you('ninong'), 'a Ninong');
  assert.equal(you('ninang'), 'a Ninang');
  assert.equal(youAreOfTheCourt('vip'), null);
  assert.equal(roleWordOfGuest({ role: 'debut_rose' }), 'One of the 18 Roses');
  assert.equal(roleWordOfGuest({ role: 'debut_rose' }, { debut_rose: { one: 'Rosas' } }), 'Rosas');
  assert.equal(roleWordOfGuest({ role: 'debut_escort' }), 'Escort');
  assert.equal(roleWordOfGuest({ role: 'ninang' }), 'Ninang');
  const roster = [guest('ben', 'debut_rose', ['debut_candle']), guest('cy', 'debut_treasure')];
  const plan = planRoleDrop(roster[0]!, 'role:debut_treasures', { roster, offeredRoles: DEBUT, nameOf: (g) => g.first_name });
  assert.equal(plan.kind === 'refuse' ? plan.words : plan.kind, 'ben is also one of the 18 Candles, which comes first — change that on their card.');
});

test('the Dress Code’s Guests row counts everyone who reads it', () => {
  const rows = studioAttireRows([{ role: 'guest', count: 3 }, { role: 'debut_rose', count: 2 }, { role: 'vip', count: 1 }, { role: 'celebrant', count: 1 }], null, null, { offered: DEBUT, eventType: 'debut' });
  assert.deepEqual(rows.map((r) => [r.key, r.people]), [['celebrant', 1], ['guest', 6]]);
});

test('the plan’s step names only what is there and opens the guest list', () => {
  const step = checklistDefForEventType('debut')!.template.find((t) => t.key === 'debut_court')!;
  assert.equal(step.title, 'Pick your court — 18 roses, 18 candles, 18 treasures and your escort');
  assert.match(checklistItemHref('E1', 'debut_court') ?? '', /^\/dashboard\/E1\/guests/);
});
