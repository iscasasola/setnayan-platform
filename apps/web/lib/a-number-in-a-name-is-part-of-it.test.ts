/**
 * The Excel walk, 24 Dec 2026: "Excel guest import". The event's own downloaded list was uploaded again. Guests told
 * apart by a number ("Guest10", "Cousin 2") all read as the first of them, because the matcher kept only a to z: 40 rows
 * said "Same name as line 37" and none could be updated. The seat part also refused for good once the couple had left
 * their own seat plan without Done: the database answers "refreshed" for their own lock however old it is.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { findDuplicates, norm } from './guest-dedupe';
import { planGuestImport, readGuestFile, type ExistingGuest } from './guest-import-file';
import { WEDDING_ROLE_SET } from './role-sets';

const guest = (guest_id: string, first_name: string, last_name: string): ExistingGuest => ({
  guest_id, first_name, last_name, name_prefix: null, middle_name: null, name_suffix: null,
  side: 'both', group_category: 'other', role: 'guest', mobile: null, plus_one_count: 0
});
const plan = (csv: string, existing: ExistingGuest[]) =>
  planGuestImport(readGuestFile(csv), {
    offeredRoles: WEDDING_ROLE_SET.offeredRoles, singletonRoles: WEDDING_ROLE_SET.singletonRoles, hasSides: true, existing,
  });

test('two guests told apart by a number are two people, in the file and on the list', () => {
  const p = plan('first_name,last_name\nCousin 1,Santos\nCousin 2,Santos\n', [guest('a', 'Cousin 1', 'Santos'), guest('b', 'Cousin 2', 'Santos')]);
  assert.deepEqual(p.rows.map((r) => [r.status, r.guestId]), [['same', 'a'], ['same', 'b']], JSON.stringify(p.rows));
  assert.deepEqual(findDuplicates('Cousin 1', 'Santos', [{ first_name: 'Cousin 2', last_name: 'Santos' }]), []);
  assert.equal(findDuplicates('Cousin 1', 'Santos', [{ first_name: 'cousin1', last_name: 'Santos' }])[0]?.kind, 'exact');
});

test('an accent is the same letter, and a name with no a to z is not empty', () => {
  assert.equal(norm('Peña'), norm('Pena'));
  assert.notEqual(norm('李'), '');
  assert.notEqual(norm('李'), norm('王'));
  assert.equal(findDuplicates('Mike', 'Reyes', [{ first_name: 'Michael', last_name: 'Reyes' }])[0]?.kind, 'nick');
});

test('the couple’s own seat plan lock, long left, never holds their upload back', () => {
  const src = readFileSync(path.join(__dirname, '../app/dashboard/[eventId]/guests/import/actions.ts'), 'utf8');
  const asked = src.indexOf('const before = await seatPlanEditorNow(');
  const taken = src.indexOf("supabase.rpc('acquire_seating_editor_lock'");
  assert.ok(asked > 0 && asked < taken, 'whether the lock is still live is read BEFORE it is taken, which refreshes it');
  assert.match(src, /lock\.status === 'refreshed' && before\.who !== 'free'/);
});
