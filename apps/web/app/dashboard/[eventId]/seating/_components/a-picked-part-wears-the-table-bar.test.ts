/**
 * a-picked-part-wears-the-table-bar.test.ts — owner, 6 Dec 2026, on a booth picked in Guests › Seats › 2D:
 * *"look at the inconsistent toolbar of the item selected"*.
 *
 * A picked table got the slim card under the plan (`tableBar`); a picked booth got a pill floating over the plan whose
 * steps ran past its own right edge (Remove half out, Done outside, the name squeezed away) and whose supplier list lay
 * on the tables with no ground.
 *
 *   1 · When 2D is the room, a picked part hands its steps to `partBar` and draws no floating dock.
 *   2 · `partBar` is the table bar's card; the part's picker rides inside it; it shows where the table bar shows.
 *   3 · On a computer a part ends like a table: divider, quiet icon Remove, quiet icon Done — no word-pills.
 *   4 · Elsewhere (the Studio) the floating bar holds its steps and the picker above it is a card.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ed = readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8');
const dock = readFileSync(join(__dirname, 'seating-context-dock.tsx'), 'utf8');

test('1 · in the room a picked part draws no floating dock', () => {
  assert.match(ed, /if \(roomOnly\) return null;/);
});

test('2 · a picked part wears the table\'s own small menu, in the same place (drawing #8920)', () => {
  // One look for every pick: the table and the part are both `SeatTapMenu`, anchored to the piece on the floor.
  const table = ed.slice(ed.indexOf('const tableMenu = barTable'), ed.indexOf('const partMenu ='));
  const part = ed.slice(ed.indexOf('const partMenu ='), ed.indexOf("/* 🏪 THE BOOTH'S SUPPLIER PICKER"));
  assert.match(table, /<SeatTapMenu/);
  assert.match(part, /<SeatTapMenu/);
  assert.match(part, /marks=\{\{ 'data-seat-part-bar': selM\.kind \}\}/, 'the part bar anchor is gone');
  // A picker never rides inside the menu: Pick a supplier opens the house Sheet.
  assert.match(ed, /'pick-supplier': \{ onClick: \(\) => setBoothPickId\(b\.booth_id\) \}/);
  assert.match(ed, /\{dropConfirm \? null : tableMenu\}\s*\{dropConfirm \? null : partMenu\}/);
});

test('3 · on a computer a part ends with the table’s quiet icon Remove and Done', () => {
  const m = ed.slice(ed.indexOf('const removeBtn = big ?'), ed.indexOf('const seg = (opts'));
  assert.match(m, /<ActionButton tone="danger" quiet iconOnly icon=\{Trash2\} label="Remove"/);
  assert.match(m, /<ActionButton tone="neutral" quiet iconOnly icon=\{X\} label="Done"/);
  assert.doesNotMatch(m, /border-danger-300|\$\{actBtn\}/, 'a bordered word-pill is back');
  assert.doesNotMatch(ed, /!min-h-\[26px\]/, 'the shape pills are squeezed shorter than the bar again');
  assert.doesNotMatch(readFileSync(join(__dirname, 'venue-parts-dock.tsx'), 'utf8'), /!min-h-\[26px\]/, 'a venue part’s pills are squeezed again');
});

test('4 · the floating bar holds its steps; its picker is a card', () => {
  assert.doesNotMatch(dock, /max-w-\[min\(92vw,32rem\)\]/, 'the bar is capped again and its steps spill out');
  assert.match(dock, /max-w-full items-center gap-1\.5 overflow-x-auto rounded-full/);
  assert.match(dock, /overflow-y-auto rounded-xl border border-ink\/10 bg-cream\/95 shadow-lg/, 'the picker has no ground');
});
