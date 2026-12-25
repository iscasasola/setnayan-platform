/**
 * 🧩 ARRANGING THE GRAPHS KEEPS THE ONES THIS PAGE DOES NOT DRAW. A shop can have a graph on its page that is not drawn
 * now (its plan or badge has not opened it, or the read failed). "Done" used to save only what was on screen, so moving
 * one graph dropped the others for good (shop walk, 25 Dec 2026: bench and price went).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { endSentence } from '@/lib/end-sentence';
import { buildGrowthRecs } from '@/lib/vendor-growth-recs';

const read = (p: string) => stripComments(readFileSync(join(__dirname, p), 'utf8'));

test('the carousel names what it does not draw, and the save sends it back', () => {
  assert.match(read('_components/analytics-carousel.tsx'), /keep=\{\(props\.order \?\? DEFAULT_INSTALLED_GRAPHS\)\.filter\(\(k\) => !cards\.some\(\(c\) => c\.key === k\)\)\}/);
  const done = read('../shop/store/_components/store-client.tsx').split('const done = () =>')[1]!.split('const move')[0]!;
  const own = done.indexOf("for (const i of order) fd.append('key', i.key)");
  const kept = done.indexOf("for (const k of keep) fd.append('key', k)");
  assert.ok(own > 0 && kept > own, 'the undrawn keys go after the ones on screen');
});

test('the risen graph shows one face of the switch, so its name has room', () => {
  assert.match(read('_components/graph-tile.tsx'), /<span className="ag-head-sw">\{control\}<\/span>/);
  const css = readFileSync(join(__dirname, '_components/analytics-growing.css'), 'utf8');
  assert.match(css, /\n\.ag-head-sw \.ag-ws \{ display: none; \}/);
  assert.match(css, /@media \(max-width: 639px\) \{\n  \.ag-head-sw \.ag-wl \{ display: none; \}\n  \.ag-head-sw \.ag-ws \{ display: inline; \}/);
});

test('a recommendation promises no multiple nobody measured', () => {
  for (const r of buildGrowthRecs(null)) assert.doesNotMatch(r.body, /\d\s*[×x]\s/);
});

test('a name that ends in a full stop gets no second one', () => {
  assert.equal(endSentence('Cruz Catering Co.'), 'Cruz Catering Co.');
  assert.equal(endSentence('Cruz Catering'), 'Cruz Catering.');
});
