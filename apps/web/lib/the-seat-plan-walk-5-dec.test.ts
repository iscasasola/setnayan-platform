/**
 * the-seat-plan-walk-5-dec.test.ts — the faults Ship found walking the live seat plan on 5 Dec 2026 (owner rulings in
 * the corpus DECISION_LOG "SEAT PLAN WALK FIXES"). One test per fault, against the shipped source; the seater's and the
 * counter's rules are executed in their own files (`a-vip-table-seats-the-couple-first.test.ts`,
 * `the-counter-is-one-drawing.test.ts`).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const dir = join(process.cwd(), 'app/dashboard/[eventId]/seating/_components');
const ED = stripComments(readFileSync(join(dir, 'seating-editor.tsx'), 'utf8'));

test('1 · a moved table (and the room size) is written by Done, ⌘S and Save — and leaving asks first, never writes silently', () => {
  /* 10 Dec 2026 (owner: changes wait for Done; drawing PR #8958 § 3 step 7): until then the lock's beforeRelease wrote
     the unsaved layout on every exit. Now Done, ⌘S and the leave question's Save write it; leaving with changes asks
     Save · Discard · Keep editing, and the lock's way out writes only the held table deletes. */
  assert.match(ED, /const writeLayoutNow = async \(\) => \{/);
  assert.match(ED, /const saveLayout = \(\) => \{[\s\S]{0,600}await writeLayoutNow\(\);/);
  const before = ED.slice(ED.indexOf('beforeRelease: () => {'), ED.indexOf('beforeRelease: () => {') + 300);
  assert.match(before, /const held = \[\.\.\.heldDeleteFlushes\.current\];/);
  assert.doesNotMatch(before, /layout|writeLayoutNow/, 'leaving writes the layout without asking');
  assert.doesNotMatch(ED, /layoutFlushRef/, 'the silent layout write on leaving is back');
  const save = ED.slice(ED.indexOf('const saveAll = '), ED.indexOf('const doneEditing = '));
  assert.match(save, /sendWaiting\(\)[\s\S]*?writeLayoutNow\(\)/, 'Done does not write the layout after the seats');
  // The position and the floor (room size) writes are both inside it.
  const w = ED.slice(ED.indexOf('const writeLayoutNow'), ED.indexOf('const saveLayout = () =>'));
  assert.match(w, /await answerOrGiveUp\(updateTablePosition\(fd\)\)/);
  assert.match(w, /await answerOrGiveUp\(saveFloorPlan\(fd\)\)/);
});

test('5 · the seat count is the live tables: a deleted table leaves it at once (never the load-time figure)', () => {
  assert.match(ED, /const totalSeats = totalCapacity;/);
  assert.match(ED, /const seatShortfall = Math\.max\(0, nonDeclinedCount - totalSeats\);/);
  const props = ED.slice(ED.indexOf('constraints: constraintsProp,'), ED.indexOf('setSeatingAutoplace,'));
  assert.doesNotMatch(props, /\btotalSeats,|\bseatShortfall,/, 'the page’s load-time seat count is read again');
});

test('small · the Room step says the size once: "12 × 18 m room · 1 part", never "12 × 18 m room · 12 × 18 m"', () => {
  assert.match(ED, /roomName\.endsWith\(' m room'\) \? roomName : `\$\{roomName\} · /);
});

test('6 · the Add box ghost draws the chosen shape: only a Round is round', () => {
  assert.match(ED, /const ghostRound = shapeHintFor\(addDraft\.type\) === 'round';/);
  assert.match(ED, /\$\{ghostRound \? 'rounded-full' : 'rounded-md'\} border-2 border-dashed/);
});

test('7 · a new table is drawn at the press (optimistic), untouchable until saved, gone again if the save fails', () => {
  assert.match(ED, /op\.type === 'add'\s*\?\s*\[\.\.\.state, op\.row\]/);
  const add = ED.slice(ED.indexOf('const commitAddTable'), ED.indexOf('const commitAddTable') + 2500);
  // drawn BEFORE the write is awaited, inside the same transition (a failure ends it and the row goes)
  assert.ok(add.indexOf("applyTableOpt({") < add.indexOf('await runGated(() => (floorWrites?.createTable ?? createTable)(fd))'));
  assert.match(add, /table_id: `\$\{PENDING_TABLE\}/);
  assert.match(ED, /isPendingTable\(t\.table_id\) \? 'pointer-events-none/);
});

test('small · one name: the "added" toast and the People sheet read nameOf, live', () => {
  assert.match(ED, /named: newId \? \{ tableId: newId, beside \} : undefined/);
  assert.match(ED, /const name = n \? shownNames\.get\(n\.tableId\) : undefined;/);
  assert.match(ED, /new Map\(tables\.map\(\(t\) => \[t\.table_id, nameOf\(t\)\]\)\),[\s\S]{0,160}\[tables, shownNames\]/);
});

const LIST = stripComments(readFileSync(join(dir, 'seat-list.tsx'), 'utf8'));
const ADD = stripComments(readFileSync(join(dir, 'seat-floor-add.tsx'), 'utf8'));

test('small · a guest searched at THEIR OWN table is said to be here already, never "No one by that name"', () => {
  assert.match(LIST, /const hereAlready = typed && rows\.length === 0/);
  assert.match(LIST, /already at this table\./);
});

test('small · "More shapes…" opens every shape in place: the same menu opens again at once, listing all of them', () => {
  assert.match(ADD, /if \(k === MORE\) \{\s*setAllShapes\(true\);\s*return void requestAnimationFrame\(\(\) => shapeRef\.current\?\.querySelector<HTMLButtonElement>\('\[data-floor-add-shape\]'\)\?\.click\(\)\);/);
  assert.match(ADD, /<div ref=\{shapeRef\}/);
});

test('small · "Move here" reads "placed by you" at once: the optimistic seat is a hand placement', () => {
  // 10 Dec 2026: the waiting list's one overlay (`applySeatOp`, lib/seat-plan-pending.ts) draws every hand move.
  const PENDING = readFileSync(join(process.cwd(), 'lib/seat-plan-pending.ts'), 'utf8');
  assert.match(PENDING, /seated_table_id: op\.tableId, seat_number: op\.seat, seat_placed_by: 'couple'/);
  assert.match(PENDING, /seated_table_id: op\.tableId, seat_number: null, seat_placed_by: 'couple'/);
  assert.match(ED, /\(state: SeatingGuest\[\], op: GuestSeatOp\) =>[^;]*?\bapplySeatOp\(state, op\)/, 'the plan does not draw the waiting moves through the one overlay');
});

test('small · a saved table is drawn where it is from the first paint, never at the default grid first', () => {
  assert.match(ED, /useState<Record<string, LocalPos>>\(\(\) => \{[\s\S]{0,200}for \(const t of tablesProp\) if \(t\.x_pos != null && t\.y_pos != null\) saved\[t\.table_id\]/);
});

test('small · the "2 m" scale bar is not drawn in Guests at any width (it sat on "4 seated · 2 to seat")', () => {
  assert.match(ED, /\{scaleBar && !inGuests \? \(/);
});
