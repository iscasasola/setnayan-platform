/**
 * A PESO AMOUNT GETS ITS COMMAS AS IT IS TYPED (owner 2026-10-30: "cannot place commas because it only shows number pad
 * now with period"). The number pad has no comma key, so the field puts them in — and saves the plain number.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatPesoTyping, pesoTypedNumber } from './peso-as-you-type';
import { buildCouplePaymentPlan, planAmountNumber, planPesosNumber, planPesosUnclear, planPreviewTotal } from './self-added-payment-plan';
import { PESOS_UNCLEAR, amountTyped } from './read-pesos';

describe('the words', () => {
  it('100000 → "100,000"', () => assert.equal(formatPesoTyping('100000').text, '100,000'));
  it('"1000000.5" → "1,000,000.5"', () => assert.equal(formatPesoTyping('1000000.5').text, '1,000,000.5'));
  it('pasting "₱295,000" still works', () => assert.equal(formatPesoTyping('₱295,000').text, '295,000'));
  it('one point, two centavo digits, no leading zeros', () => {
    assert.equal(formatPesoTyping('007').text, '7');
    assert.equal(formatPesoTyping('.5').text, '0.5');
  });
  it('the point stays, also where a box takes whole pesos: its reader says so', () => assert.equal(formatPesoTyping('80000.50').text, '80,000.50'));
});

describe('typed key by key is the same as pasted: an amount that could mean two is asked, never made smaller', () => {
  const type = (keys: string, from = '') => {
    const seen: string[] = [];
    let box = { text: from, caret: from.length };
    for (const k of keys) {
      box = k === '<' ? formatPesoTyping(box.text.slice(0, -1)) : formatPesoTyping(box.text + k);
      assert.equal(box.caret, box.text.length, `the caret leaves the end at "${box.text}"`);
      seen.push(box.text);
    }
    return { text: box.text, seen };
  };
  it('2.500 stands as typed, and its reader asks', () => {
    assert.deepEqual(type('2.500').seen, ['2', '2.', '2.5', '2.50', '2.500']);
    for (const keys of ['2.500', '12500.505', '1.2.3']) {
      const r = amountTyped(type(keys).text, '', true);
      assert.equal(r.kind === 'wrong' ? r.words : r.kind, PESOS_UNCLEAR, keys);
    }
  });
  it('the budget sheets ask in the same words, before their own', () => {
    const src = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/budget/_components/budget-sheets.tsx'), 'utf8');
    assert.equal([...src.matchAll(/unclearPesos\([^)]*\) \?\?/g)].length, 4);
    assert.doesNotMatch(src, /setRefused\('(?:Type|Paid)/);
  });
  it('a digit back, and it is an amount again', () => assert.equal(type('12500.505<').text, '12,500.50'));
  it('centavos are typed as before', () => assert.equal(type('2500.50').text, '2,500.50'));
  it('a letter still never stands in it', () => assert.equal(formatPesoTyping('2.50x0').text, '2.500'));
  it('a payment row asks too, and does not count it', () => {
    assert.ok(Number.isNaN(planPesosNumber('2.500')) && planPesosUnclear('2.500') && planPesosUnclear('2,50'));
    for (const t of ['2500', '2,500.', '2,500.50', '26,664.5', '₱295,000', '0', '', 'abc']) assert.equal(planPesosUnclear(t), false, t);
    assert.equal(planPreviewTotal([{ kind: 'fixed', value: '2.500' }, { kind: 'fixed', value: '1,000' }], 5000), 1000);
    // A percent is no amount: 33.333 % reads as it did.
    assert.equal(planPreviewTotal([{ kind: 'percent', value: '33.333' }], 100_000), 33_333);
    const row = { label: 'First', amount_kind: 'fixed' as const, value: '2.500', due_anchor: 'on_lock' as const, due_offset_days: '0' };
    const saved = (value: string) => buildCouplePaymentPlan({ rows: [{ ...row, value }], totalPhp: 2500, lockDateIso: '2027-01-02', eventDateIso: null });
    const refused = saved('2.500');
    assert.equal(refused.ok === false && refused.message, PESOS_UNCLEAR);
    assert.equal(saved('2,500').ok, true);
  });
});

describe('the caret stays where the digit went', () => {
  it('typing at the end stays at the end', () => {
    const r = formatPesoTyping('1000', 4);
    assert.deepEqual(r, { text: '1,000', caret: 5 });
  });
  it('typing in the middle stays in the middle', () => {
    // "1,000" with a 5 typed after the 1 → raw "15,000", caret 2 → "15,000", caret after the 5
    const r = formatPesoTyping('15,000', 2);
    assert.equal(r.text, '15,000');
    assert.equal(r.text.slice(0, r.caret).replace(/,/g, ''), '15');
  });
  it('deleting a comma-neighbour keeps the caret on its digit', () => {
    const r = formatPesoTyping('100,00', 3);
    assert.equal(r.text, '10,000');
    assert.equal(r.text.slice(0, r.caret).replace(/,/g, ''), '100');
  });
});

describe('what is saved is the plain number', () => {
  for (const shown of ['100,000', '1,000,000.5', '295,000']) {
    it(`"${shown}"`, () => {
      const n = pesoTypedNumber(shown);
      assert.equal(typeof n, 'number');
      assert.equal(n, Number(shown.replace(/,/g, '')));
      assert.equal(planAmountNumber(shown), n, 'the plan save reads it differently');
    });
  }
  it('the price row keeps the plain number', () => assert.deepEqual(amountTyped('100,000', '', false), { kind: 'amount', text: '100000' }));
});
