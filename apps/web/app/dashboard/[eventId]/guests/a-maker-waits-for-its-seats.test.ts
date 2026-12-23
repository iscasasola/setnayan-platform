/**
 * a-maker-waits-for-its-seats.test.ts — 💧 SEATS AND MARCH DRAW NOTHING INTO THE GUESTS SCREEN WHILE THEY HYDRATE.
 *
 * Live, Admin › Problems, 6–23 Dec 2026: React #418 on direct loads of `/guests?gview=seats` and `?gview=march` (never
 * on the List or the Map). Each maker streams in its own Suspense boundary, so on a slow load the Guests screen is
 * already mounted when the maker hydrates and its seats are real elements. A portal drawn in that pass is something the
 * server never sent, so React threw the page away. Measured on the live page, 28 side-by-side loads: a maker handed a
 * seat while hydrating crashed 3 of 3 times before this fix and 0 of 7 after it.
 *
 * `renderToString` reads the same server snapshot as the hydration pass, so a lens that ALREADY holds its seats is
 * exactly the state the fault needed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import { GuestsLensContext, useGuestsLens, type GuestsLens } from './_components/guests-lens';

const seat = {} as HTMLElement;
const lens = { view: 'seats', slot: seat, toolsSlot: seat, countsSlot: seat, hasSides: true } as unknown as GuestsLens;

function read(view: 'seats' | 'march'): GuestsLens | null {
  let got: GuestsLens | null | undefined;
  function Probe() {
    got = useGuestsLens(view);
    return null;
  }
  renderToString(createElement(GuestsLensContext.Provider, { value: lens }, createElement(Probe)));
  assert.notEqual(got, undefined, 'the probe never ran');
  return got ?? null;
}

test('while it hydrates, a maker is handed no seat to draw into — and everything else as it is', () => {
  const got = read('seats');
  assert.ok(got, 'the view on screen still gets its lens');
  assert.equal(got.slot, null, 'the thumb row would be portaled in the hydration pass (React #418)');
  assert.equal(got.toolsSlot, null, 'the top row tools would be portaled in the hydration pass (React #418)');
  assert.equal(got.countsSlot, null, 'the top row counts would be portaled in the hydration pass (React #418)');
  assert.equal(got.hasSides, true);
});

test('a view that is not on screen still gets no lens', () => {
  assert.equal(read('march'), null);
});

test('no maker goes round the hook and reads the seats straight from the context', () => {
  const web = join(__dirname, '../../../..');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p)) files.push(p);
    }
  };
  walk(join(web, 'app/dashboard/[eventId]'));
  assert.ok(files.length > 200, `scanned only ${files.length} files`);
  const round = files
    .filter((f) => /useContext\(\s*GuestsLensContext\s*\)/.test(stripComments(readFileSync(f, 'utf8'))))
    .map((f) => relative(web, f));
  assert.deepEqual(round, ['app/dashboard/[eventId]/guests/_components/guests-lens.tsx']);
});
