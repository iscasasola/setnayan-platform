/**
 * 📱 THE GRID'S TOOLBAR FITS A PHONE IN EDIT (couple walk, 22 Dec 2026 — owner, 20 Dec: "keep going… you do not ask
 * decisions from me").
 *
 * The plan opens on the Grid (owner, 17 Dec 2026: "yes open seat plan straight into Grid"); a touch there takes Edit,
 * and in Edit the toolbar adds its own "‹ 2D" (the floating 2D · 3D · Grid picker steps away). Every tool was
 * `shrink-0` with fixed gaps, so the row needed ~400 px. Measured in /dev/guests-lab?part=screen&gview=seats → Edit:
 * "Tips" sat at 359–400 px on a 390, 375 AND 360 phone — half gone on an iPhone mini, wholly off a 360 Android, and
 * nothing scrolled to it.
 *
 * Below `sm` the row now drops its two hairline dividers and its gaps, and the back word and the not-seated count take
 * less padding (every tool keeps its 44 px target); measured after: Tips ends at 356 px on a 360 phone. A still
 * narrower screen scrolls the row sideways rather than losing a tool. From `sm` up nothing changes.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { stripComments } from './strip-comments';

const GRID = stripComments(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'dashboard', '[eventId]', 'seating', '_components', 'seat-room-grid.tsx'), 'utf8'),
);
const toolbar = GRID.slice(GRID.indexOf('role="toolbar" aria-label="Seat grid tools"') - 260, GRID.indexOf('data-room-grid-help=""'));

test('the toolbar row is compact below sm and scrolls rather than losing a tool', () => {
  const row = /<div className="([^"]*)" role="toolbar" aria-label="Seat grid tools"/.exec(GRID)?.[1] ?? '';
  for (const c of ['overflow-x-auto', 'px-1', 'sm:px-1.5', 'sm:gap-0.5']) assert.ok(row.split(' ').includes(c), `toolbar lost "${c}": ${row}`);
  assert.ok(!row.split(' ').includes('gap-0.5'), 'the phone row has its gaps back (it ran ~40 px past a 360 phone)');
});

test('the dividers step away on a phone; the back word and the count are slimmer there', () => {
  const dividers = [...toolbar.matchAll(/<span aria-hidden className="([^"]*h-6 w-px[^"]*)"/g)].map((m) => m[1]!);
  assert.equal(dividers.length, 2, 'the toolbar’s two dividers moved');
  for (const d of dividers) assert.match(d, /\bhidden\b.*\bsm:block\b/, `a divider shows on a phone again: ${d}`);
  assert.match(toolbar, /grid-flow-col gap-0\.5 pl-1 pr-1\.5 sm:pl-1\.5 sm:pr-2\.5`\} data-room-grid-close=""/);
  assert.match(toolbar, /ml-auto inline-flex min-h-11 shrink-0 items-center gap-1\.5 rounded-full px-1\.5 [^"]*sm:px-2\.5"/);
});

test('every tool keeps its 44 px target', () => {
  assert.match(GRID, /const toolFace = 'grid h-11 shrink-0/);
  assert.match(GRID, /const tool = `\$\{toolFace\} w-11`;/);
});
