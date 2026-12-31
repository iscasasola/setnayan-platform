/**
 * 📦 Money logged on a line of a booked package counts on the package's main line, once, and every screen says the same.
 *
 * The readers run for real over one set of rows: the Budget ledger (Budget and Home), the event snapshot, the supplier's
 * own page, its payment step and history, the plans, and the shop's page.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import type { PaydayInstallmentRow } from './vendor-cashflow';
import { countedOnMainLine, mainLinesOf } from './package-money';
import { buildBudgetList } from './budget-page-view';
import { bookingMoney } from './vendor-cashflow';

type Row = Record<string, unknown>;
let db: ReturnType<typeof client>;
{
  const Mod = createRequire(import.meta.url)('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (/supabase\/admin$/.test(request)) return { createAdminClient: () => db ?? client({}) };
    return load.call(this, request, ...rest);
  };
}
// Loaded after the stub above: these read what a shop gave back with the service client.
const later = createRequire(import.meta.url);
const { fetchBudgetSnapshot, fetchVendorBudgetSummary, describeSupplierBalance } = later('./budget') as typeof import('./budget');
const { checkMoneyInvariant, resolveEventMoney } = later('./budget-truth') as typeof import('./budget-truth');
const { paydayRowsSettled } = later('./vendor-payday-read') as typeof import('./vendor-payday-read');

const MAIN = 'main', LINE = 'line', OTHER = 'line2';
const supplier = (vendor_id: string, over: Row = {}): Row => ({
  vendor_id, event_id: 'e1', category: 'catering', vendor_name: 'Lantern Table', status: 'contracted', marketplace_vendor_id: 'shop1', manual_vendor_id: null,
  event_vendor_package_id: 'b1', package_role: 'covered', archived_at: null, voided_by_fraud: false, work_credit_id: null, created_at: '2026-12-01',
  deposit_recorded_at: null, deposit_acknowledged_at: null, deposit_declined_at: null, deposit_decline_reason: null, deposit_proof_url: null, ...over,
});
const pay = (payment_id: string, vendor_id: string, amount_php: number, answer: 'yes' | 'no' | 'waits' = 'yes', over: Row = {}): Row => ({
  payment_id, event_id: 'e1', vendor_id, line_item_id: null, amount_php, paid_at: '2026-12-05', method: 'Cash', reference: null, notes: null, created_at: '2026-12-05',
  is_deposit_record: false, schedule_instance_seq: null, vendor_confirmed_at: answer === 'yes' ? '2026-12-06' : null, payment_refused_at: answer === 'no' ? '2026-12-06' : null, ...over,
});
const three = (over: { main?: Row; line?: Row } = {}) => [
  supplier(MAIN, { package_role: 'anchor', ...over.main }),
  supplier(LINE, { category: 'dessert', ...over.line }),
  supplier(OTHER, { category: 'photographer', ...over.line }),
];

function client(tables: Record<string, Row[]>, o: { deposit?: number | null; refuse?: (table: string, filters: string[]) => boolean } = {}) {
  const answer = (table: string, rows: Row[]) => {
    const filters: string[] = [];
    let data = rows;
    const q: Record<string, unknown> = {};
    const result = () => (o.refuse?.(table, filters) ? { data: null, error: { message: 'refused', code: 'X' } } : { data, error: null });
    const keep = (name: string, f: (r: Row) => boolean) => ((data = data.filter(f)), filters.push(name), q);
    for (const m of ['select', 'order', 'limit', 'range']) q[m] = () => q;
    q.eq = (c: string, v: unknown) => keep(`${c}=${v}`, (r) => !(c in r) || r[c] === v);
    q.is = q.eq;
    q.in = (c: string, v: unknown[]) => keep(`${c} in`, (r) => v.includes(r[c]));
    q.not = (c: string, _: string, v: unknown) => keep(`${c} not`, (r) => (r[c] ?? null) !== v);
    q.maybeSingle = async () => ({ ...result(), data: result().error ? null : (data[0] ?? null) });
    q.then = (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve(result()).then(ok, no);
    return q;
  };
  return {
    from: (t: string) => answer(t, tables[t] ?? []),
    rpc: (name: string) =>
      answer(name, name === 'event_vendor_money_read' ? (tables.event_vendors ?? []).map((v) => ({
        vendor_id: v.vendor_id, total_cost_php: v.package_role === 'anchor' ? 80_000 : null, deposit_paid_php: v.package_role === 'anchor' ? (o.deposit ?? null) : null,
        transport_php: null, food_allowance_php: null, pax_surcharge_php: null, money_shown: true,
      })) : []),
  } as never;
}

const PACKAGES = [{ booking_id: 'b1', package_id: 'k1', status: 'locked', total_locked_centavos: 8_000_000, customizations_json: {}, live: { package_name: 'Garden table' } }];
const dbOf = (vendors: Row[], payments: Row[], more: Record<string, Row[]> = {}, o: Parameters<typeof client>[1] = {}) =>
  client({ event_vendors: vendors, event_vendor_payments: payments, event_vendor_packages: PACKAGES, ...more }, o);

/** The rows the shop's timeline function gives for bookings with no plan: what was logged, then the balance. */
function shopRows(vendors: Row[], payments: Row[]): PaydayInstallmentRow[] {
  const base = { event_id: 'e1', event_name: 'Lab', event_date: null, due_date: null };
  return vendors.flatMap((v) => {
    const mine = payments.filter((p) => p.vendor_id === v.vendor_id && !p.payment_refused_at);
    const logged = mine.map((p, i) => ({ ...base, event_vendor_id: String(v.vendor_id), seq: 1001 + i, label: 'Payment', amount_php: Number(p.amount_php), confirmed: p.vendor_confirmed_at !== null }));
    const left = (v.package_role === 'anchor' ? 80_000 : 0) - mine.reduce((s, p) => s + Number(p.amount_php), 0);
    return [...logged, ...(left > 0 ? [{ ...base, event_vendor_id: String(v.vendor_id), seq: 9999, label: 'Balance', amount_php: left, confirmed: false }] : [])];
  });
}
const shopPage = (vendors: Row[], payments: Row[], planned: string[] = []) =>
  bookingMoney(paydayRowsSettled(shopRows(vendors, payments), { planned: new Set(planned), payments: payments as never, declinedAt: new Map(), mainLines: mainLinesOf(vendors as never) }), 'e1', MAIN);

