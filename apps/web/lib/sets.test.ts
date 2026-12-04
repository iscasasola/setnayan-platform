import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCardOf, type BuildSnapshotPick, type BuildView } from './suppliers-build';
import { compareOtherOf, compareSetsOf, setLineOf, setsListOf, setTitleOf, SETS_WORDS } from './sets';
import { formatPhp } from './php';

const categories = [
  { label: 'Venue', groupId: 'g-venue' },
  { label: 'Photo & Video', groupId: 'g-photo' },
  { label: 'Florist', groupId: 'g-flor' },
];
const venue: BuildSnapshotPick = { groupId: 'g-venue', label: 'Venue', vendorName: 'Casa Verde', costPhp: 100000, locked: true, vendorId: 'v-casa' };
const pick = (groupId: string, vendorId: string, name: string, costPhp: number | null): BuildSnapshotPick => ({
  groupId,
  label: groupId,
  vendorName: name,
  costPhp,
  locked: false,
  vendorId,
});
const card = (id: string, name: string, picks: BuildSnapshotPick[]) =>
  buildCardOf({
    id,
    name,
    picks,
    categories,
    budgetPhp: 200000,
    free: null,
    lockedGroupIds: new Set(['g-venue']),
  });
const view = (cards: ReturnType<typeof card>[], measured = true) =>
  ({ cards, buildsMeasured: measured }) as Pick<BuildView, 'cards' | 'buildsMeasured'>;

const A = [venue, pick('g-photo', 'v-alon', 'Alon Films', 40000), pick('g-flor', 'v-hardin', 'Hardin Florals', 30000)];
const B = [venue, pick('g-photo', 'v-alon', 'Alon Films', 40000), pick('g-flor', 'v-samp', 'Sampaguita Studio', 20000)];

test('the open set is the saved one the ★ match — never a stored guess', () => {
  const list = setsListOf(view([card('current', 'x', A), card('a', 'Set A', A), card('b', 'Set B', B)]));
  assert.equal(list.openId, 'a');
  assert.deepEqual(list.rows.map((r) => [r.id, r.open]), [['a', true], ['b', false]]);
  assert.equal(list.rows.find((r) => r.id === 'b')!.cheaper, true);
  assert.equal(setTitleOf(list.rows.find((r) => r.id === 'b')!), 'Set B · cheaper');
  assert.equal(list.rows[0]!.line, `3 of 3 categories · ${formatPhp(170000)}`);
});

test('★ that match no saved set show as their own open row, "Not saved yet"', () => {
  const C = [venue, pick('g-photo', 'v-habi', 'Habi Photo', 35000)];
  const list = setsListOf(view([card('current', 'x', C), card('a', 'Set A', A)]));
  assert.equal(list.openId, 'current');
  assert.equal(list.rows[0]!.name, SETS_WORDS.unsaved);
  assert.equal(list.rows[0]!.open, true);
  assert.equal(list.rows[0]!.saved, false);
});

test('a set with no price at all says so — never ₱0', () => {
  const none = card('a', 'Set A', [pick('g-photo', 'v-x', 'X', null)]);
  assert.equal(setLineOf(none), `1 of 3 categories · ${SETS_WORDS.noPrices}`);
  assert.ok(!setLineOf(none).includes(formatPhp(0)));
});

test('a failed read of saved sets is carried, not shown as none', () => {
  assert.equal(setsListOf(view([card('current', 'x', A)], false)).measured, false);
});

test('Compare sets: booked once, a row per open category, totals and budget', () => {
  const cmp = compareSetsOf(card('a', 'Set A', A), card('b', 'Set B', B), 200000);
  assert.equal(cmp.booked.a, 'Casa Verde');
  assert.equal(cmp.booked.b, SETS_WORDS.sameBooked);
  assert.deepEqual(cmp.rows.map((r) => r.label), ['Photo & Video', 'Florist']);
  assert.equal(cmp.rows[0]!.same, true);
  assert.equal(cmp.rows[1]!.a.who, 'Hardin Florals');
  assert.equal(cmp.rows[1]!.b.money, formatPhp(20000));
  assert.equal(cmp.total.a, formatPhp(170000));
  assert.equal(cmp.total.estimate.a, true);
  assert.deepEqual(cmp.budget.a, { kind: 'left', words: `${formatPhp(30000)} left` });
  const over = compareSetsOf(card('a', 'Set A', A), card('b', 'Set B', B), 100000);
  assert.deepEqual(over.budget.a, { kind: 'over', words: `Over by ${formatPhp(70000)}` });
  assert.equal(compareSetsOf(card('a', 'Set A', A), card('b', 'Set B', B), null).budget.a.kind, 'none');
});

test('Compare sets puts the first other set beside the open one, or the one asked for', () => {
  const list = setsListOf(view([card('current', 'x', A), card('a', 'Set A', A), card('b', 'Set B', B), card('c', 'Set C', B)]));
  assert.equal(compareOtherOf(list), 'b');
  assert.equal(compareOtherOf(list, 'c'), 'c');
  assert.equal(compareOtherOf(list, 'a'), 'b');
  assert.equal(compareOtherOf(setsListOf(view([card('current', 'x', A), card('a', 'Set A', A)]))), null);
});
