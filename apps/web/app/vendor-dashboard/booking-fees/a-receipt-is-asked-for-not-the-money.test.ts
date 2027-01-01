/** What was already sent for a booking fee is said wherever the bill stands, and a clearer receipt is never asked for as money. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React, { createElement } from 'react';
import { BILL_SENT_WORDS, billSent, DO_NOT_SEND_AGAIN, paymentRefusedWords, RECEIPT_AGAIN, receiptAskedAgain } from '@/lib/payment-so-far';
import { feeDueCopy, type DueFeeBill } from '@/lib/booking-fee-disclosure';
import { eventAccessUnlocked, feeLockCopy } from '@/lib/event-access-stage';
import { feeRowCopy } from '@/lib/supplier-today';
import { feeRowLine } from '@/lib/supplier-today-v2';
import { feePayHref, NOT_A_BOOKING_FEE_BILL } from '@/lib/vendor-booking-fees';

(globalThis as unknown as { React: unknown }).React = React;
{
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

const pay = (status: string, at = '2026-12-28T01:00:00Z', over: Record<string, unknown> = {}) => ({
  payment_id: `p-${status}-${at}`, order_id: 'o1', amount_php: 1845, status, channel: 'bdo', reference_number: 'R1', screenshot_url: null,
  paid_at: '2026-12-28', reviewed_at: null, created_at: at, admin_notes: status === 'rejected' ? 'It did not reach our account' : null, admin_resubmit_notice: status === 'resubmit_requested' ? 'The picture is cut off.' : null, ...over,
});

test('where a payment stands: being checked, a receipt asked for, or nothing sent', () => {
  assert.equal(billSent([], 1845), null);
  assert.equal(billSent([pay('pending', undefined, { reference_number: null })], 1845), null, 'the bill’s own empty row is no payment');
  assert.equal(billSent([pay('pending')], 1845), 'checking');
  assert.equal(billSent([pay('resubmit_requested')], 1845), 'receipt');
  assert.equal(billSent([pay('resubmit_requested'), pay('pending', '2026-12-28T02:00:00Z')], 1845), 'checking', 'the new receipt is being checked');
  assert.equal(billSent([pay('rejected')], 1845), null);
  assert.deepEqual(receiptAskedAgain([pay('pending', '2026-12-27T00:00:00Z'), pay('resubmit_requested')]), { notice: 'The picture is cut off.' });
  assert.equal(receiptAskedAgain([pay('resubmit_requested'), pay('rejected', '2026-12-29T00:00:00Z')]), null);
});

const row = (over: Partial<DueFeeBill> = {}): DueFeeBill => ({ orderId: 'o1', amountPhp: 1845, eventId: 'e1', coupleName: 'Lab', dueOn: '2027-01-04', referenceCode: 'SN-LAB-1', ...over });

test('no list asks to pay a bill something was sent for', () => {
  assert.match(feeRowCopy(row(), '2026-12-28').detail, /due/);
  assert.equal(feePayHref(row()), '/pay/SN-LAB-1');
  for (const sent of ['checking', 'receipt', 'unread'] as const) {
    for (const copy of [feeRowCopy(row({ sent }), '2026-12-28'), feeDueCopy(row({ sent }), '2027-02-01', true), feeDueCopy(row({ sent, topUp: true }), '2027-02-01', true)]) {
      assert.ok(copy.detail.includes(BILL_SENT_WORDS[sent].line));
      assert.equal(copy.payLabel, BILL_SENT_WORDS[sent].button);
      assert.doesNotMatch(`${copy.payLabel} ${copy.headline}`, /\bpay\b|settle/i);
    }
    assert.equal(feeRowLine(row({ sent }), '2026-12-28', 'x'), BILL_SENT_WORDS[sent].pill.toLowerCase());
    assert.equal(feePayHref(row({ sent })), sent === 'receipt' ? '/pay/SN-LAB-1' : '/vendor-dashboard/booking-fees/o1');
  }
});

test('Today lists no bill that waits for us, and a failed read marks every bill, never none', () => {
  const today = readFileSync('lib/supplier-today-view.ts', 'utf8');
  assert.match(today, /const toPay = input\.feeBills\.filter\(\(b\) => asksToBePaid\(b\.sent\)\);/);
  assert.match(today, /const allBills = \[\.\.\.toPay\];/);
  const read = readFileSync('lib/payment-so-far.server.ts', 'utf8');
  assert.match(read, /const sent = error \? 'unread' : \(billSent\(own, [^\n]*\) \?\? onHold\)/);
  assert.match(readFileSync('lib/chat-pin-facts.server.ts', 'utf8'), /b\.eventId === args\.eventId && asksToBePaid\(b\.sent\)/);
});

test('the locked screen says what was sent, and stays locked', () => {
  for (const sent of ['checking', 'receipt', 'unread'] as const) {
    for (const chargeKind of [null, 'amendment_delta']) {
      const gate = eventAccessUnlocked({
        charge: { kind: 'charge', status: 'pending', amountPhp: 1845, dueAt: '2026-01-04', orderId: 'o1', referenceCode: 'SN-LAB-1', chargeKind, sent },
        enforced: true, todayPh: '2026-12-28',
      });
      assert.equal(gate.unlocked, false);
      const copy = feeLockCopy({ stage: 'booked_fee_due', owed: gate.owed, withheld: ['venue'] });
      assert.equal(copy.cta, BILL_SENT_WORDS[sent].button);
      assert.equal(copy.lead, BILL_SENT_WORDS[sent].line);
      assert.equal(feePayHref(gate.owed!), sent === 'receipt' ? '/pay/SN-LAB-1' : '/vendor-dashboard/booking-fees/o1');
    }
  }
});

test('the bill asks for the receipt alone, with the reason, and not for the money', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { BookingFeeBody } = await import('./[orderId]/fee-body');
  for (const mayaOpen of [false, true]) {
    const html = renderToStaticMarkup(
      createElement(BookingFeeBody as never, {
        orderId: 'o1',
        order: { order_id: 'o1', public_id: 'S89O-LAB', reference_code: 'SN-LAB-1', status: 'submitted', description: 'Booking fee', admin_notes: null },
        headlineTotal: 1845, payable: true, foundLine: null, topUp: null, pointer: 'Pay on the payment page.', settings: {},
        disputeStatus: null, disputeViewCount: null, decisionNote: null, canDispute: false, loggedPayments: [pay('resubmit_requested')], screenshots: {}, search: {}, mayaOpen,
      } as never),
    );
    for (const words of [RECEIPT_AGAIN, 'The picture is cut off.', DO_NOT_SEND_AGAIN, 'Send the receipt']) assert.ok(html.includes(words), words);
    assert.doesNotMatch(html, /Amount to send|Send your payment|Copy|Pay ₱|Pay it on/);
  }
});

test('the list counts and adds up only what is still to pay', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { BookingFeesBody } = await import('./booking-fees-body');
  const order = (id: string) => ({ order_id: id, reference_code: `SN-${id}`, status: 'submitted', description: 'Booking fee', requested_total_php: 1845, confirmed_total_php: null, created_at: '2026-12-28T00:00:00Z', service_key: 'vendor_booking_fee__x' });
  const orders = [order('a'), order('b')];
  const draw = (sent: Map<string, string>, totalDue: number) =>
    renderToStaticMarkup(createElement(BookingFeesBody as never, { orders, due: orders, settled: [], closed: [], totalDue, waived: [], schedule: null, launchLine: null, sent } as never));
  const one = draw(new Map([['a', 'checking']]), 1845);
  assert.match(one, /1 unpaid fee</);
  assert.match(one, /Being checked/);
  const none = draw(new Map([['a', 'checking'], ['b', 'checking']]), 0);
  assert.doesNotMatch(none, /unpaid/);
  assert.match(draw(new Map([['a', 'unread'], ['b', 'unread']]), 3690), /couldn’t check whether you already sent this/);
  assert.match(readFileSync('app/vendor-dashboard/booking-fees/page.tsx', 'utf8'), /sumFeeOrderTotalsPhp\(due\.filter\(\(o\) => asksToBePaid\(sent\.get\(o\.order_id\)\)\)\)/);
});

test('a fee to pay in another shop is said over an empty list, with the way there', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { BookingFeesBody } = await import('./booking-fees-body');
  const html = renderToStaticMarkup(
    createElement(BookingFeesBody as never, { orders: [], due: [], settled: [], closed: [], totalDue: 0, waived: [], schedule: null, launchLine: null, elsewhere: [{ id: 'there', name: 'Rosal Catering' }] } as never),
  );
  assert.ok(html.indexOf('Your other shop <strong>Rosal Catering</strong> has a fee to pay.') < html.indexOf('Nothing to pay yet.'));
  assert.match(html, /action="\/vendor-dashboard\/switch-shop" method="post"/);
  assert.match(html, /name="shop" value="there"/);
  assert.match(html, /name="to" value="booking-fees"/);
});

test('the payment page opens on the receipt when only that is missing, whatever route is on', () => {
  const page = readFileSync('app/pay/[reference]/page.tsx', 'utf8');
  assert.match(page, /const receiptOnly = pastMaya \|\| heldReceipt \|\| latestStatus === 'resubmit_requested';/);
  assert.match(page, /const mayaOpen = !waiting && !overCeiling && !receiptOnly &&/);
  assert.match(readFileSync('app/pay/[reference]/_components/pay-panel.tsx', 'utf8'), /proofSent \? 'Checking' : last \? 'Amount' : 'To pay'/);
  assert.match(page, /initialStage=\{parseStage\(search\.step \?\? \(receiptOnly \|\| search\.recheck \|\| search\.error \? String\(PROOF_STAGE\) : undefined\)\)\}/);
});

test('a payment that was not confirmed: the reason is said, and the whole bill is to pay again', async () => {
  const words = 'Your last payment was not confirmed: It did not reach our account.';
  assert.equal(paymentRefusedWords([pay('rejected')]), words);
  assert.equal(paymentRefusedWords([pay('rejected', undefined, { admin_notes: null })]), 'Your last payment was not confirmed.');
  assert.equal(paymentRefusedWords([pay('rejected'), pay('pending', '2026-12-29T00:00:00Z')]), null, 'the new payment is being checked');
  const bill = row({ refused: words });
  assert.ok(feeRowCopy(bill, '2026-12-28').detail.endsWith(words));
  assert.match(feeRowCopy(bill, '2026-12-28').detail, /due/);
  assert.ok(feeDueCopy(bill, '2026-12-28', true).detail.startsWith(words));
  assert.equal(feePayHref(bill), '/pay/SN-LAB-1');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { BookingFeeBody } = await import('./[orderId]/fee-body');
  const html = renderToStaticMarkup(
    createElement(BookingFeeBody as never, {
      orderId: 'o1',
      order: { order_id: 'o1', public_id: 'S89O-LAB', reference_code: 'SN-LAB-1', status: 'submitted', description: 'Booking fee', admin_notes: null },
      headlineTotal: 1845, payable: true, foundLine: null, topUp: null, pointer: 'Pay on the payment page.', settings: {},
      disputeStatus: null, disputeViewCount: null, decisionNote: null, canDispute: false, loggedPayments: [pay('rejected')], screenshots: {}, search: { logged: '1' }, mayaOpen: false,
    } as never),
  );
  for (const said of [words, 'Amount to send', 'Send your payment']) assert.ok(html.includes(said), said);
  assert.doesNotMatch(html, /Payment logged/);
  const page = readFileSync('app/pay/[reference]/page.tsx', 'utf8');
  assert.match(page, /\{refused && !waiting \? \(/);
});

test('rejecting a payment closes a customer’s order as before, and never a booking fee bill', () => {
  assert.equal(NOT_A_BOOKING_FEE_BILL, 'service_key.is.null,service_key.not.like.vendor_booking_fee__%');
  const src = readFileSync('app/admin/payments/actions.ts', 'utf8');
  const reject = src.slice(src.indexOf('export async function rejectPayment'), src.indexOf('export async function requestPaymentResubmit'));
  // A second press, or a press after an approval, finds no pending payment and stops before anything else is written.
  assert.match(reject, /\.eq\('payment_id', paymentId\)\s*\.eq\('status', 'pending'\)[\s\S]*?if \(!payment\) \{[\s\S]*?throw new Error\([\s\S]*?\.update\(\{ status: 'cancelled'/);
  assert.match(reject, /\.update\(\{ status: 'cancelled'[^;]*\.in\('status', \['draft', 'submitted', 'awaiting_payment'\]\)\s*\.or\(NOT_A_BOOKING_FEE_BILL\)/);
  assert.equal(reject.match(/notifyBuyerIfAny\(/g)?.length, 1, 'told once');
});

test('a paid or closed bill names its fee, not an amount to send', () => {
  const bill = readFileSync('app/vendor-dashboard/booking-fees/[orderId]/fee-body.tsx', 'utf8');
  assert.match(bill, /\{payable && !soFar && !again \? 'Amount to send' : 'Booking fee'\}/);
});

test('the pill of a bill says what is true now: "To pay" only where nobody has paid it', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { BookingFeeBody } = await import('./[orderId]/fee-body');
  const { feeStatusWord } = await import('./booking-fees-body');
  assert.deepEqual(['submitted', 'awaiting_payment', 'paid', 'cancelled'].map((s) => feeStatusWord(s as never)), ['To pay', 'To pay', 'Paid', 'Cancelled']);
  const pill = (status: string, over: Record<string, unknown>) =>
    renderToStaticMarkup(
      createElement(BookingFeeBody as never, {
        orderId: 'o1',
        order: { order_id: 'o1', public_id: 'S89O-LAB', reference_code: 'SN-LAB-1', status, description: 'Booking fee', admin_notes: null },
        headlineTotal: 1845, payable: true, foundLine: null, topUp: null, pointer: 'x', settings: {},
        disputeStatus: null, disputeViewCount: null, decisionNote: null, canDispute: false, loggedPayments: [], screenshots: {}, search: {}, ...over,
      } as never),
    ).replace(/<[^>]+>/g, '\n').split('\n').map((t) => t.trim()).find((t) => ['To pay', 'Submitted', 'Paid', 'Being checked', 'Receipt needed', 'On hold', 'Not checked'].includes(t));
  assert.equal(pill('submitted', {}), 'To pay');
  assert.equal(pill('submitted', { loggedPayments: [pay('rejected')] }), 'To pay');
  assert.equal(pill('submitted', { loggedPayments: [pay('pending')] }), 'Being checked');
  assert.equal(pill('submitted', { loggedPayments: [pay('resubmit_requested')] }), 'Receipt needed');
  assert.equal(pill('submitted', { payable: false, onHold: true }), 'On hold');
  assert.equal(pill('submitted', { payable: false, holdUnread: true }), 'Not checked');
  assert.equal(pill('paid', { payable: false }), 'Paid');
});
