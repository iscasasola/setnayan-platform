/**
 * 🛡 THE MAKERS SAY WHAT IS TRUE — Maker walkthrough 1 (22 Dec 2026, 390 × 844 and 1440 × 900, as a shop and as admin).
 *
 * Owner, 22 Dec 2026: "keep building the next versions of the makers" · 21 Dec: "make ring maker and other makers live".
 *
 *   1. A preview has no chat behind it: the Cake and Bag designers said "Sample shop · from your chat" in Admin › Studio ›
 *      Makers and on the shop's own preview. A preview now says "… · nothing is sent or saved" (the Shoe and Ring line),
 *      and while the maker opens the head says "Opening…" (it read "Opening… · from your chat").
 *   2. A count says its noun right: the Cake Maker's shop panel read "1 ways the tiers sit".
 *   3. Two shoe types share the name Loafer (men's and kids'): the shop's list said "Loafer" twice, with two prices and no
 *      way to tell them apart. A shared name now says its line.
 *   4. The Jewellery Maker makes earrings, necklaces and headpieces too: the Toolkit line and its locked panel said
 *      "Couples design their rings".
 *   5. The Shoe Maker's How to use it guide skipped its library (it now has one to tick, price and save), and said
 *      "Make a quote and price it yourself" — Make a quote opens with the library's prices filled in.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { SHOE_TYPES } from '@/lib/shoe-config';
import { SPECIALIZED_TOOLS } from '@/lib/specialized-tools';
import { WIDGET_GUIDES } from '@/lib/supplier-store-guides';

const WEB = join(__dirname, '..');
const src = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

test('1 · a preview says nothing is sent or saved, and the opening head says Opening… alone', () => {
  const cake = src('app/_components/cake-maker/cake-designer.tsx');
  assert.match(cake, /const previewSub = \(shop: string\) => `\$\{shop\} · nothing is sent or saved`/);
  assert.equal(cake.match(/sub=\{preview \? previewSub\(data\.shopName\) : undefined\}/g)?.length, 2, 'the start screen and the designer');
  const bag = src('app/_components/bag-maker/bag-designer.tsx');
  assert.match(bag, /sub=\{preview \? `\$\{data\.shopName\} · nothing is sent or saved` : undefined\}/);
  for (const [f, s] of [['cake', cake], ['bag', bag]] as const) {
    assert.match(s, /<Head shop=\{null\} sub=\{read\.s === 'failed' \? undefined : 'Opening…'\}/, `${f}: "Opening…" is not a shop`);
    assert.doesNotMatch(s, /<Head shop=\{read\.s === 'failed' \? null : 'Opening…'\}/, `${f}: "Opening… · from your chat"`);
  }
});

test('2 · the Cake Maker panel counts with countNoun, never "1 ways"', () => {
  const panel = src('app/vendor-dashboard/shop/_components/cake-maker-panel.tsx');
  assert.match(panel, /countNoun\(o\.arrangements\.length, 'way', 'ways'\)/);
  assert.doesNotMatch(panel, /formatCount\([^)]*\.length\)\} (ways|flavours|colours|accents|kinds|toppers)/);
});

test('3 · no two shoe types read the same on the shop’s list', () => {
  const panel = src('app/vendor-dashboard/shop/_components/shoe-maker-panel.tsx');
  assert.match(panel, /list: SHOE_TYPES\.map\(\(t\) => \(\{ id: t\.id, label: shoeTypeShopLabel\(t\) \}\)\)/);
  // The rule as the panel writes it, run over the real list.
  const label = (t: (typeof SHOE_TYPES)[number]) => (SHOE_TYPES.some((o) => o.id !== t.id && o.label === t.label) ? `${t.label} · ${t.line}` : t.label);
  const names = SHOE_TYPES.map(label);
  assert.equal(new Set(names).size, names.length, `a name is still shared: ${names.join(', ')}`);
  assert.ok(names.includes('Loafer · kids') && names.includes('Loafer · men'));
});

test('4 · the Jewellery Maker is for rings and jewellery, in the Toolkit and on its locked panel', () => {
  assert.equal(SPECIALIZED_TOOLS.find((t) => t.key === 'jewelry_tool')?.line, 'Couples design their rings and jewellery in your chat');
  assert.match(src('app/vendor-dashboard/shop/_components/ring-maker-panel.tsx'), /Couples design their rings and jewellery in your chat/);
});

test('5 · the Shoe Maker guide sets the library and saves it', () => {
  const steps = WIDGET_GUIDES.shoe_tool.steps.map((s) => s.title);
  assert.deepEqual(steps.slice(0, 2), ['Set your library', 'Check what clients see, then save']);
});

test('5b · the Shoe Maker guide says Make a quote opens with the library’s prices, as the shoe design card does', () => {
  const quote = WIDGET_GUIDES.shoe_tool.steps.find((s) => s.title === 'Quote from their design');
  assert.ok(quote, 'the quote step is gone');
  assert.match(quote.body, /Make a quote opens with your library’s prices filled in/);
  assert.doesNotMatch(quote.body, /price it yourself/);
  assert.match(src('app/_components/chat/cards/shoe-design-card.tsx'), /prefill=\{q \? \{ picked: \[\], offerCentavos: q\.offerCentavos, note: q\.note, lines: q\.lines \}/);
});
