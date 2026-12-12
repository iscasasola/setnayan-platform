/**
 * the-table-sheet-fills-a-table.test.ts — 🪑 SEAT PLAN PR D · THE PEOPLE STEP'S TABLE SHEET (owner 2 Dec 2026, drawing
 * specs `prototypes/seat_plan_simple_2026-12-02/` People step: "open a table, then fill it: search anyone (someone
 * seated elsewhere shows their table and a Move here), or filter Not seated by Group or Role and Seat all here (+1s come
 * along; only what fits is seated)").
 *
 *   1 · `planSeatAll`: whole units only, in order, first table with room · a unit too big is skipped and smaller ones
 *       after it still sit · the rest are returned to be named · a joined card fills its tables in order.
 *   2 · the words: "Seat all 6 here" / "Seat 4 of 6 here"; "4 seated at Table 3 · Still to seat: A, B, C and 2 more."
 *   3 · Group / Role choices count PEOPLE (a pair is 2) by the unit's LEAD; a search folds case and accents.
 *   4 · the server's `assignGroup` plans `units` with the SAME planner (a +1 never split at the last chair); the editor
 *       writes Seat all only through `assignGroup` with one Undo (`putBack`) — no new write path, no new action.
 *   5 · the sheet: a search reaches everyone (seated elsewhere → "At <table>" + Move here), every press is THE plan's
 *       own drop (`onDrop` → `dropSeat`), and group / role come from the guest list (the page's `guestRoleLabel`).
 *
 * SABOTAGE (each seen red, then restored): `bins.find((b) => b.free >= u.length)` → `b.free > 0` → 1 · the `units`
 * branch dropped from `assignGroup` → 4 · `r.at?.key !== unit.key` removed (a search lists this table's own people) → 5.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  SEAT_NO_GROUP,
  planSeatAll,
  seatAllButtonWords,
  seatAllDoneWords,
  seatFilterChoices,
  seatFilterValue,
  seatNameMatches,
} from './seat-list-drop';

const here = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
const LIST = here('app/dashboard/[eventId]/seating/_components/seat-list.tsx');
const ED = here('app/dashboard/[eventId]/seating/_components/seating-editor.tsx');
const ACT = here('app/dashboard/[eventId]/seating/actions.ts');
const PAGE = here('app/dashboard/[eventId]/seating/page.tsx');

test('1 · Seat all seats whole units that fit, in order, and returns the rest', () => {
  // 5 free: a single, a pair, a trio (does not fit after 3 taken), a single → seats 1 + 2 + 1, the trio is left.
  const p = planSeatAll([['a'], ['b', 'b1'], ['c', 'c1', 'c2'], ['d']], [{ tableId: 't1', free: 5 }]);
  assert.deepEqual(p.byTable, [{ tableId: 't1', units: [['a'], ['b', 'b1'], ['d']] }]);
  assert.equal(p.seated, 4);
  assert.equal(p.need, 7);
  assert.deepEqual(p.left, [['c', 'c1', 'c2']]);
  // Never half a unit: a pair onto one chair is left whole.
  const one = planSeatAll([['b', 'b1']], [{ tableId: 't1', free: 1 }]);
  assert.equal(one.seated, 0);
  assert.deepEqual(one.left, [['b', 'b1']]);
  // A joined card: its tables fill in order, each unit at ONE table.
  const set = planSeatAll([['a', 'a1'], ['b', 'b1'], ['c']], [{ tableId: 't1', free: 3 }, { tableId: 't2', free: 2 }]);
  assert.deepEqual(set.byTable, [
    { tableId: 't1', units: [['a', 'a1'], ['c']] },
    { tableId: 't2', units: [['b', 'b1']] },
  ]);
  assert.equal(set.left.length, 0);
  // Nothing free, nothing asked.
  assert.equal(planSeatAll([], [{ tableId: 't1', free: 4 }]).need, 0);
  assert.equal(planSeatAll([['a']], [{ tableId: 't1', free: -2 }]).seated, 0);
});

test('2 · the button and the line after it say what fits and name who did not', () => {
  assert.equal(seatAllButtonWords(6, 6), 'Seat all 6 here');
  assert.equal(seatAllButtonWords(4, 6), 'Seat 4 of 6 here');
  assert.equal(seatAllButtonWords(0, 1, String, 0), 'This table is full');
  assert.equal(seatAllButtonWords(0, 3, String, 2), 'Not enough seats here');
  assert.equal(seatAllDoneWords(6, 'Table 3', []), '6 seated at Table 3.');
  assert.equal(seatAllDoneWords(4, 'Table 3', ['Ana R.', 'Ben C.']), '4 seated at Table 3 · Still to seat: Ana R., Ben C.');
  assert.equal(seatAllDoneWords(1, 'Ninongs', ['A', 'B', 'C', 'D', 'E']), '1 seated at Ninongs · Still to seat: A, B, C and 2 more.');
});

test('3 · Group / Role count people by the lead, and a search folds case and accents', () => {
  const units = [
    [{ group: 'Office', role: 'Guest' }, { group: null, role: '+1' }],
    [{ group: 'Office', role: 'VIP' }],
    [{ group: null, role: 'Guest' }],
  ];
  assert.deepEqual(seatFilterChoices(units, 'group'), [
    { value: 'Office', people: 3 },
    { value: SEAT_NO_GROUP, people: 1 },
  ]);
  assert.deepEqual(seatFilterChoices(units, 'role'), [
    { value: 'Guest', people: 3 },
    { value: 'VIP', people: 1 },
  ]);
  assert.equal(seatFilterValue({ group: '  ' }, 'group'), SEAT_NO_GROUP);
  assert.ok(seatNameMatches('José Rizal', 'jose'));
  assert.ok(seatNameMatches('Maria Clara de los Santos', 'maria santos'));
  assert.ok(!seatNameMatches('Maria Clara', 'ana'));
  assert.ok(!seatNameMatches('Maria Clara', '   '));
});

test('4 · the server plans the same units; the editor sends Seat all through assignGroup on Done', () => {
  const ag = ACT.slice(ACT.indexOf('export async function assignGroup('), ACT.indexOf('export async function autoSeatGuests('));
  assert.match(ag, /formData\.get\('units'\)/, 'assignGroup does not read the units');
  assert.match(ag, /planSeatAll\(/, 'assignGroup does not plan whole units');
  assert.match(ag, /units\.filter\(\(u\) => !u\.some\(\(id\) => pinned\.has\(id\)\)\)/, 'a unit holding a locked member is split');
  const all = ED.slice(ED.indexOf('const seatAllHere = '), ED.indexOf('const seatAllHere = ') + 2200);
  assert.match(all, /fd\.set\('units', JSON\.stringify\(b\.units\)\)/);
  // 10 Dec 2026 (owner: seat changes wait for Done, no Undo): ONE change in the waiting list, sent on Done by assignGroup.
  assert.match(all, /return \{ call: 'assignGroup' as const, fd \};/, 'Seat all writes some other way');
  assert.match(all, /queueSeat\(\{\s*label: 'Seat all here',/, 'Seat all writes before Done');
  assert.doesNotMatch(all, /runGated\(|putBack\(/, 'Seat all writes at once, or has an Undo again');
  assert.match(all, /seatAllDoneWords\(ids\.length, table, leftNames, formatCount\)/, 'the rest are not named');
  // Seat plan 2a: the table cards left the People step (it is the Guests list); "Seat all here" comes back with the
  // table picker (part 2b). Wherever the cards are drawn, they are wired to it.
  assert.ok(!/<SeatList\b/.test(ED) || /<SeatList[\s\S]{0,2000}?onSeatAll=\{seatAllHere\}/.test(ED), 'the sheet is not wired to Seat all');
});

test('5 · the sheet searches everyone, moves through the plan’s own drop, and reads group and role from the guest list', () => {
  const add = LIST.slice(LIST.indexOf('function AddPeople('));
  assert.match(add, /placeholder="Search anyone, seated or not"/);
  assert.match(add, /r\.at\?\.key !== unit\.key && r\.unit\.some\(\(g\) => seatNameMatches\(g\.name, typed\)\)/, 'a search does not reach everyone else');
  assert.match(add, /at \? `At \$\{at\.label\}` : null/, 'someone seated elsewhere does not show their table');
  assert.match(add, /label=\{at \? 'Move here' : 'Seat here'\}/);
  assert.match(add, /onDrop\(g\.id, \{ kind: 'seat', tableId: free\.tableId, seat: free\.seat, occupantId: null \}\)/, 'a press is not the plan’s own drop');
  assert.match(add, /planSeatAll\(bulk\.map/, 'Seat all is not the shared planner');
  assert.match(add, /<PillSelector[\s\S]{0,200}label="Filter Not seated by"/, 'Group / Role is not the house pill selector');
  assert.match(add, /<PickMenu/, 'the value is not the house dropdown');
  assert.match(ED, /role: g\.role_label \?\? null/);
  assert.match(ED, /group: g\.group_id \? \(groupLabelById\.get\(g\.group_id\) \?\? null\) : null/);
  assert.match(PAGE, /role_label: guestRoleLabel\(g\.role, roleNames\)/, 'the role is not the couple’s own word');
  // No hand-typed size in the new block (the type ratchet).
  assert.doesNotMatch(add.slice(0, add.indexOf('function ROW_STYLE')), /text-\[\d/, 'a typed px size in the sheet');
});
