/** The hosts' pay card names the amount the shop asked for, when no quote names one. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { nextPaymentAsk } from './next-payment-ask';

const read = (p: string) => readFileSync(p, 'utf8');

test('the earliest due ask comes first, one without a day last; an amount that was not read is no ask', () => {
  assert.deepEqual(
    nextPaymentAsk([{ amount_php: '9000', due_date: null }, { amount_php: '14000.00', due_date: '2026-12-31' }, { amount_php: 500, due_date: '2027-02-01' }]),
    { amountCentavos: 1_400_000, dueDate: '2026-12-31' },
  );
  assert.deepEqual(nextPaymentAsk([{ amount_php: 9000, due_date: null }]), { amountCentavos: 900_000, dueDate: null });
  for (const amount_php of [null, 'x', 0]) assert.equal(nextPaymentAsk([{ amount_php, due_date: null }]), null);
  assert.equal(nextPaymentAsk([]), null);
});

test('it is on the card, in the code and first in the form, and never a minimum', () => {
  const card = read('app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/deposit-reservation.tsx');
  assert.match(card, /const askedNow = asked && owed && firstPaymentOffered && !later && !notDueYet && minimumPhp === null \? asked : null;/);
  assert.match(card, /requestedFirstPaymentCentavos : \(askedNow\?\.amountCentavos \?\? null\)\)/);
  assert.match(card, /amountPhp=\{minimumPhp \?\? \(askedNow \? askedNow\.amountCentavos \/ 100 : null\)\}/);
  assert.match(card, /min=\{minimumPhp \?\? 1\}/);
});

test('every place the hosts pay from hands it over', () => {
  const at = 'app/dashboard/[eventId]/';
  assert.match(read(`${at}vendors/[vendorId]/workspace/page.tsx`), /asked=\{bookedMoney\.asked\}/);
  assert.match(read(`${at}vendors/_actions/pay-sheet.ts`), /asked: money\.asked,/);
  assert.match(read(`${at}vendors/_components/pay-sheet.tsx`), /asked=\{state\.data\.asked\}/);
  assert.match(read(`${at}messages/[threadId]/page.tsx`), /asked: bookedMoney\.asked,/);
});
