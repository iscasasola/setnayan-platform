/**
 * What a teammate reads about money and his own role is true for him: the shop pays the booking fee, a payment reached the
 * shop and not "you", the person who confirmed it is named, and the quote is mentioned only when there was one.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { paymentHistory } from './payment-history';
import { BILLABLE_AT_THE_YES, feeForATeammate } from './booking-fee-disclosure';
import { supplierNextMove } from './supplier-next-move';
import { VENDOR_DUTIES, VENDOR_DUTY_FOR_YOU } from './vendor-duties';
import { didItReachTheShop } from './shop-money-people';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

const history = (viewer: 'vendor' | 'couple', shopPeople?: ReadonlyMap<string, string>) => {
  const h = paymentHistory({
    rowsOrNull: [
      { payment_id: 'a', amount_php: 15000, paid_at: '2026-12-20', method: 'GCash', vendor_confirmed_at: '2026-12-21', vendor_confirmed_by: 'u-lia' },
      { payment_id: 'b', amount_php: 500, paid_at: '2026-12-22', method: null, vendor_confirmed_at: null, payment_refused_at: '2026-12-22', payment_refused_by_user_id: 'u-admin' },
    ] as Parameters<typeof paymentHistory>[0]['rowsOrNull'],
    totalCentavos: null,
    viewer,
    otherName: 'Kislap',
    supplierConfirms: true,
    shopPeople,
  });
  assert.equal(h.state, 'rows');
  return h.state === 'rows' ? h.rows.map((r) => r.statusLine) : [];
};

test('the shop reads who confirmed a payment; somebody outside the shop is never named; the couple reads the shop', () => {
  assert.deepEqual(history('vendor', new Map([['u-lia', 'Lia Ferrer']])), ['Confirmed by Lia Ferrer', 'Marked as not received']);
  assert.deepEqual(history('vendor'), ['Confirmed', 'Marked as not received']);
  assert.deepEqual(history('couple', new Map([['u-lia', 'Lia Ferrer']])), ['Confirmed by Kislap', "Kislap says it hasn't reached them"]);
});

test('a teammate who may say yes but not pay never reads "You pay"', () => {
  const fee = { tone: 'info', headline: 'Booking fee ₱1,400', detail: BILLABLE_AT_THE_YES } as Parameters<typeof feeForATeammate>[0];
  assert.doesNotMatch(feeForATeammate(fee).detail, /\byou\b/i);
  assert.equal(feeForATeammate({ ...fee, detail: 'free' }).detail, 'free');
  assert.match(read('app/vendor-dashboard/clients/[eventId]/_components/agree-gift-picker.tsx'), /basis\.managerBuys \? 'The shop pays if you agree' : 'You pay if you agree'/);
});

test('an ask to book names a quote only when one was accepted', () => {
  const facts = { inquiryStatus: null, lockRequested: true, awaitingPaymentCount: 0, isDelivered: false, hasReview: false, isBooked: false, isQuoted: false } as const;
  const say = (isAccepted: boolean) => supplierNextMove({ ...facts, isAccepted } as Parameters<typeof supplierNextMove>[0], 'Lab Birthday').body;
  assert.match(say(false), /^Lab Birthday asked to book you\./);
  assert.match(say(true), /^Lab Birthday accepted your quote and asked to book you\./);
});

test('his own role is said to him, not about him', () => {
  for (const d of VENDOR_DUTIES) assert.doesNotMatch(`${VENDOR_DUTY_FOR_YOU[d].line} ${VENDOR_DUTY_FOR_YOU[d].detail}`, /their|they|you give/i, d);
});

test('before a yes to a payment he is told whom to ask, and he is not asked for the shop’s lowest price', () => {
  assert.equal(didItReachTheShop('₱15,000'), 'Did ₱15,000 reach the shop?');
  assert.equal(didItReachTheShop(null), 'Did it reach the shop?');
  for (const place of ['app/vendor-dashboard/_components/overview-sections.tsx', 'app/vendor-dashboard/clients/[eventId]/page.tsx', 'app/vendor-dashboard/messages/[threadId]/_components/vendor-payment-live.tsx', 'app/_components/chat-message-stream.tsx']) {
    assert.match(read(place), /<CheckFirst\b/, place);
  }
  assert.match(read('app/vendor-dashboard/layout.tsx'), /<MoneyCheck who=\{moneyCheckWith\}>/);
  assert.match(read('app/_components/chat/cards/lowest-price.tsx'), /if \(limited \|\|/);
});
