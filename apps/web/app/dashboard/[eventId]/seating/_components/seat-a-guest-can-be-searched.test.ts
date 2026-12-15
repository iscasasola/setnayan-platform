/**
 * 🔎 "SEAT A GUEST" CAN BE SEARCHED (owner 14 Dec 2026: *"shouldn't we be able to search a name?"*). The open table's
 * chair picker and the blank seat's "Pick a guest" are `SeatGuestPick`: the shipped PickMenu with a search row that
 * filters by every typed word, accents and case ignored.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { SEARCH_FROM, seatGuestMatches } from './seat-guest-pick';

const NAMES = [
  { key: 'a', label: 'Tita Nena Buanhog' },
  { key: 'b', label: '+1 of tita nena' },
  { key: 'c', label: 'Peñaflor, José' },
  { key: 'd', label: 'Alain Dimaunahan' },
];

test('every typed word must be in the name, in any order', () => {
  assert.deepEqual(seatGuestMatches(NAMES, 'nena tita').map((o) => o.key), ['a', 'b']);
  assert.deepEqual(seatGuestMatches(NAMES, 'buanhog nena').map((o) => o.key), ['a']);
  assert.deepEqual(seatGuestMatches(NAMES, 'zzz'), []);
});

test('accents and case do not matter', () => {
  assert.deepEqual(seatGuestMatches(NAMES, 'penaflor jose').map((o) => o.key), ['c']);
  assert.deepEqual(seatGuestMatches(NAMES, 'ALAIN').map((o) => o.key), ['d']);
});

test('an empty box shows everyone', () => {
  assert.equal(seatGuestMatches(NAMES, '   ').length, NAMES.length);
});

test('the box appears for a long list, not a short one', () => {
  assert.ok(SEARCH_FROM > 1 && SEARCH_FROM <= 10);
});

test('both guest pickers on the plan use the searchable picker', () => {
  const ed = readFileSync(path.join(__dirname, 'seating-editor.tsx'), 'utf8');
  assert.match(ed, /<SeatGuestPick\s+label=\{`Seat a guest in chair \$\{n\}`\}/);
  assert.match(ed, /<SeatGuestPick\s+label="Pick a guest"/);
});
