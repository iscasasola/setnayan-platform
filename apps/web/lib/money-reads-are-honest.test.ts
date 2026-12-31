/**
 * money-reads-are-honest.test.ts — a money screen may not state an absence it
 * did not measure (S41, the MONEY tier of `result-dropped-silently`).
 *
 * ── The defect ─────────────────────────────────────────────────────────────
 * Supabase RESOLVES with `{ error }`; it does not throw. Four money surfaces
 * turned a refused read into the same pixels as a genuine "none":
 *
 *   /vendor-dashboard/booking-fees ..... "Nothing to pay yet." → to a shop that owes one
 *   /vendor-dashboard/payment-options .. "No payment options yet." → invites a re-add
 *   vendor Overview cash-flow tile ..... "No booked installments yet." → to a booked shop
 *   couple's Papic studio .............. "Guests chipped in" card vanished → reads as nobody gave
 *
 * 🔑 A LOG LINE NEVER CHANGED A PIXEL. Each read now returns a DISTINCT failure
 * value, and each render branches on it BEFORE its empty state. The decisions
 * are executed against a stubbed client; the render order is pinned by source
 * position (order, not counts — a count of a symmetric quantity proves nothing).
 */
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path, { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchOwnPaymentMethodsMeasured } from '@/lib/vendor-payment-methods';
import { stripComments } from '@/lib/strip-comments';

/* ── `server-only` shim ──────────────────────────────────────────────────────
 * `vendor-booking-fees.server.ts` opens with `import 'server-only'`, a module
 * Next supplies to the BUNDLER that does not exist for node. Resolving it to an
 * empty module is faithful (it has no runtime behaviour) — same shim as
 * `app/[slug]/_components/editorial/recap-voice.test.ts`. */
type CjsModuleCtor = {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
  _cache: Record<string, unknown>;
  new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] };
};
const nodeRequire = createRequire(import.meta.url);
const CjsModule = (nodeRequire('node:module') as { Module: CjsModuleCtor }).Module;
const STUB = path.join(process.cwd(), '__server_only_stub_money_reads__.js');
{
  const stub = new CjsModule(STUB);
  stub.filename = STUB;
  stub.loaded = true;
  stub.exports = {};
  stub.paths = [];
  CjsModule._cache[STUB] = stub;
  const original = CjsModule._resolveFilename;
  CjsModule._resolveFilename = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return STUB;
    return original.call(this, request, ...rest);
  };
}

let fees: typeof import('@/lib/vendor-booking-fees.server');
before(async () => {
  fees = await import('@/lib/vendor-booking-fees.server');
});

/** Minimal thenable query builder — every chained filter returns itself. */
function stubClient(result: { data: unknown; error: unknown }, shops: { data: unknown; error: unknown } = { data: [], error: null }): SupabaseClient {
  const builder: Record<string, unknown> = {};
  for (const m of ['from', 'select', 'eq', 'like', 'in', 'order', 'limit', 'range']) {
    builder[m] = () => builder;
  }
  let shopPages = 0;
  builder.rpc = () => ({ range: async () => (shops.error || shopPages++ === 0 ? shops : { data: [], error: null }) });
  builder.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return builder as unknown as SupabaseClient;
}

const REFUSED = { data: null, error: { code: '42501', message: 'permission denied for table' } };

// Silence the intentional error logs so a green run reads clean.
const quiet = <T>(fn: () => Promise<T>): Promise<T> => {
  const orig = console.error;
  console.error = () => {};
  return fn().finally(() => {
    console.error = orig;
  });
};

test('payment methods: a REFUSED read is measured:false, not an empty list', async () => {
  const r = await quiet(() => fetchOwnPaymentMethodsMeasured(stubClient(REFUSED), 'vp_1'));
  assert.equal(r.measured, false);
  assert.deepEqual(r.methods, []);
});

test('payment methods: a genuine empty read is measured:true', async () => {
  const r = await fetchOwnPaymentMethodsMeasured(stubClient({ data: [], error: null }), 'vp_1');
  assert.equal(r.measured, true);
  assert.deepEqual(r.methods, []);
});

test('booking fees: a REFUSED read is FEE_ORDERS_UNREADABLE, never []', async () => {
  const r = await quiet(() => fees.fetchVendorFeeOrders(stubClient(REFUSED), 'u_1', null));
  assert.equal(r, fees.FEE_ORDERS_UNREADABLE);
  assert.notDeepEqual(r, []);
});

