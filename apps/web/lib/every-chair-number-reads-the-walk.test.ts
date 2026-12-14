/**
 * every-chair-number-reads-the-walk.test.ts — owner, 14 Dec 2026, on serpentine 1A: *"That is seat number 1 but it is
 * located at the center"*. A chair's number on a table is ONE fact with ONE reader: `unitChairs` / `chairNumbering`
 * (lib/seat-plan-engine/chair-order.ts) and, on the server, `readChairNumbering` (lib/chair-numbers.server.ts). Every
 * surface that says "Seat n" or "chair n" reads it, so the plan's open table, "Seat a guest in chair n", Seats › List,
 * the move words, the guest card, the guest's seat pass, the ticket, the print pack and the printed plan's roster all
 * agree. A surface that numbers the chairs itself (the members' stored order, or the raw `seat_number + 1`) fails here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const WEB = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

/** The server surfaces that print a guest's chair number: each reads it through `readChairNumbering`. */
const SERVER_SURFACES = [
  'lib/pass-card.server.ts', // the ticket / pass card
  'lib/print-set.server.ts', // the print pack: passes, place and escort cards
  'app/[slug]/seat/page.tsx', // the guest's seat pass
  'app/dashboard/[eventId]/guests/_components/guest-card-data.ts', // the guest card's "Table · Seat n"
  'app/dashboard/[eventId]/guests/seat-view-actions.ts', // "As they will see it · seat n"
];

test('every server surface that prints a chair number reads it through readChairNumbering', () => {
  for (const rel of SERVER_SURFACES) {
    const src = stripComments(read(rel));
    assert.match(src, /\breadChairNumbering\(/, `${rel} prints a seat number without the one chair reader`);
    assert.doesNotMatch(src, /seatNumberWords\(\s*\w+\.seat_number\s*\)/, `${rel} prints the raw per-piece seat_number`);
  }
});

test('the reader is one: unitChairs and chairNumbering are defined once, readChairNumbering builds on them', () => {
  const defs = (name: string) => {
    const out: string[] = [];
    const walk = (dir: string) => {
      for (const n of readdirSync(join(WEB, dir))) {
        if (n === 'node_modules' || n === '.next') continue;
        const rel = `${dir}/${n}`;
        if (statSync(join(WEB, rel)).isDirectory()) walk(rel);
        else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) && new RegExp(`function ${name}\\b|const ${name}\\s*=`).test(read(rel))) out.push(rel);
      }
    };
    walk('lib');
    walk('app');
    return out;
  };
  assert.deepEqual(defs('unitChairs'), ['lib/seat-plan-engine/chair-order.ts']);
  assert.deepEqual(defs('chairNumbering'), ['lib/seat-plan-engine/chair-order.ts']);
  assert.match(read('lib/chair-numbers.server.ts'), /return chairNumbering\(groupTablesIntoUnits\(tables\), \(m\) => storedPoseM\(m, room\)\)/);
});

test('the seat plan numbers a unit’s chairs through the reader, never its members’ stored order', () => {
  const ed = stripComments(read('app/dashboard/[eventId]/seating/_components/seating-editor.tsx'));
  assert.match(ed, /const unitChairsOf = \(u: TableDisplayUnit\)[^=]*=> unitChairs\(u\.members, metrePoseOf\)/);
  // The open table's "1 … N", "Seat a guest in chair n", the first free chair and Seats › List all read it.
  assert.match(ed, /const chairsOf = \(u: TableDisplayUnit\) => unitChairsSat\(u\)\.map/);
  assert.match(ed, /const chairAt = \(u: TableDisplayUnit, n: number\)[^=]*=> unitChairsOf\(u\)\[n - 1\]/);
  assert.match(ed, /const firstFreeSeat = \(u: TableDisplayUnit\)[\s\S]{0,200}?unitChairsSat\(u\)\.find/);
  assert.match(ed, /const seats = unitChairsSat\(u\)\.map\(\(c, i\) => \(\{ tableId: c\.table\.table_id, seat: c\.seat, n: i \+ 1/);
  // No surface walks the members in their stored order to count chairs.
  assert.doesNotMatch(ed, /u\.members\.flatMap\(\(m\) => \{\s*const removed = removedSeatSet\(m\.removed_seats, m\.capacity\);\s*return occupantsFor\(m\)/);
  // The words that say "seat n" for a chair go through chairNo (the walk's number), never the piece's own index.
  assert.match(ed, /seat \$\{formatCount\(\(chairNo\(tableId, seat\) \?\? seat\) \+ 1\)\}/);
  assert.match(ed, /seatOf: \(id\) => \{[\s\S]{0,200}?chairNo\(g\.seated_table_id, g\.seat_number\)/);
  assert.match(ed, /tierLabel: \(t\) => roleSet\.tierLabels\[t\],\s*chairNo,/);
});

test('Seats › List says each chair’s number on the whole table (n), never its index on its piece', () => {
  const list = stripComments(read('app/dashboard/[eventId]/seating/_components/seat-list.tsx'));
  assert.match(list, /export type SeatListSeat = \{ tableId: string; seat: number; n: number;/);
  assert.doesNotMatch(list, /\bseat \+ 1\b|\.seat \+ 1/, 'the list counts a chair from its piece');
});

test('the printed plan’s roster reads the chairs in walking order; the server fills free chairs in it too', () => {
  const print = stripComments(read('lib/seat-plan-print.ts'));
  assert.match(print, /unitChairs\(u\.members, \(m\) => \(room \? storedPoseM\(m, room\) : null\)\)/);
  assert.match(stripComments(read('lib/seating-pdf.ts')), /room: roomBoxM\(floorPlan\)/);
  const actions = stripComments(read('app/dashboard/[eventId]/seating/actions.ts'));
  assert.match(actions, /const walkOf = unitResizeWalk\(/);
  assert.match(actions, /planUnitResize\(ordered, seatedHere, total, \{[\s\S]{0,200}?walkOf,/);
});
