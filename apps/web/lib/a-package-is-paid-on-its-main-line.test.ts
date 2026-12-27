/**
 * One package, one booking, one first payment: only the main line of a booked package asks for it, on every screen and
 * in every save. Once the package is let go its lines are suppliers like any other, and money that was logged on a line
 * stays where it is.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Module from 'node:module';
import { mainLineOf, partOfPackageLabel, partOfPackageWords, type PackagePart } from './package-part';
import { moneyStep, moneyStepLine, paymentDoor } from './accepted-quote-terms';
import { teamRowOf, type TeamRowFacts } from './your-team-rows';

type Row = Record<string, unknown>;
type Refusal = { message: string } | null;
let tables: Record<string, Row[]> = {};
let refuse: string | null = null;

/** Answers with the rows that meet the filters, as the database does. */
const db = {
  from(name: string) {
    const keep: ((r: Row) => boolean)[] = [];
    const error: Refusal = refuse === name ? { message: 'refused' } : null;
    const q: Record<string, unknown> = {
      select: () => q,
      eq: (c: string, v: unknown) => (keep.push((r) => r[c] === v), q),
      in: (c: string, v: unknown[]) => (keep.push((r) => v.includes(r[c])), q),
      is: (c: string, v: unknown) => (keep.push((r) => (r[c] ?? null) === v), q),
      not: (c: string, _is: string, v: unknown) => (keep.push((r) => (r[c] ?? null) !== v), q),
      order: () => q,
      limit: () => q,
      then: (ok: (a: unknown) => unknown) =>
        Promise.resolve({ data: error ? null : (tables[name] ?? []).filter((r) => keep.every((k) => k(r))), error }).then(ok),
    };
    return q;
  },
};

const loader = Module as unknown as { _load: (id: string, ...rest: unknown[]) => unknown };
const load = loader._load;
loader._load = function (id: string, ...rest: unknown[]) {
  if (id === 'server-only') return {};
  if (/supabase\/admin$/.test(id)) return { createAdminClient: () => db };
  return load.call(this, id, ...rest);
};

const EVENT = '11111111-1111-4111-8111-111111111111';
const [MAIN, LINE, OTHER] = ['m', 'l', 'o'];
const row = (vendor_id: string, more: Row = {}): Row => ({
  vendor_id, event_id: EVENT, vendor_name: 'Lantern Table', marketplace_vendor_id: 'shop', status: 'contracted', package_role: null,
  event_vendor_package_id: null, archived_at: null, created_at: '2027-01-05T02:00:00Z', work_credit_id: null,
  deposit_recorded_at: null, deposit_acknowledged_at: null, deposit_declined_at: null, ...more,
});
const booked = (status = 'locked') => {
  refuse = null;
  tables = {
    event_vendors: [
      row(LINE, { package_role: 'covered', event_vendor_package_id: 'b', created_at: '2027-01-06T02:00:00Z' }),
      row(MAIN, { package_role: 'anchor', event_vendor_package_id: 'b' }),
      row(OTHER, { marketplace_vendor_id: 'other-shop' }),
    ],
    event_vendor_packages: [{ booking_id: 'b', package_id: 'p', status, customizations_json: null, live: { package_name: 'Garden table' } }],
    event_vendor_payments: [],
  };
};
const SENTENCE = 'Part of Garden table. It is paid on Lantern Table’s main line.';
const part: PackagePart = { packageName: 'Garden table', main: { vendorId: MAIN, name: 'Lantern Table' } };
const money = async (by: { eventVendorId: string } | { vendorProfileId: string }) =>
  (await import('./booked-money-step.server')).readBookedMoney(db as never, { eventId: EVENT, ...by });

test('the line of a booked package asks for no payment and leads to the main line; the main line still asks', async () => {
  booked();
  const line = await money({ eventVendorId: LINE });
  assert.deepEqual(line.step, { kind: 'part_of_package', part });
  assert.equal(moneyStepLine(line.step, 'couple', 'x'), SENTENCE);
  assert.equal(moneyStepLine(line.step, 'vendor', 'x'), SENTENCE);
  assert.equal((await money({ eventVendorId: MAIN })).step.kind, 'first_payment_due');
  assert.equal((await money({ eventVendorId: OTHER })).step.kind, 'first_payment_due');
});

test('asked for a shop, the booking is the main line, though a line was written after it', async () => {
  booked();
  assert.equal((await money({ vendorProfileId: 'shop' })).eventVendorId, MAIN);
});

test('a payment that was logged on the line stays in its list', async () => {
  booked();
  tables.event_vendor_payments = [{ payment_id: 'x', event_id: EVENT, vendor_id: LINE, amount_php: 3000, is_deposit_record: true, vendor_confirmed_at: null, paid_at: '2027-01-07', method: null, payment_refused_at: null }];
  const line = await money({ eventVendorId: LINE });
  assert.equal(line.step.kind, 'part_of_package');
  assert.match(JSON.stringify(line.history), /3,?000/);
  assert.equal(line.firstPaymentRowId, 'x');
});

