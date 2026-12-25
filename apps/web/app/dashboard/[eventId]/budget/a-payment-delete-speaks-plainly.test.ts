/**
 * 🗣 A PAYMENT THAT COULD NOT BE DELETED SAYS SO IN PLAIN WORDS (walk, 24 Dec 2026): `deletePayment` answered with the
 * database's own sentence, and a payment the supplier refused was offered a delete the database refuses.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync('app/dashboard/[eventId]/budget/actions.ts', 'utf8');
const body = src.slice(src.indexOf('export async function deletePayment'));

test('the raw error goes to the log, never to the couple', () => {
  assert.doesNotMatch(body, /error: error\.message/);
  assert.match(body, /logQueryError\('deletePayment', error, \{ eventId, paymentId \}\)/);
  assert.match(body, /We couldn’t remove that payment\. Nothing changed\. Try again\./);
});

test('a payment the supplier refused is answered before the database has to', () => {
  const asked = body.indexOf('answer.payment_refused_at || answer.payment_dispute_settled_at');
  assert.ok(asked > 0 && asked < body.indexOf('.delete()'));
});
