/** A fee bill with a payment still being checked says so and asks for nothing: no pay button, no amount to copy. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React, { createElement } from 'react';
import { feePaymentSent } from '@/lib/fee-payment-sent';

(globalThis as unknown as { React: unknown }).React = React;
{
  // Drawn here without the server's modules or stylesheets, and with the pinned bottom row in place (it moves its
  // button to the frame's foot, which only a browser has).
  const Mod = createRequire(import.meta.url)('node:module');
  Mod._extensions['.css'] = (m: { exports: unknown }) => {
    m.exports = {};
  };
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request.endsWith('supplier-thumb-row')) return { SupplierThumbRow: (p: { children: unknown }) => p.children };
    return request === 'server-only' ? {} : load.call(this, request, ...rest);
  };
}

const pay = (amount_php: number, status = 'pending', over: Record<string, unknown> = {}) => ({
  payment_id: `p-${amount_php}-${status}`, order_id: 'o1', amount_php, status, channel: 'gcash', reference_number: '123456', screenshot_url: null,
  paid_at: '2026-12-26', reviewed_at: null, ...over,
});

async function bill(payments: unknown[], over: Record<string, unknown> = {}): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { BookingFeeBody } = await import('./[orderId]/fee-body');
  return renderToStaticMarkup(
    createElement(BookingFeeBody as never, {
      orderId: 'o1',
      order: { order_id: 'o1', public_id: 'S89O-LAB', reference_code: 'SN-LAB-1', status: 'awaiting_payment', description: 'Booking fee', admin_notes: null },
      headlineTotal: 1337.5, payable: true, foundLine: null, topUp: null, pointer: 'Pay on the payment page.', settings: {},
      disputeStatus: null, disputeViewCount: null, decisionNote: null, canDispute: false, loggedPayments: payments, screenshots: {}, search: {},
      ...over,
    } as never),
  );
}
const button = (html: string) => /<a[^>]*href="\/pay\/[^"]*"[^>]*>[\s\S]*?<\/a>/.exec(html)![0];
const SENT = 'Payment sent. We check it within 24 hours.';

test('nothing sent: the button stays as it is', async () => {
  const html = await bill([]);
  assert.match(button(html), /Send your payment/);
  assert.doesNotMatch(html, /data-fee-sent/);
});

const ASKS = /href="\/pay\/|Send your payment|Send another payment|Amount to send|Copy/;

// SABOTAGE: drop `!sent` from the bill's pay section or its payment instructions → RED.
test('a payment being checked covers the fee: it says so, and nothing asks for money', async () => {
  const html = await bill([pay(1337.5)], { search: { logged: '1' } });
  assert.ok(html.includes(SENT));
  assert.ok(html.indexOf(SENT) < html.indexOf('Booking fee<'), 'said first');
  assert.match(html, /₱1,337\.50/, 'the fee stays on the bill');
  assert.doesNotMatch(html, ASKS);
  assert.doesNotMatch(html, /Payment logged\./);
});

test('less than what is due: it says how much is left and when it can be sent', async () => {
  const html = await bill([pay(1000)]);
  assert.match(html, /₱1,000(?:\.00)? sent\. We check it within 24 hours\. ₱337\.50 is left\. You can send the rest after we check this one\./);
  assert.doesNotMatch(html, ASKS);
});

test('a rejected payment does not count, nor one we asked to be sent again, nor the bill’s own empty row', async () => {
  for (const p of [pay(1337.5, 'rejected'), pay(1337.5, 'resubmit_requested'), pay(1337.5, 'pending', { reference_number: null })]) {
    const html = await bill([p]);
    assert.doesNotMatch(html, /data-fee-sent/);
    assert.match(button(html), /Send your payment/);
  }
});

test('what is already matched is not due again', () => {
  assert.deepEqual(feePaymentSent([pay(1000, 'matched'), pay(337.5)], 1337.5), { sentPhp: 337.5, leftPhp: 0 });
  assert.deepEqual(feePaymentSent([pay(0.1), pay(0.2)], 0.3), { sentPhp: 0.3, leftPhp: 0 }, 'centavos add up exactly');
  assert.equal(feePaymentSent([pay(1000, 'matched')], 1337.5), null);
});

test('a bill that is settled says nothing about sending', async () => {
  assert.doesNotMatch(await bill([pay(1337.5)], { payable: false }), /data-fee-sent|Send another payment/);
});

// SABOTAGE: drop `!sent` from the order page's pay section → RED.
test('the page of any other order does the same', () => {
  const src = readFileSync('app/dashboard/[eventId]/orders/[orderId]/page.tsx', 'utf8');
  assert.match(src, /const sent = feePaymentSent\(payments, totals\.gross\);\s*const covered = sent !== null && sent\.leftPhp === 0;/);
  assert.match(src, /totals\.remaining > 0 && !sent && order\.status !== 'cancelled'/);
  assert.match(src, /is left\. You can send the rest after we check this one\./);
  assert.match(src, /sent && !covered \? null : ' Nothing more is needed from you\.'/, 'a part payment is told nothing more is needed');
});
