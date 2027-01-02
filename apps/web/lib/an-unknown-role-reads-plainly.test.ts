/**
 * 🧩 A ROLE THE DATABASE KNOWS AND THIS COPY OF THE APP DOES NOT (2 Jan 2027). A new role lands in the database before
 * every open page has the code for it. The guest who holds it dropped out of the list, and their card crashed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { guestRoleLabel, guestRolePickLabel, usualRoleWord, ROLE_LABELS, type GuestRole, type GuestRow } from './guests';
import { roleGroupOf } from './role-groups';
import { guestMatchesSearch } from './guest-search';
import { roleChipStyle, roleTextStyle } from './role-chip-style';
import { rosterSections } from './guest-roster-view';
import { roleGroupChats } from './chat-groups';
import { guestListCsv, type ExportGuest } from './guest-export-file';
import { audienceOf } from './supplier-count';
import { resolveRoleSet } from './role-sets';
import { roleTier } from './seating';
import { resolveGuestDressCode } from './role-dress-code';
import { paletteKeyForRole } from './mood-board';
import { stripComments } from './strip-comments';

const NEW = 'a_role_from_tomorrow' as GuestRole;
const guest = (id: string, role: GuestRole) =>
  ({ guest_id: id, event_id: 'e', first_name: id, last_name: 'Cruz', role, extra_roles: [], rsvp_status: 'pending', invitation_sent_at: null, side: 'both', group_category: 'other', custom_tags: [] }) as unknown as GuestRow;

test('it is a plain word, with and without the hosts’ own words', () => {
  assert.equal(guestRoleLabel(NEW), 'A role from tomorrow');
  assert.equal(guestRoleLabel(NEW, {}), 'A role from tomorrow');
  assert.equal(guestRolePickLabel(NEW), 'A role from tomorrow');
  for (const [role, word] of Object.entries(ROLE_LABELS)) assert.equal(usualRoleWord(role as GuestRole), word);
});

test('their guest stays on the list, in every view, with a colour', () => {
  assert.equal(roleGroupOf(NEW), 'other_roles');
  const all = [guest('ana', NEW), guest('ben', 'guest'), guest('cy', 'vip')];
  for (const view of ['role', 'last_name', 'side', 'group', 'rsvp'] as const) {
    const sections = rosterSections(all, view, { hasSides: true, groupsOf: () => [], tableOf: () => null });
    assert.equal(sections.reduce((n, s) => n + s.guests.length, 0), 3, view);
  }
  assert.ok(roleChipStyle(NEW, {} as never).tintClass);
  assert.ok(roleTextStyle(NEW, {} as never).textClass);
});

test('a search does not stop at it', () => {
  const hit = (q: string) => guestMatchesSearch(q, guest('ana', NEW));
  assert.equal(hit('tomorrow'), true);
  assert.equal(hit('zzz'), false);
});

test('the other readers: the file, the seat plan, the supplier, the invitation, the colours, the group chats', () => {
  const csv = guestListCsv([{ guest_id: 'a', name_prefix: null, first_name: 'Ana', middle_name: null, last_name: 'Cruz', name_suffix: null, side: 'both', group_category: 'friends', role: NEW, plus_one_count: 0, mobile: null, rsvp_status: 'pending' } as ExportGuest], { hasSides: false });
  assert.match(csv, /A role from tomorrow/);
  assert.equal(roleTier(NEW, 'friends', resolveRoleSet('generic')), 4);
  assert.deepEqual(audienceOf([{ r: [NEW], g: [], t: [] }], []).map((o) => [o.label, o.n]), [['Other roles', 1]]);
  assert.doesNotThrow(() => resolveGuestDressCode({ role: NEW, roles: {}, palette: null }));
  assert.equal(paletteKeyForRole(NEW), 'guest');
  // It opens no group chat of its own, and nobody else's.
  assert.deepEqual(roleGroupChats([NEW]), []);
  assert.deepEqual(roleGroupChats([NEW, 'vip']).map((g) => g.key), ['other_roles']);
});

test('a save of the card keeps the roles it does not know, and gives nobody a new one', () => {
  const src = stripComments(readFileSync(join(import.meta.dirname, '..', 'app/dashboard/[eventId]/guests/[guestId]/actions.ts'), 'utf8'));
  assert.match(src, /for \(const r of \(prevGuest\?\.extra_roles as string\[\] \| null\) \?\? \[\]\) if \(!isKnownRole\(r\)\) extra_roles\.push\(r as GuestRole\);/);
  // The main role: refused unless the row holds that very word already, before anything is written.
  const held = src.indexOf("if (keepsUnknownRole && prevGuest?.role !== role) return refuse('invalid_role');");
  const firstWrite = src.indexOf('.update(', src.indexOf('const keepsUnknownRole = !isKnownRole(role);'));
  assert.ok(held > 0 && firstWrite > held);
});
