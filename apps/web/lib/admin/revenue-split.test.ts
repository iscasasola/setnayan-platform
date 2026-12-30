/** F-A-02 (admin walk 13 Nov 2026): a booking fee paid through its order counts under Booking fees, once. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { revenueStatement, splitPaidRevenue } from './revenue-statement';

test('a paid booking-fee ORDER is a booking fee, not a software sale — and a paid charge is not counted twice', () => {
  const split = splitPaidRevenue(
    [
      { service_key: 'SETNAYAN_AI', requested_total_php: '2499.00' },
      { service_key: 'vendor_booking_fee__6a8e0ec9-b829-43ab-a2e2-bcba7062b59c', requested_total_php: '837.50' },
    ],
    [
      { charge_id: '6a8e0ec9-b829-43ab-a2e2-bcba7062b59c', amount_charged_centavos: 83750 },
      { charge_id: '11111111-1111-1111-1111-111111111111', amount_charged_centavos: 5000 },
    ],
  );
  assert.deepEqual(split, { softwarePhp: 2499, paidOrderCount: 1, bookingFeePhp: 887.5, paidFeeCount: 2, paidFeeOrderCount: 1, returnedOrderCount: 0, returnedFeeCount: 0 });
  const s = revenueStatement({ ...split, refundedPhp: 0, receiptCount: 1, receiptPhp: 2499 });
  assert.equal(s.netPhp, 3386.5);
  assert.equal(s.unreceiptedOrderCount, 1, 'the fee order is still an order a receipt can be owed for');
});

const CHARGE = '6a8e0ec9-b829-43ab-a2e2-bcba7062b59c';
const net = (split: ReturnType<typeof splitPaidRevenue>, refundedPhp: number) => revenueStatement({ ...split, refundedPhp, receiptCount: 0, receiptPhp: 0 });

test('a sale that was given back in full comes to zero, in part to what was kept', () => {
  const kept = [{ service_key: 'SETNAYAN_AI', requested_total_php: 5000 }];
  const back = [{ service_key: 'PAPIC', requested_total_php: '2500.00', confirmed_total_php: null }];
  assert.equal(net(splitPaidRevenue(kept, [], back), 2500).netPhp, 5000, 'the refund takes back its own sale, not another one');
  assert.equal(net(splitPaidRevenue([], [], back), 2500).netPhp, 0);
  assert.equal(net(splitPaidRevenue([], [], back), 1000).netPhp, 1500);
  const s = splitPaidRevenue(kept, [], back);
  assert.deepEqual([s.paidOrderCount, s.returnedOrderCount], [1, 1], 'counted apart');
  assert.equal(net(s, 2500).unreceiptedOrderCount, 1, 'no receipt is owed for the order that was given back');
});

test('what was really paid is counted: an admin’s price, or the price less a discount code', () => {
  const back = (o: object) => splitPaidRevenue([], [], [{ service_key: 'PAPIC', requested_total_php: 2500, confirmed_total_php: null, ...o }]).softwarePhp;
  assert.equal(back({ confirmed_total_php: '2000.00' }), 2000);
  assert.equal(back({ voucher_discount_centavos: 50000 }), 2000);
});

test('a booking fee given back and paid again is one fee, under Booking fees', () => {
  const again = splitPaidRevenue(
    [{ service_key: `vendor_booking_fee__${CHARGE}`, requested_total_php: 1500 }],
    [{ charge_id: CHARGE, amount_charged_centavos: 150000 }],
    [{ service_key: `vendor_booking_fee_returned__${CHARGE}`, requested_total_php: 1500, confirmed_total_php: null }],
  );
  assert.equal(again.softwarePhp, 0);
  assert.equal(net(again, 1500).netPhp, 1500);
  const gone = splitPaidRevenue([], [], [{ service_key: `vendor_booking_fee__${CHARGE}`, requested_total_php: 1500, confirmed_total_php: null }]);
  assert.equal(net(gone, 1500).netPhp, 0);
});

test('the page reads the given-back orders that have a refund on record, and says when it could not', () => {
  const page = readFileSync(join(process.cwd(), 'app/admin/money/_components/revenue-summary.tsx'), 'utf8');
  assert.match(page, /order_refunds!inner\(refund_id\)'\)\.eq\('status', 'refunded'\)/);
  assert.match(page, /receiptsRes\.error \|\| returnedRes\.error/);
});
