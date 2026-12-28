/** A fee bill with a payment still being checked says so and asks for nothing; once a part was received it asks for the rest only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React, { createElement } from 'react';
import { canLogPaymentAgainstOrder } from '@/lib/order-promotion-rule';
import { paymentRowFor } from '@/lib/order-mint-identity';
import { isFeeOrderPayable } from '@/lib/vendor-booking-fees';
import { paymentSoFar, paymentSoFarWords, REST_WORDS } from '@/lib/payment-so-far';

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
  assert.doesNotMatch(html, /data-paid-so-far/);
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

test('less than what is due: it says how much is left, and nothing more', async () => {
  const html = await bill([pay(1000)]);
  assert.match(html, /₱1,000(?:\.00)? sent\. We check it within 24 hours\. ₱337\.50 is left\.</);
  assert.doesNotMatch(html, ASKS);
});

// SABOTAGE: copy `totals.headlineTotal` again → RED. A shop would pay the full bill twice.
test('a part was received: the bill asks for the rest only, and has no button to a page that cannot take it', async () => {
  for (const mayaOpen of [false, true]) {
    const html = await bill([pay(1000, 'matched')], { mayaOpen });
    assert.match(html, /₱1,000(?:\.00)? received\. ₱337\.50 is left\.</);
    assert.match(html, /₱337\.50<\/span>[\s\S]*Amount to send/);
    assert.equal((html.match(/₱1,337\.50/g) ?? []).length, 1, 'the full fee stands once, as the fee');
    assert.ok(html.includes(REST_WORDS));
    assert.match(html, /SN-LAB-1[\s\S]*Reference code/);
    assert.doesNotMatch(html, /href="\/pay\/|Send your payment|Pay on the payment page/);
  }
  const all = await bill([pay(1337.5, 'matched')]);
  assert.match(all, /₱1,337\.50 received\.</);
  assert.doesNotMatch(all, ASKS);
});

// SABOTAGE: count a matched row only with evidence → RED. The bill would ask for the full amount again.
test('a payment Admin recorded with no reference counts as received', async () => {
  // The row `recordPaymentReceived` writes, through the same helper, then matched by the approval.
  const row = paymentRowFor(
    { userId: 'u1', verifiedOrderId: 'o1' },
    { amount_php: 1000, channel: 'gcash', reference_number: null, paid_at: '2026-12-26', client_idempotency_key: null },
  );
  const recorded = { payment_id: 'p1', screenshot_url: null, reviewed_at: null, ...row, status: 'matched' as const };
  assert.deepEqual(paymentSoFar([recorded], 1337.5), { sentPhp: 0, receivedPhp: 1000, leftPhp: 337.5 });
  assert.deepEqual(paymentSoFar([{ amount_php: 1000, status: 'matched' }], 1337.5)?.receivedPhp, 1000);
  assert.match(await bill([recorded]), /₱337\.50 is left\.</);
});

test('a refund closes the order, so its matched payment is not said to be received', async () => {
  for (const status of ['refunded', 'cancelled', 'lapsed'] as const) {
    assert.equal(canLogPaymentAgainstOrder(status), false, status);
    assert.equal(isFeeOrderPayable(status), false, status);
  }
  assert.doesNotMatch(await bill([pay(1000, 'matched')], { payable: false }), /data-paid-so-far/);
});

test('a rejected payment does not count, nor one we asked to be sent again, nor the bill’s own empty row', async () => {
  for (const p of [pay(1337.5, 'rejected'), pay(1337.5, 'resubmit_requested'), pay(1337.5, 'pending', { reference_number: null })]) {
    const html = await bill([p]);
    assert.doesNotMatch(html, /data-paid-so-far/);
    assert.match(button(html), p.status === 'resubmit_requested' ? /Send the receipt/ : /Send your payment/);
  }
});

test('what is already matched is not due again', () => {
  assert.deepEqual(paymentSoFar([pay(1000, 'matched'), pay(337.5)], 1337.5), { sentPhp: 337.5, receivedPhp: 1000, leftPhp: 0 });
  assert.deepEqual(paymentSoFar([pay(0.1), pay(0.2)], 0.3), { sentPhp: 0.3, receivedPhp: 0, leftPhp: 0 }, 'centavos add up exactly');
  assert.equal(paymentSoFar([], 1337.5), null);
  const said = (...p: Array<ReturnType<typeof pay>>) => paymentSoFarWords(paymentSoFar(p, 1337.5)!);
  assert.match(said(pay(1000, 'matched')), /^₱1,000(\.00)? received\. ₱337\.50 is left\.$/);
  assert.match(said(pay(1000, 'matched'), pay(200)), /received\. ₱200(\.00)? sent\. We check it within 24 hours\. ₱137\.50 is left\.$/);
});

test('a bill that is settled says nothing about sending', async () => {
  assert.doesNotMatch(await bill([pay(1337.5)], { payable: false }), /data-paid-so-far|Send another payment/);
});

// SABOTAGE: drop `!sent` from the order page's pay section → RED.
test('the page of any other order does the same', () => {
  const src = readFileSync('app/dashboard/[eventId]/orders/[orderId]/page.tsx', 'utf8');
  assert.match(src, /const soFar = canLogPaymentAgainstOrder\(order\.status\) \? paymentSoFar\(payments, totals\.gross\) : null;\s*const covered = soFar !== null && soFar\.leftPhp === 0;/);
  assert.match(src, /totals\.remaining > 0 && !soFar && order\.status !== 'cancelled'/);
  assert.match(src, /label: 'Amount to send', shown: formatPhp\(soFar\.leftPhp\), value: soFar\.leftPhp\.toFixed\(2\)/);
  assert.match(src, /\{REST_WORDS\}/);
  assert.match(src, /soFar && !covered \? null : ' Nothing more is needed from you\.'/, 'a part payment is told nothing more is needed');
});