test('a package that was let go, or only asked for, covers nothing', async () => {
  for (const status of ['released', 'considering']) {
    booked(status);
    assert.equal((await money({ eventVendorId: LINE })).step.kind, 'first_payment_due', status);
    const { packageLinePaymentRefusal } = await import('./package-part.server');
    assert.equal(await packageLinePaymentRefusal(db as never, LINE), null, status);
  }
});

test('a save on the line is refused with the same sentence, and a refused read saves and asks nothing', async () => {
  const { packageLinePaymentRefusal, readPackageParts } = await import('./package-part.server');
  booked();
  assert.equal(await packageLinePaymentRefusal(db as never, LINE), SENTENCE);
  assert.equal(await packageLinePaymentRefusal(db as never, MAIN), null);
  assert.deepEqual([...(await readPackageParts(db as never, { eventId: EVENT }))!.keys()], [LINE]);
  refuse = 'event_vendor_packages';
  assert.match((await packageLinePaymentRefusal(db as never, LINE))!, /nothing was recorded/);
  assert.equal((await money({ eventVendorId: LINE })).step.kind, 'unknown');
  assert.equal((await money({ eventVendorId: MAIN })).step.kind, 'first_payment_due');
});

test('every save of a payment on a booking asks first, before it writes', () => {
  const body = (file: string, from: string) => {
    const src = readFileSync(join(__dirname, '..', file), 'utf8');
    const at = src.indexOf(from);
    assert.ok(at >= 0, from);
    return src.slice(at);
  };
  for (const [file, from] of [
    ['app/dashboard/[eventId]/vendors/actions.ts', 'export async function recordDeposit('],
    ['app/dashboard/[eventId]/budget/actions.ts', 'export async function logPayment('],
    ['app/dashboard/[eventId]/vendors/actions.ts', 'if (dpWantGate && dpProvided) {'],
  ] as const) {
    const src = body(file, from);
    const asks = src.indexOf('packageLinePaymentRefusal(');
    assert.ok(asks > 0 && asks < src.indexOf(".from('event_vendor_payments').insert("), from);
  }
});

test('the list of booked suppliers draws no Pay on the line; money that waits for an answer still says so', () => {
  const facts: TeamRowFacts = { vendorId: LINE, name: 'Lantern Table', service: null, logoUrl: null, status: 'contracted', lockRequestState: null, lockRequestExpiresAt: null, inBuild: false, lockGroupId: null, lockBlocked: null, inquiryStatus: null, threadId: null, pricePhp: null, depositStep: 'due', reviewStatus: null, quoteWaitingOnCouple: false };
  const ctx = { eventId: 'e', lockHandshakeEnabled: true };
  assert.equal(teamRowOf(facts, ctx)?.action?.kind, 'pay');
  for (const depositStep of ['due', 'refused', 'confirmed'] as const) {
    const r = teamRowOf({ ...facts, depositStep, partOf: part }, ctx)!;
    assert.deepEqual([r.action, r.needsYou, r.next], [null, false, 'part of Garden table'], depositStep);
  }
  assert.equal(teamRowOf({ ...facts, depositStep: 'sent', partOf: part }, ctx)?.next, 'they confirm your first payment');
  // The review is each line's own.
  assert.equal(teamRowOf({ ...facts, reviewStatus: 'open', partOf: part }, ctx)?.action?.kind, 'review');
});

test('the words, with a name or without one, and the door', () => {
  assert.equal(partOfPackageWords({ packageName: null, main: null }), 'Part of a package.');
  assert.equal(partOfPackageWords({ packageName: 'Garden table', main: { vendorId: 'm', name: null } }), 'Part of Garden table. It is paid on the package’s main line.');
  assert.equal(partOfPackageLabel({ packageName: null, main: null }), 'part of a package');
  assert.equal(paymentDoor({ isMarketplaceVendor: true, depositRecordedAt: null, partOfPackage: true }), 'main_line');
  assert.equal(moneyStep({ booked: false, part, terms: null, deposit: undefined, ledger: null }).kind, 'not_booked');
});

test('of one shop’s rows: booked before listed, main before covered, on the list before taken away, then the newest', () => {
  const r = (id: string, status: string, package_role: string | null, archived_at: string | null, created_at: string) => ({ id, status, package_role, archived_at, created_at });
  const pick = (...rows: ReturnType<typeof r>[]) => {
    const [a, b] = [mainLineOf(rows)?.id, mainLineOf([...rows].reverse())?.id];
    assert.equal(a, b, 'the order they come in decides nothing');
    return a;
  };
  assert.equal(pick(r('line', 'contracted', 'covered', null, '3'), r('main', 'contracted', 'anchor', null, '1')), 'main');
  assert.equal(pick(r('line', 'contracted', 'covered', null, '1'), r('main', 'considering', null, null, '3')), 'line');
  assert.equal(pick(r('away', 'considering', null, 'x', '3'), r('here', 'considering', null, null, '1')), 'here');
  assert.equal(pick(r('old', 'contracted', null, null, '1'), r('new', 'contracted', null, null, '2')), 'new');
  assert.equal(mainLineOf(null), null);
});
