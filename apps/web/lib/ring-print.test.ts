/**
 * 💍 THE RING MAKER'S PRINTED PAGES — RING_MAKER_PLAN_2026-12-12 §6 and §7, step R4. Owner, 21 Dec 2026: "make ring
 * maker and other makers live".
 *
 *   1. The sizer prints at true size with its 5 cm test square, in mm only — no size system's number is invented.
 *   2. The worn-ring screen turns a matched circle into mm only once the screen is set with a card, and refuses the
 *      impossible.
 *   3. The build sheet carries every piece, says "size to confirm" when a size is not set, draws each band 1:1 from its
 *      own numbers, and carries no quote total.
 */
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import assert from 'node:assert/strict';
import { gownPageSvg } from './gown-pattern/export';
import { RING_SIZE_MM, startingRingConfig } from './ring-config';
import { ringQuoteOf, ringShopTemplate } from './ring-maker';
import { RING_CARD_MM, RING_SIZER_CIRCLES_MM, ringBuildSheetBook, ringCircFromScreen, ringSizerBook } from './ring-print';

const texts = (ops: readonly { k: string; text?: string }[]) => ops.filter((o) => o.k === 'text').map((o) => o.text!).join('\n');

test('1 · the sizer: one page, true size, a test square, mm only', () => {
  for (const paper of ['a4', 'letter'] as const) {
    const b = ringSizerBook(paper);
    assert.equal(b.pages.length, 1);
    const ops = b.pages[0]!.ops;
    assert.equal(ops.filter((o) => o.k === 'rect' && o.testSquare && o.w === 50 && o.h === 50).length, 1, 'one 5 cm square');
    const words = texts(ops);
    assert.match(words, /print at 100%/);
    assert.doesNotMatch(words, /₱|PHP|US size|UK size|ISO \d/, 'no price and no size system on the sizer');
    // every circle is drawn at its true inside diameter
    const circles = ops.filter((o) => o.k === 'path' && o.closed);
    assert.equal(circles.length, RING_SIZER_CIRCLES_MM.length);
    circles.forEach((c, i) => {
      if (c.k !== 'path') return;
      const xs = c.pts.map((p) => p[0]);
      const dia = Math.max(...xs) - Math.min(...xs);
      assert.ok(Math.abs(dia - RING_SIZER_CIRCLES_MM[i]! / Math.PI) < 0.05, `circle ${RING_SIZER_CIRCLES_MM[i]} mm`);
    });
    // every circle fits on the page
    for (const c of circles) if (c.k === 'path') for (const [x, y] of c.pts) assert.ok(x >= 0 && x <= b.aw && y >= 0 && y <= b.ah, 'a circle runs off the page');
    assert.match(gownPageSvg(ops, b.aw, b.ah), /^<svg[^>]*width="\d+\.\d\dmm"/, 'prints in mm');
  }
  assert.equal(RING_SIZER_CIRCLES_MM[0], RING_SIZE_MM.min);
  assert.ok(RING_SIZER_CIRCLES_MM.at(-1)! <= RING_SIZE_MM.max);
});

test('2 · the worn-ring screen reads mm only once set with a card', () => {
  // a screen at 4 px a mm: a card 342.4 px wide; an 17.2 mm ring is 68.8 px across → 54.0 mm round
  assert.equal(ringCircFromScreen(68.8, RING_CARD_MM.w * 4), Math.round(Math.PI * 17.2 * 10) / 10);
  assert.equal(ringCircFromScreen(0, 300), null);
  assert.equal(ringCircFromScreen(50, 0), null, 'not set with a card');
  assert.equal(ringCircFromScreen(400, 300), null, 'beyond any finger');
});

test('3 · the build sheet: every piece, size to confirm, 1:1 bands, no total', () => {
  const c = startingRingConfig('bridal');
  const o = ringShopTemplate();
  o.bandLabourCentavos = 100000;
  const q = ringQuoteOf(o, c);
  const sheet = ringBuildSheetBook({ title: 'Bridal set', who: 'Client A', quote: q, hands: c.pieces.map((p) => p.w) }, 'a4');
  const words = sheet.pages.map((p) => texts(p.ops)).join('\n');
  for (const p of q.pieces) assert.ok(words.includes(p.name), `${p.name} is on the sheet`);
  assert.match(words, /Size to confirm/);
  assert.match(words, /g est\./);
  assert.doesNotMatch(words, /Total|₱1,000/, 'no quote line or total on the sheet');
  for (const p of sheet.pages) assert.equal(p.ops.filter((o) => o.k === 'rect' && o.testSquare).length, 1, 'a test square on every page');
  // with a size: the side view's inner circle is the inside measurement at 1:1
  c.who.a.size = 54;
  c.who.b.size = 62;
  const q2 = ringQuoteOf(o, c);
  const s2 = ringBuildSheetBook({ title: 'Bridal set', who: 'Client A', quote: q2, hands: c.pieces.map((p) => p.w) }, 'a4');
  const w2 = s2.pages.map((p) => texts(p.ops)).join('\n');
  assert.doesNotMatch(w2, /Size to confirm/);
  const inner = s2.pages[0]!.ops.filter((o) => o.k === 'path' && o.closed && o.fill);
  const dias = inner.map((o) => (o.k === 'path' ? Math.max(...o.pts.map((p) => p[0])) - Math.min(...o.pts.map((p) => p[0])) : 0));
  assert.ok(dias.some((d) => Math.abs(d - 54 / Math.PI) < 0.05), 'a 54 mm band is drawn 17.2 mm across inside');
  for (const p of s2.pages) for (const op of p.ops) if (op.k === 'path') for (const [x, y] of op.pts) assert.ok(x >= -0.01 && x <= s2.aw + 0.01 && y >= -0.01 && y <= s2.ah + 0.01, 'drawn off the page');
});

test('4 · the doors: every way to a size is offered, and the pages load only when opened', () => {
  const read = (f: string) => stripComments(readFileSync(join(process.cwd(), f), 'utf8'));
  const designer = read('app/_components/ring-maker/ring-designer.tsx');
  assert.match(designer, /\{RING_SIZE_WAYS\.map\(\(x\) =>/, 'all four ways to a size are offered');
  assert.match(designer, /lazy\(\(\) => import\('\.\/ring-size-screens'\)/, 'the size screens load when opened');
  const card = read('app/_components/chat/cards/ring-design-card.tsx');
  assert.match(card, /lazy\(\(\) => import\('@\/app\/_components\/ring-maker\/ring-pages'\)/, 'the build sheet loads when opened');
  assert.match(card, /\{sheet && quote \? \(/, 'the build sheet is the jeweller’s (it needs their quote)');
  assert.match(card, /prefill=\{ringQuotePrefill\(quote, cards\)\}/, 'Make a quote is filled from the design');
  for (const f of ['app/_components/ring-maker/ring-size-screens.tsx', 'app/_components/ring-maker/ring-pages.tsx']) assert.doesNotMatch(read(f), /₱|centavos/i, `${f} carries a price`);
});
