/**
 * 🧾 MAKE A QUOTE FROM A DESIGN CARD (supplier walk 4, 23 Dec 2026; owner, 23 Dec 2026: "Put Bouquet on sale" — six
 * makers send designs a shop quotes from). On a 360 px phone:
 *   1. one long service-card name made the whole form wider than its card: every price, the pencil and the Full
 *      quotation button were cut off;
 *   2. the note the COUPLE reads began "Not priced on your list: …" — the shop's own gap, sent to the bride;
 *   3. Send quote was greyed with no reason until a card was tapped.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');
const form = read('app/_components/chat/cards/make-quote-card.tsx');

test('1 · the form and its cards never grow past the card they sit in', () => {
  assert.doesNotMatch(form, /className="grid gap-(3|1\.5)"/, 'a bare grid column grows to its widest line');
  assert.match(form, /grid-cols-\[minmax\(0,1fr\)\] gap-1\.5" data-make-quote-cards/);
});

test('2 · what the shop has not priced is said to the shop, never in the note', () => {
  for (const f of ['bag-maker', 'bouquet-maker', 'ring-maker', 'jewel-maker', 'jewel-set']) assert.doesNotMatch(read(`lib/${f}.ts`), /`Not priced(?: on your list)?: \$\{/, f);
  assert.match(form, /data-make-quote-not-priced=""/);
  for (const k of ['bag', 'bouquet']) assert.match(read(`app/_components/chat/cards/${k}-design-card.tsx`), /notPriced: quote\.notPriced/, k);
  assert.match(read('lib/ring-maker.ts'), /notPriced: quote\.notPriced/);
});

test('3 · from a design, what is still missing is said from the start', () => {
  assert.match(form, /refusal && \(fromDesign \|\| /);
});
