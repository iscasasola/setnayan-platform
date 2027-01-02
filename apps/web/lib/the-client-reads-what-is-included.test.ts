/**
 * "CREW MEAL · INCLUDED" AND "TRANSPORTATION · INCLUDED" ON THE CLIENT'S QUOTE. A row the supplier left at "Included" is a
 * line the client reads: no amount, no part in any sum. A row not chosen writes nothing, and neither does a quote sent before.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import { QuoteCardLines } from '@/app/_components/quote-card-lines';
import { receiptFromStored, receiptMoney, receiptRefusal, wayLineItems, type ReceiptDraft } from './quote-receipt';
import { seedQuoteRevision } from './quote-revision-seed';
import { quoteChanges } from './quote-versions';
import { acceptedQuoteTerms } from './accepted-quote-terms';
import { counterableLines } from './chat-cards';
import { quoteLinesOf } from './chat-deal';
import { splitProposalToCosting } from './quote-detection';
import { saysOnlyHow, quoteLineDetailWords, quoteLinePriceWords } from './quote-line-price-words';

(globalThis as unknown as { React: unknown }).React = React;

const buffet = { label: 'Buffet', detail: null, amount_centavos: 1_000_000 };
const crew = { label: 'Crew meal', detail: 'Included', amount_centavos: null };
const transport = { label: 'Transportation', detail: 'Included', amount_centavos: null };
const ways = (c: ReceiptDraft['crew']['mode'], t: ReceiptDraft['transport']['mode']) => ({ crew: { mode: c, size: 0, perHeadPhp: 0 }, transport: { mode: t, flatPhp: 0 } });

test('a chosen "Included" is a line of its own, and a row not chosen is none', () => {
  assert.deepEqual(wayLineItems(ways('included', 'included')), [crew, transport]);
  assert.deepEqual(wayLineItems(ways(null, null)), []);
});

test('the client reads the word once, never "Complimentary"', () => {
  assert.deepEqual([quoteLinePriceWords(crew), quoteLineDetailWords(crew)], ['Included', null]);
  const html = renderToStaticMarkup(React.createElement(QuoteCardLines, { items: [buffet, crew, transport] }));
  assert.equal(html.match(/Included/g)?.length, 2);
  assert.doesNotMatch(html, /Complimentary/);
});

test('it moves no sum, and comes back as chosen when the quote is opened again', () => {
  const d = receiptFromStored([buffet, crew, transport]);
  assert.deepEqual([d.crew.mode, d.transport.mode, d.lines.length], ['included', 'included', 1]);
  const m = receiptMoney(d);
  assert.equal(m.net, 1_000_000);
  assert.deepEqual(m.lineItems, [buffet, crew, transport]);
  assert.equal(receiptMoney({ ...d, ...ways(null, null) }).net, 1_000_000);
  const seed = seedQuoteRevision({ public_id: 'q', title: null, total_centavos: 1_000_000, status: 'sent', sent_at: null, rendered_body: null, valid_until: null, payment_method_ids: [], line_items: [buffet, crew, transport] });
  assert.deepEqual([seed.ways.crew.mode, seed.ways.transport.mode, seed.lines.length], ['included', 'included', 1]);
});

test('a later quote that drops an "Included" shows it among what changed', () => {
  const side = (lines: unknown[]) => ({ totalCentavos: 1_000_000, lines }) as unknown as Parameters<typeof quoteChanges>[0];
  const changed = (was: unknown[], now: unknown[]) => quoteChanges(side(was), side(now)).lines;
  assert.deepEqual(changed([buffet, crew], [buffet]), [{ kind: 'removed', label: 'Crew meal', from: null, fromWords: 'Included' }]);
  assert.deepEqual(changed([buffet, transport], [buffet, { ...transport, detail: 'Quoted after site check' }]), [
    { kind: 'changed', label: 'Transportation', from: null, to: null, fromWords: 'Included', toWords: 'Quoted after site check' },
  ]);
});

test('once accepted, the hosts’ list says the word and never ₱0; the lines still add up to the total', () => {
  const free = { label: 'Uplights', detail: 'Complimentary', amount_centavos: null };
  const terms = acceptedQuoteTerms([{ status: 'accepted', total_centavos: 1_000_000, line_items: [buffet, crew, transport, free] }] as unknown as Parameters<typeof acceptedQuoteTerms>[0])!;
  assert.deepEqual(terms.lines.map((l) => [l.label, l.detail, l.noAmount]), [
    ['Buffet', null, null],
    ['Crew meal', null, 'Included'],
    ['Transportation', null, 'Included'],
    ['Uplights', null, 'Complimentary'],
  ]);
  assert.equal(terms.lines.reduce((sum, l) => sum + l.amountCentavos, 0), 1_000_000);
});

test('it is no price: it cannot be countered, costs nothing, and alone it is not a quote', () => {
  assert.deepEqual(counterableLines(quoteLinesOf([buffet, crew, transport])).map((l) => l.label), ['Buffet']);
  assert.deepEqual(splitProposalToCosting(1_000_000, [buffet, crew, transport]), splitProposalToCosting(1_000_000, [buffet]));
  assert.equal([crew, transport].every(saysOnlyHow), true);
  assert.equal([buffet, crew].every(saysOnlyHow), false);
  // An unpriced line beside them keeps the chat's quote from being sent.
  const d = receiptFromStored([crew, transport]);
  const line = { key: 'a', label: 'Buffet', pricePhp: 0, qty: 1, free: false, cardId: null, src: null };
  assert.match(receiptRefusal({ ...d, lines: [line] }, receiptMoney({ ...d, lines: [line] }))!, /Price every line/);
  assert.match(receiptRefusal(d, receiptMoney(d))!, /Add at least one line/);
});

test('a free line says "Complimentary" once; a detail of its own stays beside it', () => {
  assert.equal(quoteLineDetailWords({ detail: 'Complimentary', amount_centavos: null }), null);
  assert.equal(quoteLineDetailWords({ detail: 'Two trays', amount_centavos: null }), 'Two trays');
  assert.equal(quoteLineDetailWords({ detail: 'Included', amount_centavos: 50000 }), 'Included');
});