test('booking fees: a refused list of the shop’s fees is not "no fees"; a database that has no such list yet gives the own ones', async () => {
  const empty = { data: [], error: null };
  assert.equal(await quiet(() => fees.fetchVendorFeeOrders(stubClient(empty, REFUSED), 'u_1', null)), fees.FEE_ORDERS_UNREADABLE);
  assert.deepEqual(await fees.fetchVendorFeeOrders(stubClient(empty, { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }), 'u_1', null), []);
});

test('booking fees: a genuine empty read is [] and counts 0 due', async () => {
  const ok = stubClient({ data: [], error: null });
  assert.deepEqual(await fees.fetchVendorFeeOrders(ok, 'u_1', null), []);
  assert.equal(await fees.countDueVendorFeeOrders(ok, 'u_1', null), 0);
});

// ── the render: the failure branch must come BEFORE the empty-state copy ──────

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

/** Every index of `needle` in `hay`. */
function all(hay: string, needle: string): number[] {
  const out: number[] = [];
  for (let i = hay.indexOf(needle); i !== -1; i = hay.indexOf(needle, i + 1)) out.push(i);
  return out;
}

const RENDERS: { file: string; guard: string; empty: string }[] = [
  {
    // Set two (21 Nov 2026): the page reads (an unread list is handed on as `orders={null}`), the body draws.
    file: 'app/vendor-dashboard/booking-fees/booking-fees-body.tsx',
    guard: '{orders === null ? (',
    // ⚠ WAS "No booking fees yet." (2026-09-20). The page now also lists the
    // WAIVED free-5 charges, which are booking fees — computed, recorded and
    // owed nothing on. Claiming a shop with five of them has "no booking fees"
    // was the same false absence this file exists to catch, one word over, so
    // the empty state is about what is PAYABLE.
    empty: 'Nothing to pay yet.',
  },
  {
    file: 'app/vendor-dashboard/payment-options/surface.tsx',
    guard: '{!methodsMeasured ? (',
    empty: 'No payment options yet.',
  },
  // The Overview's cash-flow tile (`overview-sections.tsx`, "No booked
  // installments yet.") was replaced on 2026-10-01 by Today's "owed to you"
  // number and the money line (DECISION_LOG "THE SUPPLIER PHONE APP —
  // APPROVED"). Their unread branch is pinned in the test below.
  {
    file: 'app/dashboard/[eventId]/studio/papic/_components/guest-contributions-card.tsx',
    guard: 'if (rows === CONTRIBUTIONS_UNREADABLE)',
    empty: 'if (rows.length === 0) return null;',
  },
];

for (const r of RENDERS) {
  test(`render: ${r.file} says "couldn't load" before it says "none"`, () => {
    const s = src(r.file);
    const guards = all(s, r.guard);
    const empties = all(s, r.empty);
    console.log(`# ${r.file}: guard ×${guards.length} @${guards.join(',')} · empty ×${empties.length} @${empties.join(',')}`);
    assert.equal(guards.length, 1, `expected exactly one "${r.guard}"`);
    assert.equal(empties.length, 1, `expected exactly one "${r.empty}"`);
    assert.ok(guards[0]! < empties[0]!, 'the failure branch must be decided before the empty state');
  });
}

test('the Overview passes the payday measurement through to what it prints', () => {
  // Since 2026-10-08 (supplier redesign S-PR1) Today prints ONE payday figure —
  // the "to come in" number — and when payday was not read it says "couldn't
  // load" in WORDS (`owedToYouPhp` returns null on !paydayMeasured; the page
  // hands that null on, and the first screen draws <Unread /> for it). The
  // "Confirmed of booked" line left Today with the two money tiles; that
  // figure is on Payday, whose own honest read the rows above hold.
  // 🧩 Since the simpler Today (2026-10-14) the page reads, `assembleSupplierToday` decides and `SupplierTodayScreen`
  // draws — the null travels through all three.
  const s = src('app/vendor-dashboard/page.tsx') + src('lib/supplier-today-view.ts') + src('app/vendor-dashboard/_components/supplier-today-screen.tsx');
  assert.equal(all(s, 'owedToYouPhp(input.earnings)').length, 1);
  assert.equal(all(s, "=== null ? '—'").length, 0, 'the bare dash is back — an unread payday must be said in words');
  assert.equal(all(s, 'earnings.confirmedPhp').length, 0, 'Today prints a payday figure again without asking whether payday was read');
  // 📊 THE ONE BUILD A4 (8 Nov): the number is the Money STAT (a link — the counts row is retired). The view hands the
  // null on (`toComeInPhp: owedPhp` in `stats`), and the stat says "couldn't load" in its own place.
  assert.equal(all(s, 'toComeInPhp: owedPhp,').length, 2, 'the assembly no longer hands payday on to the Money stat as read or not');
  const stats = src('app/vendor-dashboard/_components/today-stats.tsx');
  assert.match(stats, /figure: s\.toComeInPhp === null \? null : formatPesoCompact\(s\.toComeInPhp \* 100\),/, 'an unread payday is drawn as a figure');
  assert.match(stats, /line: s\.toComeInPhp === null \? UNREAD : 'to come in',/, 'the unread Money stat lost its words');
  const today = src('lib/supplier-today.ts');
  assert.equal(all(today, 'if (!earnings || !earnings.paydayMeasured) return null;').length, 1);
  const lib = src('lib/vendor-overview.ts');
  assert.equal(all(lib, 'paydayMeasured: payday !== null').length, 1);
});

