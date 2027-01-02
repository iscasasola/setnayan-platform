/**
 * 👥 THE CHAT'S "MAKE A QUOTE" AND A CARD SOLD BY THE HEAD (2 Jan 2027). A ₱650-a-guest card opened with ₱650 as the whole
 * offer, and Send quote was lit. It opens at the rate × the guests, as the full quotation bills it, or asks for the price.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cardsForGuests, headNoteStands, headRate, makeQuoteOfferStart, makeQuoteRefusal, type MakeQuoteCardOption, type QuoteGuestCount } from './make-a-quote';
import { soldByThe } from './mall-card';
import { receiptFromCards, receiptLineUnpriced, receiptMoney, receiptRefusal } from './quote-receipt';
import { discountAnchorPhp, type ServiceCardForQuote } from './quote-from-service-card';
import { stripComments } from './strip-comments';

const buffet = (min = 0, of: 'guest' | 'meal' = 'guest'): MakeQuoteCardOption => ({ id: 'c1', name: 'Buffet', fromCentavos: 65_000, brackets: [], each: { pricePhp: 650, min, of } });
const arch: MakeQuoteCardOption = { id: 'c2', name: 'Arch', fromCentavos: 1_200_000 };
const open = (guests: QuoteGuestCount, ...cards: MakeQuoteCardOption[]) => cardsForGuests(cards, guests);
const may = (offerCentavos: number) => makeQuoteRefusal({ picked: 1, offerCentavos, validUntil: '2027-01-16', todayIso: '2027-01-02', eventDate: '2027-07-17' });

test('with a guest count: the rate × the guests, never under the card’s least, the same as the full quotation', () => {
  for (const [guests, min] of [[120, 0], [1, 0], [30, 50], [50, 50], [51, 50]] as const) {
    const cards = open(guests, buffet(min));
    const full = discountAnchorPhp({ pricing_basis: 'per_pax', per_pax_price_php: 650, min_pax: min } as ServiceCardForQuote, [], guests);
    assert.equal(makeQuoteOfferStart(cards) / 100, full, `${guests} guests, least ${min}`);
  }
  assert.equal(open(120, buffet())[0]!.priceNote, '₱650 × 120 guests.');
  assert.equal(open(30, buffet(50))[0]!.priceNote, '₱650 × 50 guests, the least this card is sold for.');
});

test('nobody to count: no offer is filled in, Send waits for one, and the card says why', () => {
  for (const guests of [null, 'unread', 0] as const) {
    const cards = open(guests, buffet());
    assert.equal(makeQuoteOfferStart(cards), 0);
    assert.equal(may(makeQuoteOfferStart(cards)), 'Type your offer.');
    assert.match(cards[0]!.priceNote!, /^Your price is ₱650 a guest, and .*Type the whole price\.$/);
  }
  assert.equal(makeQuoteOfferStart(open(null, buffet(50))), 3_250_000, 'its least number is a real price');
  assert.equal(makeQuoteOfferStart(open(null, buffet(), arch)), 0, 'a sum without the buffet would read as the whole price');
});

test('crew meals are counted by the crew, never by the guests', () => {
  const [meal] = open(120, buffet(0, 'meal'));
  assert.equal(meal!.fromCentavos, null);
  assert.equal(meal!.priceNote, 'Your price is ₱650 a meal. Type the whole price.');
});

test('itemised: the same total, or a line that asks for its price', () => {
  const some = receiptFromCards(open(120, buffet()));
  assert.equal(receiptMoney(some).net, 7_800_000);
  const none = receiptFromCards(open(null, buffet()));
  assert.ok(receiptLineUnpriced(none.lines[0]!));
  assert.ok(receiptRefusal(none, receiptMoney(none)));
});

test('the card is read with its rate and its least number, and the row says what the price is for', () => {
  const code = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));
  assert.match(code('app/_components/chat/cards/card-calls.ts'), /pricing_basis, per_pax_price_php, min_pax, .*brackets:/);
  assert.match(code('app/_components/chat/cards/make-quote-card.tsx'), /: headRate\(c\)\}<\/span>/);
  assert.equal(headRate({ each: { pricePhp: 650, min: 0, of: 'guest' } }), '₱650 / guest');
  assert.equal(soldByThe('crew_meals'), 'meal');
  assert.equal(soldByThe('catering'), 'guest');
});

test('a quote waits on the host: every Answer on the event’s Home opens My list, where the quote stands', () => {
  for (const p of ['lib/event-today.ts', 'app/dashboard/[eventId]/_components/home-control-faces.ts', 'app/dashboard/[eventId]/_components/home-control-row.tsx']) {
    const src = stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));
    assert.doesNotMatch(src, /vendors\?tab=shortlist`/, `${p} opens Find`);
  }
});

test('the sum stands only beside the price it explains', () => {
  const [c] = open(120, buffet());
  const at = (offerCentavos: number, pricePhp: number | null = null) =>
    headNoteStands(c!, { offerCentavos, startCentavos: 7_800_000, lines: pricePhp == null ? null : [{ cardId: 'c1', pricePhp, qty: 1 }] });
  assert.equal(at(7_800_000), true);
  assert.equal(at(7_000_000), false, 'their own offer');
  assert.equal(at(7_000_000, 78_000), true, 'a discount on the receipt leaves the card’s line');
  assert.equal(at(7_000_000, 70_000), false, 'their own price on the line');
  const [asks] = open(null, buffet());
  assert.equal(headNoteStands(asks!, { offerCentavos: 0, startCentavos: 0, lines: null }), true);
  assert.equal(headNoteStands(asks!, { offerCentavos: 7_000_000, startCentavos: 0, lines: null }), false);
  assert.equal(headNoteStands(arch, { offerCentavos: 1, startCentavos: 2, lines: null }), true, 'a card at one price keeps its note');
});
