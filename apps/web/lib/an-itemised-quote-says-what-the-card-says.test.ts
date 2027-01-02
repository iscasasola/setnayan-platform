/**
 * 🍽🚚 ITEMISE OPENS CREW MEAL AND TRANSPORT AS THE CARD SAYS THEM (2 Jan 2027). Both rows opened as "Included" for every
 * card. One rule with the full quotation (`cardCrewAndTravel`); what no card says, or two cards say differently, the
 * supplier chooses.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardCrewAndTravel } from './package-line-pricing';
import { quoteFromServiceCards, type QuoteFromCardsInput } from './quote-from-service-card';
import { followCards, receiptFromCards, receiptMoney, receiptRefusal, waysOfCards } from './quote-receipt';

type Says = Parameters<typeof cardCrewAndTravel>[0];
const card = (id: string, says: Says) => ({ id, name: id, fromCentavos: 1_000_000, ways: cardCrewAndTravel(says) });
const open = (...says: Says[]) => waysOfCards(says.map((s, i) => card(`c${i}`, s)));
const SAYS: Says[] = [
  { crew_meal_included: true, transport_included: true },
  { crew_meal_required: true, crew_size: 6, transport_flat_fee_php: 2500 },
  { crew_meal_required: false, transport_flat_fee_php: null },
];

test('the rows open as the card says; what it does not say is left to the supplier', () => {
  assert.deepEqual(open(SAYS[0]!), { crew: { mode: 'included', size: 0, perHeadPhp: 0 }, transport: { mode: 'included', flatPhp: 0 } });
  assert.deepEqual(open(SAYS[1]!), { crew: { mode: 'charge', size: 6, perHeadPhp: 0 }, transport: { mode: 'flat', flatPhp: 2500 } });
  assert.deepEqual(open(SAYS[2]!), { crew: { mode: null, size: 0, perHeadPhp: 0 }, transport: { mode: 'distance', flatPhp: 0 } });
});

test('the full quotation reads a card by the same rule', () => {
  for (const says of SAYS) {
    const c = { card: { vendor_service_id: 'c', pricing_basis: 'fixed', starting_price_php: 10000, ...says }, label: 'Buffet', brackets: [], inclusions: [], addons: [], chosenAddonIds: [], discounts: [], schedule: [] };
    const seed = quoteFromServiceCards({ cards: [c], pax: 50, eventDate: null, now: new Date('2027-01-02') } as unknown as QuoteFromCardsInput);
    assert.deepEqual({ crew: seed.crew, transport: seed.transport }, cardCrewAndTravel(says));
  }
});

test('two cards that disagree leave the row to the supplier; two that agree fill it', () => {
  const both = open(SAYS[0]!, SAYS[1]!);
  assert.deepEqual([both.crew.mode, both.transport.mode], [null, null]);
  const silentToo = open(SAYS[0]!, { transport_included: true });
  assert.deepEqual([silentToo.crew.mode, silentToo.transport.mode], [null, 'included'], 'one card’s "included" is not the other’s promise');
  assert.equal(open(SAYS[1]!, SAYS[1]!).transport.flatPhp, 2500);
});

test('an unchosen row puts nothing in the quote and does not hold it back; a charge asks for its price', () => {
  const silent = receiptFromCards([card('c', {})]);
  const free = { ...silent, transport: { mode: null, flatPhp: 0 } };
  assert.deepEqual(receiptMoney(free).lineItems.map((l) => l.label), ['c']);
  assert.equal(receiptRefusal(free, receiptMoney(free)), null);
  const charged = receiptFromCards([card('c', SAYS[1]!)]);
  assert.match(receiptRefusal(charged, receiptMoney(charged))!, /Crew meal: type how many crew/);
  const priced = { ...charged, crew: { ...charged.crew, perHeadPhp: 300 } };
  assert.equal(receiptMoney(priced).net, 1_000_000 + 250_000 + 180_000);
});

test('a card picked later changes only what the supplier has not set', () => {
  const a = card('a', SAYS[0]!);
  const b = card('b', SAYS[1]!);
  const d = receiptFromCards([a]);
  assert.deepEqual([followCards(d, [a], [a, b]).crew.mode, followCards(d, [a], [a, b]).transport.mode], [null, null]);
  const set = { ...d, transport: { mode: 'flat' as const, flatPhp: 900 } };
  assert.deepEqual(followCards(set, [a], [a, b]).transport, { mode: 'flat', flatPhp: 900 });
  assert.deepEqual(followCards(followCards(d, [a], [a, b]), [a, b], [a]), d);
});
