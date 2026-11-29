/**
 * 🧾 C4 (walk 27 Nov 2026): a PAID order's slip never says the payment is unconfirmed.
 *
 * `/receipts/order/[orderId]` printed "Becomes your transaction receipt once the payment is confirmed." on a paid or
 * fulfilled order. The line now comes from `orderSlipLegal(order.status)` — the order's real state — and the page
 * reads it from there, never a second copy of the rule.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { orderSlipLegal, type OrderStatus } from './orders';

const UNCONFIRMED = 'Becomes your transaction receipt once the payment is confirmed.';

test('an unpaid order (awaiting payment / submitted) says it becomes the receipt once confirmed', () => {
  for (const s of ['awaiting_payment', 'submitted'] as const) assert.equal(orderSlipLegal(s), UNCONFIRMED, s);
});

test('a paid or fulfilled order says "Paid. This is your receipt." (owner, 29 Nov) — never that the payment is unconfirmed', () => {
  for (const s of ['paid', 'fulfilled'] as const) assert.equal(orderSlipLegal(s), 'Paid. This is your receipt.', s);
});

test('every other state keeps the line it had (no receipt, no payment confirmed)', () => {
  for (const s of ['draft', 'lapsed', 'cancelled', 'refunded'] as OrderStatus[]) {
    assert.equal(orderSlipLegal(s), 'No transaction receipt — no payment was confirmed for this order.', s);
  }
});

test('the order slip reads its line from orderSlipLegal — no copy of the sentence on the page', () => {
  const page = readFileSync(path.join(__dirname, '..', 'app', 'receipts', 'order', '[orderId]', 'page.tsx'), 'utf8');
  assert.match(page, /legal=\{orderSlipLegal\(order\.status\)\}/);
  assert.equal(page.includes(UNCONFIRMED), false, 'the page carries its own copy of the unconfirmed line');
});

test('the slip draws no empty legal paragraph when the line is null', () => {
  const slip = readFileSync(path.join(__dirname, '..', 'app', 'receipts', '_components', 'receipt-slip.tsx'), 'utf8');
  assert.match(slip, /\{legal \? <p [^>]*>\{legal\}<\/p> : null\}/);
});