async function read(vendors: Row[], payments: Row[], o: Parameters<typeof client>[1] = {}) {
  const ledger = await resolveEventMoney(dbOf(vendors, payments, {}, o), 'e1');
  const event = await fetchBudgetSnapshot(dbOf(vendors, payments, {}, o), 'e1');
  const page = (await fetchVendorBudgetSummary(dbOf(vendors, payments, {}, o), 'e1', MAIN))!;
  const line = (await fetchVendorBudgetSummary(dbOf(vendors, payments, {}, o), 'e1', LINE))!;
  const shop = shopPage(vendors, payments);
  assert.equal(checkMoneyInvariant(ledger), null);
  return {
    ledger, event, page, line, shop,
    paid: [ledger.paid, event.totals.paid, page.paidTotal],
    owed: [ledger.stillOwed, event.totals.remaining, page.remaining],
  };
}
const all = (n: number) => [n, n, n];

test('a confirmed payment on a line is paid on the main line: the same on every screen, once', async () => {
  const vendors = three(), payments = [pay('a', MAIN, 5_000), pay('b', LINE, 3_000), pay('c', OTHER, 2_000)];
  const r = await read(vendors, payments);
  assert.deepEqual(r.paid, all(10_000));
  assert.deepEqual(r.owed, all(70_000));
  assert.deepEqual([r.shop.receivedPhp, r.shop.expectedPhp], [10_000, 80_000]);
  // Budget's row for the supplier, and the list under it, name all three; the line's own page still lists its one.
  const row = buildBudgetList(r.ledger).suppliers!.find((s) => s.vendorId === MAIN)!;
  assert.deepEqual([row.agreedPhp, row.paidPhp, row.owedPhp], [80_000, 10_000, 70_000]);
  assert.equal(buildBudgetList(r.ledger).suppliers!.length, 1);
  assert.deepEqual(r.page.payments.map((p) => p.payment_id).sort(), ['a', 'b', 'c']);
  assert.deepEqual([r.line.payments.map((p) => p.payment_id), r.line.paidTotal, r.line.countedOnMainLine], [['b'], 0, true]);
  assert.equal(describeSupplierBalance(r.line).state, 'settled', 'the line says it was overpaid');
});

