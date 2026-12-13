/**
 * A CARD'S BADGES STAY INSIDE THE CARD (owner, 11 Dec 2026, screenshot of Suppliers › Find: two "VERIFIED SHOP" pills
 * drawn on top of the sticky Find · My list bar — *"verified is wrong"*).
 *
 * 🔑 WHY IT HAPPENED: on a card whose cover plays, the pills over the photo are lifted to `z-20` so they stay above
 * the slideshow. The card root made no stacking context of its own, so that `z-20` competed with the PAGE — and the
 * sticky bar is `z-[15]`. Scrolled under the bar, the pills rode over it.
 *
 * ✅ THE FIX: each face root is `isolate` — every z-index inside a card ranks only against the rest of that card.
 * This test fails if a face root loses it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(resolve(here, '../app/_components/service-face.tsx'), 'utf8');

test('the service face lifts some of its pills above the cover (the case this guards)', () => {
  assert.match(src, /pointer-events-none z-20/);
});

test('every service face root is its own stacking context, so a lifted pill never rides over the page', () => {
  const roots = [
    "'sn-frame sn-frame-flush relative isolate ",
    "'relative isolate flex h-full min-w-0 flex-col'",
    "'sn-frame relative isolate ",
    "'relative isolate flex flex-col gap-2'",
  ];
  for (const r of roots) assert.ok(src.includes(r), `face root lost \`isolate\`: ${r}`);
  assert.doesNotMatch(src, /'(sn-frame (sn-frame-flush )?)?relative flex /, 'a face root without `isolate`');
});
