/** F-A-02 (admin walk 13 Nov 2026): a booking fee paid through its order counts under Booking fees, once. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { keptOfOrder, revenueStatement, splitPaidRevenue } from './revenue-statement';

type Ctor = { _resolveFilename: (request: string, ...rest: unknown[]) => string; _cache: Record<string, unknown>; new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] } };
const Cjs = (createRequire(import.meta.url)('node:module') as { Module: Ctor }).Module;
/** The server's client of the page under test. */
const stub: { client: unknown } = { client: null };
{
  const at = join(process.cwd(), '__stub_revenue_admin__.js');
  const m = new Cjs(at);
  Object.assign(m, { filename: at, loaded: true, exports: { createAdminClient: () => stub.client }, paths: [] });
  Cjs._cache[at] = m;
  const resolve = Cjs._resolveFilename;
  Cjs._resolveFilename = function (request: string, ...rest: unknown[]) {
    return request === '@/lib/supabase/admin' ? at : resolve.call(this, request, ...rest);
  };
}
let isCut: typeof import('./app-performance-stats').isCut;
test.before(async () => {
  Object.assign(globalThis, { React: await import('react') });
  isCut = (await import('./app-performance-stats')).isCut;
});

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

test('a paid order counts what was really paid too, as its receipt does', () => {
  const paid = (o: object) => splitPaidRevenue([{ service_key: 'PAPIC', requested_total_php: 2500, ...o }], []).softwarePhp;
  assert.deepEqual([paid({}), paid({ voucher_discount_centavos: 50000 }), paid({ confirmed_total_php: '2000.00', voucher_discount_centavos: 50000 })], [2500, 2000, 2000]);
});

test('a fee counts once: beside its own charge, given back, and carried over to a later bill', () => {
  const order = { service_key: `vendor_booking_fee__${CHARGE}`, requested_total_php: 1500 };
  const charge = { charge_id: CHARGE, amount_charged_centavos: 150000 };
  assert.equal(splitPaidRevenue([order], [charge]).bookingFeePhp, 1500);
  assert.equal(net(splitPaidRevenue([], [charge], [order]), 1500).netPhp, 0, 'its charge still stands at paid');
  // Paid ₱1,500 once; the booking ended and it covered ₱1,500 of the next bill of ₱2,000, so ₱500 came in for that one.
  const later = { charge_id: '22222222-2222-2222-2222-222222222222', amount_charged_centavos: 50000 };
  assert.equal(splitPaidRevenue([order], [charge, later]).bookingFeePhp, 2000);
});

test('what was kept of an order: less what was given back, and nothing when Apple gave it back', () => {
  const o = { requested_total_php: 2500, voucher_discount_centavos: 50000 };
  assert.equal(keptOfOrder({ ...o, status: 'paid' }), 2000);
  assert.equal(keptOfOrder({ ...o, status: 'refunded', order_refunds: [{ refund_amount_centavos: 50000 }, { refund_amount_centavos: '25000' }] }), 1250);
  assert.equal(keptOfOrder({ ...o, status: 'refunded', order_refunds: [{ refund_amount_centavos: 200000 }] }), 0);
  assert.equal(keptOfOrder({ ...o, status: 'refunded', order_refunds: [] }), 0);
});

/** The page itself, over a server that gives at most 1,000 rows a request. */
async function drawn(given: { rows: Record<string, object[]>; stopsAt?: number; refuses?: string }): Promise<string> {
  const from = (table: string) => {
    let returned = false;
    let window: [number, number] = [0, Infinity];
    const q: Record<string, unknown> = {
      range: (a: number, b: number) => ((window = [a, b]), q),
      eq: (_c: string, v: string) => ((returned = v === 'refunded'), q),
      then: (ok: (v: unknown) => unknown) => {
        const what = returned ? 'returned' : table;
        if (given.refuses === what) return ok({ data: null, count: null, error: { message: 'refused' } });
        const all = given.rows[what] ?? [];
        const got = all.slice(window[0], Math.min(window[1] + 1, window[0] + 1000, given.stopsAt ?? Infinity));
        return ok({ data: got, count: all.length, error: null });
      },
    };
    for (const m of ['select', 'in', 'order']) q[m] = () => q;
    return q;
  };
  stub.client = { from };
  const { RevenueSummary } = await import('../../app/admin/money/_components/revenue-summary');
  const { renderToStaticMarkup } = await import('react-dom/server');
  return renderToStaticMarkup(await RevenueSummary()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}
const many = (n: number) => Array.from({ length: n }, () => ({ service_key: 'PAPIC', requested_total_php: 100 }));

test('the total reads every order, refund and receipt, past what one request may bring', async () => {
  const words = await drawn({ rows: { orders: many(2500), order_refunds: Array.from({ length: 1200 }, () => ({ refund_amount_centavos: 1000 })), receipts: Array.from({ length: 1500 }, () => ({ gross_total_php: 100 })) } });
  assert.match(words, /₱238,000/, '2,500 orders of ₱100 less 1,200 refunds of ₱10');
  assert.match(words, /2,500 paid orders/);
  assert.match(words, /₱150,000/, 'the receipts');
});

test('a list that stops short gives no sum, and a refused one says it failed', async () => {
  const short = await drawn({ rows: { orders: many(2500) }, stopsAt: 1000 });
  assert.match(short, /Couldn’t read every order to the end, so there is no total to show\./);
  assert.doesNotMatch(short, /₱100,000/);
  for (const what of ['orders', 'booking_fee_charges', 'order_refunds', 'receipts', 'returned']) assert.match(await drawn({ rows: { orders: many(1) }, refuses: what }), /this is not ₱0, it is a failed read/, what);
});

test('the chart says its count is a floor when the server gave fewer rows than there are', () => {
  assert.deepEqual([isCut(many(1000), 1001), isCut(many(1000), 1000), isCut([], null)], [true, false, true]);
});
