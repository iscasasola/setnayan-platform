/**
 * The approved comparison archetype (owner-approved 2026-08-04, BINDING) states
 * its own rule:
 *
 *   > "Two to four things side by side. Working memory holds 3–4 items, so a
 *   > tier list that repeats every feature for every tier is unreadable. This
 *   > archetype shows the delta, never the repetition."
 *
 * 3 Dec 2026 (PR 2, drawing `suppliers_simplest_2026-12-02` S12): the Build tab's
 * compare table (`build-compare.tsx`) left with the tab; Compare sets is its
 * successor, and holds the same rule in `lib/sets.ts` (pure, so held on its output):
 *   · booked suppliers are the same in every set — said ONCE, as "The same";
 *   · a category booked alike in both is not repeated as a row of its own;
 *   · a category where both sets chose the same supplier is marked `same`;
 *   · two blanks are never "the same" — nobody was chosen in either.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCardOf, type BuildSnapshotPick } from './suppliers-build';
import { compareSetsOf, SETS_WORDS } from './sets';

const categories = [
  { label: 'Venue', groupId: 'g-venue' },
  { label: 'Photo & Video', groupId: 'g-photo' },
  { label: 'Florist', groupId: 'g-flor' },
  { label: 'Cake', groupId: 'g-cake' },
];
const pick = (groupId: string, vendorId: string, name: string, locked = false): BuildSnapshotPick => ({
  groupId,
  label: groupId,
  vendorName: name,
  costPhp: 10000,
  locked,
  vendorId,
});
const card = (id: string, picks: BuildSnapshotPick[]) =>
  buildCardOf({ id, name: id, picks, categories, budgetPhp: null, free: null, lockedGroupIds: new Set(['g-venue']) });

const venue = pick('g-venue', 'v-casa', 'Casa Verde', true);
const A = card('a', [venue, pick('g-photo', 'v-alon', 'Alon Films'), pick('g-flor', 'v-hardin', 'Hardin Florals')]);
const B = card('b', [venue, pick('g-photo', 'v-alon', 'Alon Films'), pick('g-flor', 'v-samp', 'Sampaguita Studio')]);

test('the booked suppliers are said once — the other side reads "The same"', () => {
  const cmp = compareSetsOf(A, B, null);
  assert.equal(cmp.booked.a, 'Casa Verde');
  assert.equal(cmp.booked.b, SETS_WORDS.sameBooked);
  assert.ok(!cmp.rows.some((r) => r.label === 'Venue'), 'a category booked alike in both is repeated as its own row');
});

test('a category where both sets chose the same supplier is marked as repetition', () => {
  const cmp = compareSetsOf(A, B, null);
  assert.equal(cmp.rows.find((r) => r.label === 'Photo & Video')!.same, true);
  assert.equal(cmp.rows.find((r) => r.label === 'Florist')!.same, false);
});

test('an EMPTY pick is never called "the same"', () => {
  // Two columns that both picked NOTHING are not "the same supplier" — they are
  // two blanks. Claiming sameness there would tell the couple a decision was
  // made in both sets when none was made in either.
  const cake = compareSetsOf(A, B, null).rows.find((r) => r.label === 'Cake')!;
  assert.equal(cake.a.who, null);
  assert.equal(cake.same, false);
});