test('booking fees: a person of two shops reads each shop’s bills in that shop, and Pay opens that bill', async () => {
  const bill = (order_id: string, vendor_profile_id: string | null) => ({ order_id, vendor_profile_id, status: 'submitted', created_at: '2026-12-01T00:00:00Z' });
  const rows = { data: [bill('own-shop', 'vp_own'), bill('run-shop', 'vp_run'), bill('older', null)], error: null };
  const ids = async (shop: string | null) => ((await fees.fetchVendorFeeOrders(stubClient(rows), 'u_1', shop)) as Array<{ order_id: string }>).map((o) => o.order_id);
  assert.deepEqual(await ids('vp_own'), ['own-shop', 'older']);
  assert.deepEqual(await ids('vp_run'), ['run-shop', 'older']);
  assert.deepEqual(await ids(null), ['own-shop', 'run-shop', 'older']);
  assert.equal(await fees.countDueVendorFeeOrders(stubClient(rows), 'u_1', 'vp_run', () => stubClient(rows)), 2);
  // The button carries the bill itself, so it can only pay the one it stands on.
  const { feePayHref } = await import('./vendor-booking-fees');
  assert.match(feePayHref({ orderId: 'run-shop' } as never), /run-shop$/);
});

test('booking fees: a fee to pay in another shop is named in this one, with the way there', async () => {
  const bill = (order_id: string, vendor_profile_id: string, status = 'submitted') => ({ order_id, vendor_profile_id, status, service_key: null, requested_total_php: 1000, confirmed_total_php: null, created_at: '2026-12-01T00:00:00Z' });
  const shops = [{ vendor_profile_id: 'here', business_name: 'Rosal Flowers' }, { vendor_profile_id: 'there', business_name: 'Rosal Catering' }];
  const run = (bills: unknown[], payments: unknown = { data: [], error: null, count: 0 }, list = shops, ids: { data: unknown; error: unknown } = { data: ['a'], error: null }) =>
    quiet(() => fees.otherShopsWithAFee(stubClient({ data: bills, error: null }, ids), 'u_1', 'here', list, () => stubClient(payments as { data: unknown; error: unknown })));
  assert.deepEqual(await run([bill('a', 'there')]), [{ id: 'there', name: 'Rosal Catering' }]);
  assert.deepEqual(await run([bill('a', 'here')]), [], 'this shop’s own fee is on the list itself');
  assert.deepEqual(await run([bill('a', 'there', 'paid')]), []);
  assert.deepEqual(await run([bill('a', 'not-mine')]), [], 'a shop this login does not have is not named');
  const sent = { order_id: 'a', user_id: 'u_1', status: 'pending', amount_php: 1000, reference_number: 'GC-1', screenshot_url: null, created_at: '2026-12-02T00:00:00Z' };
  assert.deepEqual(await run([bill('a', 'there')], { data: [sent], error: null, count: 1 }), [], 'a payment we are checking is not one to make');
  assert.deepEqual(await run([bill('a', 'there')], undefined, shops, REFUSED), [], 'a refused read names no shop');
  // One shop: nothing is asked at all.
  const never = new Proxy({}, { get: () => { throw new Error('asked'); } }) as SupabaseClient;
  assert.deepEqual(await fees.otherShopsWithAFee(never, 'u_1', 'here', shops.slice(0, 1), () => never), []);

  assert.match(src('app/vendor-dashboard/switch-shop/route.ts'), /form\.get\('to'\) === 'booking-fees'/, 'the switch lands on that shop’s fees, a fixed place and never an address from the form');
  const page = src('app/vendor-dashboard/booking-fees/page.tsx');
  assert.equal(all(page, 'await elsewhere').length, 2, 'said to somebody who may not open this shop’s fees too');
});
