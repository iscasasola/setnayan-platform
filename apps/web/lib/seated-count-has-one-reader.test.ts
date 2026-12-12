/**
 * seated-count-has-one-reader.test.ts — the seat plan says ONE seated number (seat plan part 2a, owner 10 Dec 2026).
 *
 * The defect: the People step's line said "19 seated" while its headline said "22 seated". Each counted its own way —
 * the line skipped declined guests still in a chair, the headline summed the table cards' chairs, the 3D facts and the
 * tooltip counted anyone with a table. Now every seated TOTAL reads `countSeated` (lib/seating.ts), the pair of
 * `countStillToSeat`, and no seat surface filters the guests for a total of its own.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { countSeated, countStillToSeat } from './seating';
import { REQUEST_ENTRY_SOURCE } from './guests';

const ROOT = join(__dirname, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const EDITOR = 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx';
const SEAT_LIST = 'app/dashboard/[eventId]/seating/_components/seat-list.tsx';

const G = (rsvp: string, table: string | null, extra: Record<string, unknown> = {}) => ({ rsvp_status: rsvp, seated_table_id: table, ...extra });

test('seated = counted, not declined, at a table — the owner\'s 19 vs 22 case reads one number', () => {
  const guests = [
    G('attending', 't1'),
    G('attending', 't1'),
    G('pending', 't2'), // a pending guest holds a seat until a person releases it — seated
    G('declined', 't2'), // declined, still in a chair — NOT seated
    G('declined', 't3'),
    G('declined', 't3'),
    G('attending', null),
    G('attending', 't1', { passed_away: true }), // not counted toward the event
    G('attending', 't2', { entry_source: REQUEST_ENTRY_SOURCE }), // a request is not on the list
  ];
  assert.equal(countSeated(guests), 3);
  assert.equal(countStillToSeat(guests), 1);
});

test('seated + still to seat = everyone counted who is not declined', () => {
  const guests = [G('attending', 't1'), G('pending', null), G('maybe', 't2'), G('declined', null), G('attending', null)];
  const offered = guests.filter((g) => g.rsvp_status !== 'declined').length;
  assert.equal(countSeated(guests) + countStillToSeat(guests), offered);
});

test('the seat plan reads its seated total from countSeated, once', () => {
  const src = read(EDITOR);
  assert.equal((src.match(/const seatedCount = countSeated\(guests\);/g) ?? []).length, 1, 'the editor names the one reader once');
  assert.ok(!/seated_table_id && g\.rsvp_status !== 'declined'\)\.length/.test(src), 'no second "seated coming" filter');
  assert.ok(!/seated: guests\.filter\(/.test(src), 'the 3D facts read the one count');
  assert.ok(/const seatedComing = seatedCount;/.test(src), 'the step line reads the one count');
  // Seat plan 2a: the People step is the Guests list (no table cards). If the cards ever come back, they are handed the one count.
  assert.ok(!/<SeatList\b/.test(src) || /seatedTotal=\{seatedCount\}/.test(src), 'the People headline is handed the one count');
});

test('the People headline never sums the cards for its total', () => {
  const src = read(SEAT_LIST);
  assert.ok(/const seatedAll = seatedTotal;/.test(src));
  assert.ok(!/units\.reduce\(\(n, u\) => n \+ u\.seated, 0\)/.test(src), 'no sum of chairs as the seated total');
});
