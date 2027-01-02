/**
 * "CREW MEAL · INCLUDED" AND "TRANSPORTATION · INCLUDED" ON THE CLIENT'S QUOTE. A row the supplier left at "Included" is a
 * line the client reads: no amount, no part in any sum. A row not chosen writes nothing, and neither does a quote sent before.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import { QuoteCardLines } from '@/app/_components/quote-card-lines';
import { receiptFromStored, receiptMoney, wayLineItems, type ReceiptDraft } from './quote-receipt';
import { seedQuoteRevision } from './quote-revision-seed';
import { quoteChanges } from './quote-versions';
import { quoteLineDetailWords, quoteLinePriceWords } from './quote-line-price-words';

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
  const [dropped] = changed([buffet, crew], [buffet]);
  assert.deepEqual([dropped?.kind, dropped?.label, dropped?.fromWords], ['removed', 'Crew meal', 'Included']);
  const [later] = changed([buffet, transport], [buffet, { ...transport, detail: 'Quoted after site check' }]);
  assert.deepEqual([later?.kind, later?.fromWords, later?.toWords], ['changed', 'Included', 'Quoted after site check']);
});
