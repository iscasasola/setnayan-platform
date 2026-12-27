/**
 * The payment row above the supplier's chat, on a booking with no plan: "to confirm" adds up only what waits for the
 * shop's answer. A payment the shop said never arrived waits for nobody.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { paymentsFoldLine } from './chat-plan-fold';
import { readPaymentDispute } from './payment-refusal';

const refused = readPaymentDispute({ payment_refused_at: '2026-12-20T00:00:00Z' }, null);

test('a refused payment is not in the sum to confirm', () => {
  assert.equal(paymentsFoldLine([{ amountPhp: 5000, dispute: refused }, { amountPhp: 5000 }]), '₱5,000 to confirm');
  assert.equal(paymentsFoldLine([{ amountPhp: 5000, dispute: null }, { amountPhp: 3000 }]), '₱8,000 to confirm');
});

test('with nothing else, the row says it was not received', () => {
  assert.equal(paymentsFoldLine([{ amountPhp: 5000, dispute: refused }]), '₱5,000 not received');
});

test('the chat row reads this rule and adds nothing up itself', () => {
  const src = readFileSync(join(process.cwd(), 'app/vendor-dashboard/messages/[threadId]/_components/vendor-payment-live.tsx'), 'utf8');
  assert.match(src, /: paymentsFoldLine\(pending\);/);
  assert.doesNotMatch(src, /pending\.reduce\(/);
});
