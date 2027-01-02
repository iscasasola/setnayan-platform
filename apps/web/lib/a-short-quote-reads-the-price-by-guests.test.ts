/**
 * 👥 THE CHAT'S "MAKE A QUOTE" PRICES A CARD FOR THE EVENT'S GUESTS (31 Dec 2026). It started at the card's "from" price
 * whatever the count: with 50–100 at ₱100,000 and 101–200 at ₱200,000, a client with 150 guests was offered ₱100,000.
 * The full quotation always read the brackets; both ask the same `flatPriceFor`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cardsForGuests, makeQuoteOfferStart, type MakeQuoteCardOption } from './make-a-quote';
import { quoteFromServiceCards, type CardForQuoteInput } from './quote-from-service-card';
import { flatPriceFor, type PriceBracket } from './price-brackets';
import { stripComments } from './strip-comments';

const code = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));
const b = (min_pax: number | null, max_pax: number | null, price_php: number): PriceBracket => ({ min_pax, max_pax, price_php });
const TWO = [b(50, 100, 100_000), b(101, 200, 200_000)];
const card = (brackets: readonly PriceBracket[]): MakeQuoteCardOption => ({ id: 'c1', name: 'Buffet', fromCentavos: 10_000_000, brackets });
const offer = (guests: Parameters<typeof cardsForGuests>[1], brackets = TWO) => makeQuoteOfferStart(cardsForGuests([card(brackets)], guests)) / 100;
const note = (guests: Parameters<typeof cardsForGuests>[1], brackets = TWO) => cardsForGuests([card(brackets)], guests)[0]!.priceNote;
const full = (pax: number, brackets: readonly PriceBracket[]) =>
  quoteFromServiceCards({
    cards: [{ card: { vendor_service_id: 'c1', pricing_basis: 'fixed', starting_price_php: 100_000 }, label: 'Buffet', inclusions: [], brackets, discounts: [], addons: [], chosenAddonIds: [], schedule: [] } as unknown as CardForQuoteInput],
    pax,
    hours: 0,
    eventDate: null,
    eventDatePrecision: null,
    now: new Date('2027-01-01T00:00:00Z'),
  }).lines[0]!.flatPhp;

test('50, 100, 101, 150, 200 and 201 guests: the bracket’s price, the same as the full quotation', () => {
  for (const [guests, php] of [[50, 100_000], [100, 100_000], [101, 200_000], [150, 200_000], [200, 200_000], [201, 100_000]] as const) {
    assert.equal(offer(guests), php, `${guests} guests`);
    assert.equal(full(guests, TWO), php, `${guests} guests, full quotation`);
    assert.equal(note(guests), undefined, `${guests} guests`);
  }
});

test('two prices fit: the first is taken, and the shop is told', () => {
  const both = [b(50, 100, 100_000), b(80, 200, 200_000)];
  assert.equal(offer(90, both), 100_000);
  assert.equal(note(90, both), 'Two price brackets fit 90 guests: ₱100,000 and ₱200,000. Check the price before you send.');
});

test('no count, or a count that could not be read: the starting price, and it says why', () => {
  assert.equal(offer(null), 100_000);
  assert.match(note(null)!, /^No guest count yet/);
  assert.equal(offer('unread'), 100_000);
  assert.match(note('unread')!, /couldn’t read the guest count/);
  // A bracket with no "from" holds 0 guests. A count nobody gave is not 0.
  assert.equal(offer(null, [b(null, 100, 50_000)]), 100_000);
});

test('a card with no brackets is as it was, and says nothing', () => {
  const plain = { id: 'c2', name: 'Arch', fromCentavos: 1_200_000 };
  assert.equal(cardsForGuests([plain], null)[0], plain);
});

test('only a card sold at one price has brackets, and they come with the card in one read', () => {
  const src = code('app/_components/chat/cards/card-calls.ts');
  assert.match(src, /brackets:vendor_service_price_brackets\(min_pax, max_pax, price_php\)/);
  assert.match(src, /brackets: r\.pricing_basis === 'per_pax' \|\| r\.pricing_basis === 'per_hour' \? \[\] : \(r\.brackets \?\? \[\]\)/);
});

test('the count is the page’s own: the one the full quotation opens at', () => {
  const page = code('app/vendor-dashboard/messages/[threadId]/page.tsx');
  assert.match(page, /const quoteGuests = openingPax\(guestCounts\.live, guestCounts\.atInquiry\) \?\? \(livePaxUnread \? 'unread' : null\);/);
  assert.match(page, /<ChatBox\s+quoteGuests=\{quoteGuests\}/);
  const form = code('app/_components/chat/cards/make-quote-card.tsx');
  assert.match(form, /cardsForGuests\(read\.data, guests\)/);
  assert.match(form, /on && c\.priceNote/);
  assert.doesNotMatch(form, /cards=\{read\.data\}/);
});

test('two brackets that overlap: the same one is taken in whatever order they were read', () => {
  const rows = [
    { min_pax: 80, max_pax: null, price_php: 3 },
    { min_pax: 50, max_pax: 200, price_php: 2 },
    { min_pax: 50, max_pax: 100, price_php: 1 },
    { min_pax: 80, max_pax: null, price_php: 4 },
  ];
  for (const r of [rows, [...rows].reverse()]) assert.deepEqual(flatPriceFor(9, r, 90), { php: 1, fits: [1, 2, 3, 4] });
});
