/**
 * design-polish-guards.test.ts — the three ratchets that hold the design polish checklist (DESIGN.md § "Polish
 * checklist", owner 13 Dec 2026) count what they say, spare what they say, and their committed baselines agree with
 * the tree. The repo-wide runs are the CI steps themselves (`Lint focus ring`, `Lint full height`, `Lint raw hex`).
 *
 *   · rule 11 · `lint:focus-ring`  — `outline-none` / `outline: 'none'` with no visible focus replacement on the line;
 *   · rule 15 · `lint:full-height` — `h-screen`, `min-h-screen`, `max-h-screen`, `100vh` (use svh / dvh);
 *   · rule 10 · `lint:raw-hex`     — a raw hex colour outside the token home `app/globals.css`.
 *
 * 🛡 Sabotage, both directions (watched before this shipped): one `outline-none`, one `min-h-screen` and one
 * `bg-[#123456]` added to `components/thumb-row.tsx` each turned its CLI red (exit 1) naming that file and line;
 * removing them turned all three green (exit 0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guard as focusGuard, bareRemovals } from '../scripts/lint-focus-ring.mjs';
import { guard as heightGuard, vhHeights } from '../scripts/lint-full-height.mjs';
import { guard as hexGuard, rawHexes } from '../scripts/lint-raw-hex.mjs';

test('focus ring: a bare removal counts, any variant, inline style too', () => {
  assert.equal(bareRemovals('<input className="h-11 outline-none" />').length, 1);
  assert.equal(bareRemovals('<div className="focus:outline-none" />').length, 1);
  assert.equal(bareRemovals('<div className="focus-visible:outline-none" />').length, 1, 'the removal is not its own replacement');
  assert.equal(bareRemovals("<div style={{ outline: 'none' }} />").length, 1);
  assert.equal(bareRemovals('<div style={{ outline: 0 }} />').length, 1);
});

test('focus ring: a visible replacement on the line spares it; prose and longer words are not counted', () => {
  assert.equal(bareRemovals('<b className="outline-none focus-visible:ring-2 focus-visible:ring-mulberry" />').length, 0);
  assert.equal(bareRemovals('<b className="focus:outline-none focus:ring-2" />').length, 0);
  assert.equal(bareRemovals('<b className="outline-none focus-visible:outline-2 focus-visible:outline-mulberry" />').length, 0);
  assert.equal(bareRemovals('<b className="outline-none focus-within:shadow-m-md" />').length, 0);
  assert.equal(bareRemovals('<b className="outline-none focus-visible:ring-0" />').length, 1, 'ring-0 draws nothing');
  assert.equal(bareRemovals('// never outline-none here\nconst outline-nonesuch = 1;').length, 0);
});

test('full height: h-screen and 100vh count; svh / dvh do not', () => {
  assert.equal(vhHeights('<main className="min-h-screen md:h-screen max-h-screen" />').length, 3);
  assert.equal(vhHeights("<div style={{ height: 'calc(100vh - 56px)' }} className=\"h-[100vh]\" />").length, 2);
  assert.equal(vhHeights('<main className="min-h-svh h-dvh max-h-[100dvh]" style={{ height: "100svh" }} />').length, 0);
  assert.equal(vhHeights('.a { min-height: 100vh; }\n/* was 100vh */\n.b { height: 100dvh; }', 'x.css').length, 1);
  assert.equal(vhHeights('.a { background: url(//cdn.example/x.png); min-height: 100vh; }', 'x.css').length, 1, 'a CSS url is not a comment');
});

test('raw hex: 3, 4, 6 and 8 digits count; entities, anchors and longer words do not', () => {
  assert.equal(rawHexes('<p className="bg-[#fff] text-[#C24E25]" style={{ color: "#C24E2580", fill: "#abcd" }} />').length, 4);
  assert.equal(rawHexes('const a = "&#123;"; const b = "/page#fade"; const c = "#12345"; const d = "#reviews";').length, 0);
  assert.equal(rawHexes('// #C24E25 in a comment\n/* #fff */').length, 0);
  assert.equal(rawHexes('.a { color: #2c2a29; }\n/* #fff */', 'x.css').length, 1);
});

for (const [name, g] of [
  ['focus ring', focusGuard],
  ['full height', heightGuard],
  ['raw hex', hexGuard],
] as const) {
  test(`${name}: the committed baseline matches the tree, and the walk is not blind`, () => {
    const { files, counts } = g.scan();
    assert.ok(files >= g.MIN_FILES, `scanned ${files} files — the walk has gone blind`);
    const baseline = g.parseBaseline(readFileSync(g.BASELINE_PATH, 'utf8'));
    assert.ok(Object.keys(baseline).length > 10, 'the baseline is suspiciously empty');
    assert.deepEqual(g.compare(counts, baseline), [], `a file holds more than ${g.name}'s baseline allows`);
  });
}

test('raw hex: the token home is not scanned', () => {
  const baseline = hexGuard.parseBaseline(readFileSync(hexGuard.BASELINE_PATH, 'utf8'));
  assert.equal(baseline['apps/web/app/globals.css'], undefined);
});
