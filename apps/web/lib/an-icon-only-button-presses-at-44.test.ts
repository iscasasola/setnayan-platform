/**
 * 👆 AN ICON-ONLY BUTTON PRESSES AT 44 × 44 (cloud brief 5, 10 Dec 2026) — the source half of the guard. The measured
 * half (the walk's `tapTargetsProbe()` and `elementFromPoint` on the shipped stylesheet, drawn at 375) is
 * `tests/e2e/an-icon-only-button-presses-at-44.spec.ts`.
 *
 * A live walk at 375 measured icon-only ActionButtons (the settings cog, Select, Minimize, Close) pressing 40 wide: the
 * shared `.ab::after` press grew them tall only. Held here:
 *   1. the icon-only halo reaches 46 ACROSS (left and right), the same reach as `.sn-hit-2d`;
 *   2. it skips a button `useFitRow` has seen, and the fit pass marks a button seen BEFORE it measures (else the
 *      halo would add to the row's `scrollWidth` and strip words the row has room for);
 *   3. a group whose buttons sit < 4 px apart keeps the halo vertical (`[data-press-tight]`, and the seat plan's
 *      zoom pill, whose three buttons touch), and each known tight group still carries its mark.
 *
 * SABOTAGE: change a 46 → RED; drop `:not([data-fit-seen])` → RED; move `data-fit-seen` after the measure → RED; take
 * `data-press-tight` off the chat composer's tool row → RED.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import { ruleBody } from './press-reach';

const WEB = join(import.meta.dirname, '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
const css = stripComments(read('app/globals.css'));

test('the icon-only halo reaches 46 across, and only on a button the fit pass has not seen', () => {
  const after = ruleBody(css, '.ab.icon-only:not([data-fit-seen])::after');
  assert.ok(after, 'the icon-only halo is gone — an icon-only ActionButton presses 40 wide again');
  for (const side of ['left', 'right']) {
    assert.match(after!, new RegExp(`${side}: min\\(0px, calc\\(\\(100% - 46px\\) / 2\\)\\);`), `the halo's ${side} no longer reaches 46`);
  }
  assert.equal(ruleBody(css, '.ab.icon-only::after'), null, 'the halo bleeds sideways inside a useFitRow row — its scrollWidth would read as overflow');
  // The base press it adds to is still there: vertical, 46 around the centre.
  assert.match(ruleBody(css, '.ab::after') ?? '', /top: min\(0px, calc\(\(100% - 46px\) \/ 2\)\)/, '.ab::after lost its vertical reach');
});

test('the fit pass marks a button seen before it measures the row', () => {
  const src = stripComments(read('components/action-button.tsx'));
  const body = src.slice(src.indexOf('export function fitRow('));
  const seen = body.indexOf("setAttribute('data-fit-seen'");
  const measure = body.indexOf('fits(row, field)');
  assert.ok(seen > 0 && measure > 0, 'fitRow changed shape — re-read this guard');
  assert.ok(seen < measure, 'fitRow measures before it marks the buttons seen — the icon-only halo would count as overflow');
});

test('a group whose buttons sit < 4 px apart keeps the halo vertical', () => {
  const at = css.indexOf('[data-press-tight] > .ab.icon-only::after');
  assert.ok(at > 0, 'the [data-press-tight] rule is gone — a halo reaches over a touching neighbour');
  const rule = css.slice(at, css.indexOf('}', at) + 1);
  assert.match(rule, /\{\s*left: 0; right: 0; \}$/, 'the tight-group rule no longer keeps the halo vertical');
  assert.ok(rule.includes('[data-seat-plan-zoom] > .ab.icon-only::after'), "the seat plan's zoom pill (three touching buttons) lost its vertical-only halo");
  // Each tight group still wears its mark (the PR's list, 10 Dec 2026).
  assert.match(read('app/_components/chat-send-form.tsx'), /<div className="flex min-w-0 items-end gap-0\.5" data-press-tight="">/, 'the chat composer tools (2 px apart) lost data-press-tight');
  assert.match(
    read('app/dashboard/[eventId]/studio/mood-board/_components/mood-board-studio.tsx'),
    /data-mood-board-swatches=\{pick\.who\} data-press-tight="">/,
    "the mood board's ＋ beside the last colour (0 px) lost data-press-tight",
  );
  assert.match(read('app/dashboard/[eventId]/seating/_components/seat-floor-zoom.tsx'), /data-seat-plan-zoom=""/, 'the seat zoom pill lost the hook its rule names');
});
