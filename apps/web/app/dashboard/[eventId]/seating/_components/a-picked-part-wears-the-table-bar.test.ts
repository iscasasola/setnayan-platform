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
  assert.match(ed, /if \(roomOnly\) \{\s*partBarParts = \{ glyph, name, panel, body: mBody \};\s*return null;\s*\}/);
});

test('2 · the part bar is the table bar’s card, picker inside, in the same place', () => {
  const bar = ed.slice(ed.indexOf('const partBar = partBarParts'), ed.indexOf('const boothCardRow'));
  assert.match(bar, /rounded-2xl bg-cream px-1 py-1\.5 shadow-lg/, 'not the table bar’s card');
  assert.match(ed, /data-seat-table-bar=\{st\.table_id\}\s*className="pointer-events-auto flex min-w-0 flex-col gap-1\.5 rounded-2xl bg-cream px-1 py-1\.5 shadow-lg"/);
  assert.match(bar, /pb\.panel \? <div className="max-h-\[40vh\] overflow-y-auto/, 'the picker is not inside the card');
  assert.match(ed, /tableBar \?\? \(partBarBeside \? null : partBar\) \?\? startCard/);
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
