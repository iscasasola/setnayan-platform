/** 👥 Two price brackets never hold the same guest count (31 Dec 2026): refused with the fix, and said in the quote. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { bracketsFor, bracketsRefusal, sameBrackets, twoPricesLine, type PriceBracket } from './price-brackets';
import { quoteFromServiceCards, type CardForQuoteInput } from './quote-from-service-card';

const code = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));
const b = (min_pax: number | null, max_pax: number | null, price_php = 100): PriceBracket => ({ min_pax, max_pax, price_php });

test('brackets side by side are fine, in any order', () => {
  for (const ok of [[], [b(null, null)], [b(50, 100), b(101, 150)], [b(101, null), b(null, 100)], [b(1, 1), b(2, 2)]]) assert.equal(bracketsRefusal(ok), null);
});

test('a shared edge is refused with the fix', () => {
  assert.equal(bracketsRefusal([b(50, 100), b(100, 150)]), '100 guests is in two price brackets. Make it 50–100 and 101–150.');
  assert.equal(bracketsRefusal([b(100, null), b(null, 100)]), '100 guests is in two price brackets. Make it up to 100 and 101 or more.');
});

test('a wider overlap too, also when it is not with the row before', () => {
  assert.equal(bracketsRefusal([b(80, 150), b(50, 100)]), '80–100 guests is in two price brackets. Make it 50–100 and 101–150.');
  assert.equal(bracketsRefusal([b(1, 500), b(10, 20)]), '10–20 guests is in two price brackets. Change one, so each guest count has one price.');
  assert.match(bracketsRefusal([b(1, 500), b(501, 600), b(550, 700)])!, /^550–600 guests/);
  assert.match(bracketsRefusal([b(1, 500), b(10, 20), b(200, 210)])!, /in two price brackets/);
  assert.equal(bracketsRefusal([b(null, null), b(null, null)]), 'Any number of guests is in two price brackets. Change one, so each guest count has one price.');
});

test('"up to" under "from" says which way round', () => {
  assert.equal(bracketsRefusal([b(100, 50)]), 'A price bracket goes from 100 up to 50 guests. Make it 50–100.');
});

test('brackets nobody touched are the stored ones, whatever they say', () => {
  assert.equal(sameBrackets([b(50, 100), b(100, 150)], [b(50, 100), b(100, 150)]), true);
  assert.equal(sameBrackets([b(50, 100, 5)], [{ min_pax: 50, max_pax: 100, price_php: '5' as unknown as number }]), true);
  assert.equal(sameBrackets([b(50, 100, 6)], [b(50, 100, 5)]), false);
  assert.equal(sameBrackets([b(50, 100)], [b(50, 100), b(100, 150)]), false);
});

test('both saves ask it, and an edit only of brackets it changed', () => {
  const src = code('app/vendor-dashboard/services/actions.ts');
  assert.match(src, /const bracketWords = bracketsRefusal\(bracketRows\);\s*if \(bracketWords\) throw new Error\(bracketWords\);/);
  assert.match(src, /const bracketWords = stands && sameBrackets\(bracketRows, stands\.brackets as unknown as BracketDraft\[\]\) \? null : bracketsRefusal\(bracketRows\);\s*if \(bracketWords\) return back\(bracketWords\);/);
});

const card = (brackets: PriceBracket[]): CardForQuoteInput =>
  ({
    card: { vendor_service_id: 'c1', pricing_basis: 'fixed', starting_price_php: 100 },
    label: 'Buffet', inclusions: [], discounts: [], addons: [], chosenAddonIds: [], schedule: [],
    brackets: brackets.map((x, i) => ({ id: i, sort_order: i, ...x })),
  }) as unknown as CardForQuoteInput;
const seed = (pax: number, brackets: PriceBracket[]) => quoteFromServiceCards({ cards: [card(brackets)], pax, hours: 0, eventDate: null, eventDatePrecision: null, now: new Date(0) });

test('the quote takes the first that fits, as before, and says that two do', () => {
  const two = [b(50, 100, 100_000), b(80, 150, 200_000)];
  assert.equal(bracketsFor(two, 90).length, 2);
  const s = seed(90, two);
  assert.equal(s.lines[0]!.flatPhp, 100_000);
  assert.deepEqual(s.warnings, [{ kind: 'two_prices', cardId: 'c1', pax: 90, pricesPhp: [100_000, 200_000] }]);
  assert.deepEqual(seed(60, two).warnings, []);
  assert.deepEqual(seed(90, [b(50, 100, 7), b(80, 150, 7)]).warnings, [], 'the same price twice is one price');
  assert.equal(twoPricesLine(90, [100_000, 200_000]), 'Two price brackets fit 90 guests: ₱100,000 and ₱200,000. Check the price before you send.');
});

test('the line stands on the price line of that card, until its price is changed', () => {
  const src = code('app/_components/proposal-maker.tsx');
  assert.match(src, /w\.kind === 'two_prices' && !l\.dropped && l\.flatPhp === w\.pricesPhp\[0\] && items\.find\(\(x\) => x\.cardId === w\.cardId\)\?\.key === l\.key/);
  assert.match(src, /cardWarnings\.some\(\(w\) => w\.kind !== 'two_prices'\)/, 'and is not said twice');
});

test('a bracket price can be read on a phone, and the shut row says how many there are', () => {
  const ed = code('app/vendor-dashboard/services/_components/service-list-editors.tsx');
  assert.match(ed, /className="input-field w-0 flex-\[1\.8\] px-2"\s*aria-label="Bracket price"/);
  assert.match(code('app/vendor-dashboard/services/_components/canvas-maker.tsx'), /by guest count` : ''\} empty="None" data="price-more"/);
});
