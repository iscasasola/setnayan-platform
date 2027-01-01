/** The hosts' pay card names the amount the shop asked for, when no quote names one. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { payCardAmount } from './pay-card-amount';
import { asksStillOpen, nextPaymentAsk } from './next-payment-ask';

const day = (n: number) => new Date(Date.UTC(2026, 11, 20) + n * 864e5).toISOString();
const ask = (ask_id: string, amount_php: number | string | null, due_date: string | null, asked = 0) => ({ ask_id, amount_php, due_date, created_at: day(asked) });
const paid = (php: number, d: number) => ({ amountCentavos: php * 100, loggedAt: day(d) });
const read = (p: string) => readFileSync(p, 'utf8');

test('the earliest due ask comes first, one without a day last; an amount that was not read is not named', () => {
  assert.deepEqual(nextPaymentAsk([ask('a', '9000', null), ask('b', '14000.00', '2026-12-31'), ask('c', 500, '2027-02-01')], []), { amountCentavos: 1_400_000, dueDate: '2026-12-31' });
  assert.deepEqual(nextPaymentAsk([ask('a', 9000, null)], []), { amountCentavos: 900_000, dueDate: null });
  for (const amount of [null, 'x', 0]) assert.equal(nextPaymentAsk([ask('a', amount, null)], []), null);
  assert.equal(nextPaymentAsk([], []), null);
});

test('only what is still to pay of it: a payment after the ask counts, one from before does not', () => {
  const rows = [ask('b', 5000, '2027-02-01', 0.5), ask('a', 14000, '2026-12-31')];
  assert.deepEqual(nextPaymentAsk(rows, [paid(4000, 1)]), { amountCentavos: 1_000_000, dueDate: '2026-12-31' });
  assert.deepEqual(nextPaymentAsk(rows, [paid(4000, -1)]), { amountCentavos: 1_400_000, dueDate: '2026-12-31' });
  assert.deepEqual(nextPaymentAsk(rows, [paid(10000, 1), paid(5000, 2)]), { amountCentavos: 400_000, dueDate: '2027-02-01' }, 'what is over goes to the next one');
  assert.equal(nextPaymentAsk(rows, [paid(19000, 1)]), null);
  assert.deepEqual(asksStillOpen([ask('x', null, null)], [paid(100, 1)]).map((a) => a.left), [null], 'an amount that was not read stays on the list');
});

test('it is on the card, in the code and first in the form, and never a minimum', () => {
  const card = read('app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/deposit-reservation.tsx');
  assert.match(card, /const askedNow = asked && \(later \? later\.amountCentavos === null : owed && firstPaymentOffered && minimumPhp === null\) \? asked : null;/);
  assert.match(card, /payCardAmount\(\{[^}]*askedCentavos: askedNow\?\.amountCentavos \}\)/);
  assert.match(card, /min=\{minimumPhp \?\? 1\}/);
});

test('the ask’s amount stands only where the quote names none', () => {
  const due = (amountCentavos: number | null) => ({ kind: 'installment_due', amountCentavos }) as never;
  assert.equal(payCardAmount({ step: due(500_000), firstDue: false, firstCentavos: 335_000, askedCentavos: 100 }), 500_000);
  assert.equal(payCardAmount({ step: due(null), firstDue: false, firstCentavos: null, askedCentavos: 1_000_000 }), 1_000_000);
  assert.equal(payCardAmount({ step: null, firstDue: true, firstCentavos: null, askedCentavos: 1_400_000 }), 1_400_000);
  assert.equal(payCardAmount({ step: null, firstDue: false, firstCentavos: null, askedCentavos: 1_400_000 }), null);
});

test('every place the hosts pay from hands it over', () => {
  const at = 'app/dashboard/[eventId]/';
  assert.match(read(`${at}vendors/[vendorId]/workspace/page.tsx`), /asked=\{bookedMoney\.asked\}/);
  assert.match(read(`${at}vendors/_actions/pay-sheet.ts`), /asked: money\.asked,/);
  assert.match(read(`${at}vendors/_components/pay-sheet.tsx`), /asked=\{state\.data\.asked\}/);
  assert.match(read(`${at}messages/[threadId]/page.tsx`), /asked: bookedMoney\.asked,/);
});