test('waiting and refused payments are treated as on the main line: neither is paid, and only one of them waits', async () => {
  const vendors = three(), payments = [pay('b', LINE, 3_000, 'waits'), pay('c', LINE, 2_000, 'no')];
  const r = await read(vendors, payments);
  assert.deepEqual(r.paid, all(0));
  assert.deepEqual(r.owed, all(80_000));
  assert.deepEqual([r.shop.receivedPhp, r.shop.expectedPhp], [0, 80_000]);
  assert.deepEqual(r.shop.rows.map((x) => [x.amount_php, x.confirmed]), [[3_000, false], [77_000, false]], 'as a waiting one on the main line');
  const onMain = shopPage(vendors, payments.map((p) => ({ ...p, vendor_id: MAIN })));
  assert.deepEqual(onMain.rows.map((x) => x.amount_php), [3_000, 77_000]);
});

test('no payment on a line: every figure is what it was', async () => {
  const payments = [pay('a', MAIN, 5_000)];
  const r = await read(three(), payments);
  assert.deepEqual(r.paid, all(5_000));
  assert.deepEqual(r.owed, all(75_000));
  assert.equal(r.line.countedOnMainLine, undefined);
  const rows = shopRows(three(), payments);
  assert.deepEqual(paydayRowsSettled(rows, { planned: new Set(), payments: payments as never, declinedAt: new Map(), mainLines: mainLinesOf(three() as never) }), rows);
  assert.equal(countedOnMainLine(payments as never, mainLinesOf(three() as never))[0], payments[0]);
});

test('a typed first amount on the main line stays, beside what was logged on a line', async () => {
  const r = await read(three(), [pay('b', LINE, 3_000)], { deposit: 5_000 });
  assert.deepEqual(r.paid, all(8_000));
  assert.deepEqual(r.owed, all(72_000));
});

test('more than the price is overpaid, never below zero', async () => {
  const r = await read(three(), [pay('a', MAIN, 79_000), pay('b', LINE, 3_000)]);
  assert.deepEqual(r.paid, all(82_000));
  assert.deepEqual(r.owed, all(0));
  assert.equal(r.ledger.overpaid, 2_000);
  assert.deepEqual([r.shop.receivedPhp, r.shop.rows.some((x) => (x.amount_php ?? 0) < 0)], [82_000, false]);
});

test('no main line to be found: the amount is its own row, not lost', async () => {
  const vendors = three({ main: { archived_at: '2026-12-10' } }), payments = [pay('b', LINE, 3_000)];
  const ledger = await resolveEventMoney(dbOf(vendors, payments), 'e1');
  assert.deepEqual([ledger.paid, ledger.stillOwed], [3_000, 0]);
  assert.equal(ledger.lines.filter((l) => l.vendorId === LINE).length, 1);
  assert.equal(checkMoneyInvariant(ledger), null);
  const line = (await fetchVendorBudgetSummary(dbOf(vendors, payments), 'e1', LINE))!;
  assert.deepEqual([line.paidTotal, line.countedOnMainLine], [3_000, undefined]);
});

