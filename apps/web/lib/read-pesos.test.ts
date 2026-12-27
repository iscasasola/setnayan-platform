/**
 * THE ONE READER OF A TYPED PESO AMOUNT (`lib/read-pesos.ts`) — it takes an amount as money is written, says what is
 * wrong with anything else, and never drops a mark.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as P from './read-pesos';
import { giftAmountSeen, giftAmountWrong } from './gift-record';
import { cleanWishPrice, wishPriceWrong } from './wish-list-studio';

const php = (t: unknown, centavos = false) => {
  const r = P.readPesos(t, { centavos });
  return r.kind === 'amount' ? r.php : r.kind === 'empty' ? null : r.words;
};

test('an amount is read however money is written', () => {
  for (const t of ['2500', '2,500', '2 500', '₱2,500', '₱ 2,500', 'PHP 2,500', 'P2,500', '  2,500 ', '2\u00a0500', '2500.00', '2,500.0', '002500', '\t₱2,500\n', 2500])
    assert.equal(php(t), 2500, JSON.stringify(t));
  assert.equal(php('1,234,567'), 1_234_567);
  for (const t of ['', '  ', null, undefined]) assert.equal(php(t), null);
});

test('centavos: kept where the box holds them, said where it does not — never glued on', () => {
  assert.equal(php('2,500.50', true), 2500.5);
  assert.equal(php('2500.5', true), 2500.5);
  assert.equal(php('0.75', true), 0.75);
  assert.equal(php('1,000,000.05', true), 1_000_000.05);
  assert.equal(php('2,500.50'), P.PESOS_WHOLE_ONLY);
  assert.equal(php('0.75'), P.PESOS_WHOLE_ONLY);
});

test('an amount that could mean two things is asked again, with centavos and without', () => {
  for (const c of [true, false])
    for (const t of ['2.500', '2,50', '25,00', '2,5', '2.500,50', '1.2.3', '1,000 000', '2 50', '12,3456', '2,500.505', '.5', '2500.', ',500'])
      assert.equal(php(t, c), P.PESOS_UNCLEAR, t);
});

test('below zero, zero, words and too long each say their own thing', () => {
  for (const t of ['-500', '−500', '– 500', '₱-500', '-₱500', -500]) assert.equal(php(t), P.PESOS_BELOW_ZERO, String(t));
  for (const t of ['0', '0.00', '000', 0]) assert.equal(php(t, true), P.PESOS_ZERO, String(t));
  for (const t of ['5e3', '1o0', '100k', '₱', '-', '2500 po', 'five', NaN, Infinity, {}, [], true]) assert.equal(php(t), P.PESOS_NOT_A_NUMBER, String(t));
  assert.equal(php('999,999,999'), 999_999_999);
  assert.equal(php('1,000,000,000'), P.PESOS_TOO_LONG);
  assert.equal(php('9'.repeat(400)), P.PESOS_TOO_LONG);
});

test('the gift and the wish price say those words, and the guest sees the amount written out', () => {
  assert.equal(giftAmountWrong('2,500.50'), P.PESOS_WHOLE_ONLY);
  assert.equal(giftAmountWrong('2,500'), null);
  assert.equal(cleanWishPrice('4 500'), 4500);
  assert.equal(wishPriceWrong(''), null);
  assert.equal(wishPriceWrong('45.50'), P.PESOS_WHOLE_ONLY);
  assert.equal(giftAmountSeen('Mira & Tomas', 250_050), 'Mira & Tomas will see that you sent ₱250,050.');
});

test('no gift or wish box takes a mark out of what is typed', () => {
  for (const f of [
    'app/[slug]/pabuya/_components/gift-record-sheet.tsx',
    'app/dashboard/[eventId]/launch/_components/studio-wish-gifts.tsx',
    'app/dashboard/[eventId]/launch/_components/studio-wish-list.tsx',
  ])
    assert.doesNotMatch(readFileSync(join(process.cwd(), f), 'utf8'), /value\.replace\(\/\[\^\\d/, f);
});