test('a package that is only asked for, or was let go, counts nothing on a main line', () => {
  for (const status of ['considering', 'shortlisted']) assert.equal(mainLinesOf(three({ main: { status }, line: { status } }) as never).size, 0);
});

test('the main line’s payment step and history hold it too, and still ask for the first payment', async () => {
  const { readBookedMoney } = await import('./booked-money-step.server');
  const vendors = three(), payments = [pay('b', LINE, 3_000, 'yes', { is_deposit_record: true })];
  db = dbOf(vendors, payments);
  const main = await readBookedMoney(db, { eventId: 'e1', eventVendorId: MAIN, viewer: 'couple' } as never);
  assert.equal(main.history?.state, 'rows');
  assert.match(JSON.stringify(main.history), /3,000/);
  assert.notEqual(main.step.kind, 'paid_in_full');
  assert.equal(main.firstPaymentRowId, null, 'a payment on a line became the package’s first payment');
  db = dbOf(vendors, payments, {}, { refuse: (t, f) => t === 'event_vendor_payments' && f.includes('vendor_id in') });
  const unread = await readBookedMoney(db, { eventId: 'e1', eventVendorId: MAIN, viewer: 'couple' } as never);
  assert.equal(unread.history?.state, 'unreadable', 'a refused read said nothing was paid');
  assert.equal((await fetchVendorBudgetSummary(db, 'e1', MAIN))!.paymentsMeasured, false);
});

test('a plan on the main line is paid down by it, on both sides', async () => {
  const { fetchPlanProgressForCouple, readPlanProgressForVendor } = await import('./vendor-service-payment-schedules.server');
  const { readBookedPlans } = await import('./booked-plans.server');
  const instances_json = [{ seq: 1, label: 'First', amount_php: 10_000, due_date: '2026-12-30' }, { seq: 2, label: 'Balance', amount_php: 70_000, due_date: '2027-01-30' }];
  const vendors = three(), payments = [pay('b', LINE, 10_000, 'yes', { schedule_instance_seq: 2, is_deposit_record: true })];
  const of = (rows: Row[] = vendors) => dbOf(rows, payments, { event_vendor_payment_plan: [{ event_id: 'e1', event_vendor_id: MAIN, instances_json, cleared_at: null, is_default_seeded: false }] });
  const states = (steps: readonly { state: string }[] | null | undefined) => steps?.map((s) => s.state);
  assert.deepEqual(states((await fetchPlanProgressForCouple({ authedClient: of(), eventId: 'e1', eventVendorId: MAIN })).steps), ['paid', 'due']);
  assert.deepEqual(states((await readBookedPlans(of(), 'e1', [MAIN, LINE, OTHER]))?.get(MAIN)?.steps), ['paid', 'due']);
  assert.deepEqual(states((await readPlanProgressForVendor({ adminClient: of(), eventId: 'e1', vendorProfileId: 'shop1' })).plans[0]?.steps), ['paid', 'due']);
  // A booking that ended keeps its plan on record; the shop's chat asks for nothing more from it.
  const over = vendors.map((v) => ({ ...v, status: 'considering', lock_request_state: 'cancelled', lock_requested_at: '2026-12-01', lock_agreed_at: '2026-12-02' }));
  assert.deepEqual((await readPlanProgressForVendor({ adminClient: of(over), eventId: 'e1', vendorProfileId: 'shop1' })).plans, []);
  // "Not received" stands on the row it was logged on, and goes with it.
  payments[0] = { ...payments[0], vendor_confirmed_at: null };
  const refused = vendors.map((v) => (v.vendor_id === LINE ? { ...v, deposit_declined_at: '2026-12-07' } : v));
  assert.deepEqual(states((await readBookedPlans(of(refused), 'e1', [MAIN, LINE, OTHER]))?.get(MAIN)?.steps), ['due', 'due']);
  assert.deepEqual(states((await fetchPlanProgressForCouple({ authedClient: of(refused), eventId: 'e1', eventVendorId: MAIN })).steps), ['due', 'due']);
});
