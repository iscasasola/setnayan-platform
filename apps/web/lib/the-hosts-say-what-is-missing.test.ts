/**
 * "SOMETHING'S MISSING" AND "IT'S SORTED": the hosts' two presses after a service is marked complete, run against a small
 * stand-in for the database (the real action, the real helper).
 *
 *   · nothing is reported without an answer to "what happened", and a text over the limit is refused, not cut;
 *   · a report that could not be filed leaves the booking where it was, tells nobody, and says so;
 *   · no changed row: no report and no notice; · a booking that says "reported" with nothing filed can still be sent;
 *   · "It's sorted" runs what the first yes runs, closes only this booking's own open report, and tells the shop once.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { REPORT_IS_READ_BY, REPORT_KINDS, REPORT_WORDS_MAX, reportKindOf, reportNews, reportSaid, reportWords } from './booking-report';

type Row = Record<string, unknown>;
type Fail = { table: string; op: string } | null;

/** Just enough of the client: filters on plain columns, `select` after a write returns the rows it changed. */
function makeDb(tables: Record<string, Row[]>) {
  const state = { fail: null as Fail, writes: [] as Array<{ table: string; op: string; values: Row }> };
  const from = (table: string) => {
    let op = 'select';
    let values: Row = {};
    let cap = Infinity;
    const tests: Array<(r: Row) => boolean> = [];
    const run = () => {
      if (state.fail?.table === table && state.fail.op === op) return { data: null, error: { message: 'refused', code: 'XX000' } };
      const rows = (tables[table] ??= []);
      if (op === 'insert') {
        if (table === 'vendor_disputes' && rows.some((r) => r.status === 'open' && r.event_vendor_id === values.event_vendor_id)) return { data: null, error: { message: 'duplicate', code: '23505' } };
        rows.push({ dispute_id: `d${rows.length + 1}`, status: 'open', ...values });
        state.writes.push({ table, op, values });
        return { data: null, error: null };
      }
      const hit = rows.filter((r) => tests.every((t) => t(r)));
      if (op === 'update') {
        for (const r of hit) Object.assign(r, values);
        if (hit.length) state.writes.push({ table, op, values });
      }
      return { data: hit.slice(0, cap).map((r) => ({ ...r })), error: null };
    };
    const one = async () => {
      const r = run();
      return { data: Array.isArray(r.data) ? (r.data[0] ?? null) : null, error: r.error };
    };
    const get = (r: Row, k: string): unknown => k.split('.').reduce<unknown>((v, p) => (v as Row | undefined)?.[p], r) ?? null;
    const q = {
      select: () => q,
      update: (v: Row) => ((op = 'update'), (values = v), q),
      insert: (v: Row) => ((op = 'insert'), (values = v), q),
      eq: (k: string, v: unknown) => (tests.push((r) => get(r, k) === v), q),
      neq: (k: string, v: unknown) => (tests.push((r) => get(r, k) !== v), q),
      in: (k: string, v: unknown[]) => (tests.push((r) => v.includes(get(r, k))), q),
      is: (k: string, v: unknown) => (tests.push((r) => get(r, k) === v), q),
      not: (k: string) => (tests.push((r) => get(r, k) !== null), q),
      or: () => (tests.push((r) => r.completion_status !== 'disputed' || get(r, 'completion_resolved_at') === null), q),
      order: () => q,
      limit: (n: number) => ((cap = n), q),
      maybeSingle: one,
      then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, no),
    };
    return q;
  };
  return { state, client: { from, auth: { getUser: async () => ({ data: { user: { id: 'host' } } }) } } };
}

type Say = { to: string; told: string[]; swept: string[]; writes: Array<{ table: string; op: string; values: Row }> };
type Actions = typeof import('../app/dashboard/[eventId]/vendors/[vendorId]/review/actions');

async function press(which: 'coupleReportNonDelivery' | 'coupleConfirmReceived', booking: Row, o: { form?: Record<string, string>; disputes?: Row[]; fail?: Fail } = {}): Promise<Say & { booking: Row; disputes: Row[] }> {
  const row: Row = { event_id: 'e1', vendor_id: 'b1', marketplace_vendor_id: 'shop1', vendor_name: 'Kislap', completion_resolved_at: null, customer_confirmed_received_at: null, service_marked_complete_at: '2026-12-30T01:00:00Z', ...booking };
  const disputes = o.disputes ?? [];
  const db = makeDb({
    event_vendors: [row],
    vendor_disputes: disputes,
    event_members: [{ event_id: 'e1', user_id: 'host', member_type: 'couple' }],
    vendor_profiles: [{ vendor_profile_id: 'shop1', user_id: 'owner' }],
    events: [{ event_id: 'e1', display_name: 'Bea & Sam' }],
  });
  db.state.fail = o.fail ?? null;
  const told: string[] = [];
  const swept: string[] = [];
  const need = createRequire(import.meta.url);
  const Mod = need('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request === 'next/server') return { after: () => {} };
    if (request === 'next/cache') return { revalidatePath: () => {} };
    if (request === 'next/navigation') return { redirect: (to: string) => { throw Object.assign(new Error('redirect'), { to }); } };
    if (/supabase\/server$/.test(request)) return { createClient: async () => db.client };
    if (/supabase\/admin$/.test(request)) return { createAdminClient: () => db.client };
    if (/error-detect$/.test(request)) return { logQueryError: () => {} };
    if (/notification-emit$/.test(request)) return { emitNotification: async () => {} };
    if (/host-gate$/.test(request)) return { refuseLimitedHelper: async () => {} };
    if (/badge-earned\.server$/.test(request)) return { sweepShopBadgesAfter: (id: string) => swept.push(id) };
    if (/shop-page-cache$/.test(request)) return { revalidateShopPage: () => {} };
    if (/vendor-activity$/.test(request)) return { triggerVendorActivityRecompute: async () => {} };
    if (/shop-notice\.server$/.test(request))
      return {
        emitShopNotice: async () => told.push('received'),
        tellShopOfReport: async (a: { about: string; theyReadIt?: boolean }) => told.push(`${a.about}${a.theyReadIt ? ' (in the app)' : ''}`),
        tellShopItIsSorted: async () => told.push('sorted'),
      };
    return load.call(this, request, ...rest);
  };
  try {
    const actions = need('../app/dashboard/[eventId]/vendors/[vendorId]/review/actions') as Actions;
    const fd = new FormData();
    for (const [k, v] of Object.entries({ event_id: 'e1', vendor_id: 'b1', ...o.form })) fd.set(k, v);
    const to = await actions[which](fd).then(
      () => 'no redirect',
      (e: { to?: string }) => {
        if (!e.to) throw e;
        return e.to.replace('/dashboard/e1/vendors/b1/review', '');
      },
    );
    return { to, told, swept, writes: db.state.writes, booking: row, disputes };
  } finally {
    Mod._load = load;
    delete need.cache[need.resolve('../app/dashboard/[eventId]/vendors/[vendorId]/review/actions')];
    delete need.cache[need.resolve('./booking-report.server')];
  }
}
const MARKED = { completion_status: 'vendor_marked' };
const missing = { what: 'quality_issue', words: '  The album is missing.  ' };

test('the sheet asks what happened first, and nothing is sent without an answer', async () => {
  assert.equal(reportKindOf(''), null);
  assert.equal(reportKindOf('other'), null);
  const none = await press('coupleReportNonDelivery', MARKED, { form: { words: 'x' } });
  assert.equal(none.to, '?report=pick');
  const long = await press('coupleReportNonDelivery', MARKED, { form: { what: 'no_show', words: 'x'.repeat(REPORT_WORDS_MAX + 1) } });
  assert.equal(long.to, '?report=long');
  for (const r of [none, long]) assert.deepEqual([r.writes, r.told, r.booking.completion_status], [[], [], 'vendor_marked']);
  for (const code of ['pick', 'long', 'failed', 'stands', 'already']) assert.ok(reportNews({ report: code }), code);
  for (const code of ['failed', 'stands']) assert.ok(reportNews({ confirm: code }), code);
  assert.equal(reportNews({}), null);
  const sheet = readFileSync('app/dashboard/[eventId]/vendors/[vendorId]/review/_components/something-missing.tsx', 'utf8');
  assert.match(sheet, /useState<ReportKind \| null>\(null\)/, 'an answer is chosen for them');
  assert.ok(sheet.indexOf('{REPORT_IS_READ_BY}') > sheet.indexOf('name="words"') && sheet.indexOf('{REPORT_IS_READ_BY}') < sheet.indexOf('>Send report<'));
  assert.match(REPORT_IS_READ_BY, /^The shop and Setnayan read this\. While it’s open, Setnayan may also read this booking’s chat\.$/);
});

test('a report carries its booking, their words, and tells the shop once', async () => {
  const r = await press('coupleReportNonDelivery', MARKED, { form: missing });
  assert.equal(r.to, '');
  assert.equal(r.booking.completion_status, 'disputed');
  const d = r.disputes[0]!;
  assert.deepEqual([r.disputes.length, d.event_vendor_id, d.event_id, d.order_id, d.category, d.description], [1, 'b1', 'e1', null, 'quality_issue', 'The album is missing.']);
  assert.deepEqual(r.told, [`${reportSaid('quality_issue')} (in the app)`]);
  const bare = await press('coupleReportNonDelivery', MARKED, { form: { what: 'no_show' } });
  assert.equal(bare.disputes[0]!.description, reportWords('no_show', ''));
  assert.equal(bare.disputes[0]!.description, `${REPORT_KINDS[0].label}.`);
});

test('a report that could not be filed leaves the booking as it was, and nobody is told', async () => {
  const r = await press('coupleReportNonDelivery', MARKED, { form: missing, fail: { table: 'vendor_disputes', op: 'insert' } });
  assert.deepEqual([r.to, r.booking.completion_status, r.booking.completion_disputed_at, r.told, r.disputes], ['?report=failed', 'vendor_marked', null, [], []]);
  const unread = await press('coupleReportNonDelivery', MARKED, { form: missing, fail: { table: 'vendor_disputes', op: 'select' } });
  assert.deepEqual([unread.to, unread.booking.completion_status, unread.told], ['?report=failed', 'vendor_marked', []]);
  const flip = await press('coupleReportNonDelivery', MARKED, { form: missing, fail: { table: 'event_vendors', op: 'update' } });
  assert.deepEqual([flip.to, flip.disputes, flip.told], ['?report=failed', [], []]);
});

test('nothing changed, nothing reported', async () => {
  for (const booking of [{ completion_status: 'confirmed' }, { completion_status: 'disputed', completion_resolved_at: '2026-12-30T02:00:00Z' }]) {
    const r = await press('coupleReportNonDelivery', booking, { form: missing });
    assert.deepEqual([r.to, r.writes, r.told], ['?report=stands', [], []]);
  }
  const open = { dispute_id: 'd1', event_vendor_id: 'b1', vendor_profile_id: 'shop1', status: 'open' };
  const again = await press('coupleReportNonDelivery', { completion_status: 'disputed' }, { form: missing, disputes: [open] });
  assert.deepEqual([again.to, again.writes, again.told], ['?report=already', [], []]);
});

test('a booking that says “reported” while nothing was filed can be sent now', async () => {
  const r = await press('coupleReportNonDelivery', { completion_status: 'disputed' }, { form: missing });
  assert.deepEqual([r.to, r.disputes.length, r.told.length], ['', 1, 1]);
  const failed = await press('coupleReportNonDelivery', { completion_status: 'disputed' }, { form: missing, fail: { table: 'vendor_disputes', op: 'insert' } });
  assert.deepEqual([failed.to, failed.booking.completion_status], ['?report=failed', 'disputed']);
});

test('“It’s sorted” closes only this booking’s open report, runs what the first yes runs, and tells the shop once', async () => {
  const disputes: Row[] = [
    { dispute_id: 'mine', event_vendor_id: 'b1', status: 'open' },
    { dispute_id: 'other booking', event_vendor_id: 'b2', status: 'open' },
    { dispute_id: 'older', event_vendor_id: null, status: 'open' },
    { dispute_id: 'decided', event_vendor_id: 'b1', status: 'resolved_for_couple' },
  ];
  const r = await press('coupleConfirmReceived', { completion_status: 'disputed' }, { disputes });
  assert.equal(r.to, '');
  assert.equal(r.booking.completion_status, 'confirmed');
  assert.deepEqual(disputes.map((d) => d.status), ['withdrawn', 'open', 'open', 'resolved_for_couple']);
  assert.equal(disputes[0]!.counts_toward_demotion, false);
  assert.deepEqual([r.told, r.swept], [['sorted'], ['shop1']]);
  const first = await press('coupleConfirmReceived', MARKED);
  assert.deepEqual([first.told, first.swept], [['received'], ['shop1']], 'the first yes no longer says what it said');
});

test('one the team already upheld stays with them, and a yes that did not save says so', async () => {
  const disputes: Row[] = [{ dispute_id: 'd1', event_vendor_id: 'b1', status: 'open' }];
  const upheld = await press('coupleConfirmReceived', { completion_status: 'disputed', completion_resolved_at: '2026-12-30T02:00:00Z' }, { disputes });
  assert.deepEqual([upheld.to, upheld.writes, upheld.told, disputes[0]!.status], ['?confirm=stands', [], [], 'open']);
  const failed = await press('coupleConfirmReceived', { completion_status: 'disputed' }, { disputes, fail: { table: 'event_vendors', op: 'update' } });
  assert.deepEqual([failed.to, failed.told, disputes[0]!.status], ['?confirm=failed', [], 'open']);
  const left = await press('coupleConfirmReceived', { completion_status: 'disputed' }, { disputes, fail: { table: 'vendor_disputes', op: 'update' } });
  assert.deepEqual([left.to, left.booking.completion_status, disputes[0]!.status], ['', 'confirmed', 'open']);
});

test('a report that is still open after “It’s sorted” is said on the hosts’ page and on the team’s two pages', async () => {
  for (const f of ['review/page.tsx', 'workspace/page.tsx']) assert.match(readFileSync(`app/dashboard/[eventId]/vendors/[vendorId]/${f}`, 'utf8'), /<ReportStillOpen /, f);
  const booking = (vendor_id: string, o: Row = {}): Row => ({ vendor_id, event_id: 'e1', marketplace_vendor_id: 'shop1', completion_status: 'confirmed', completion_disputed_at: 'x', completion_resolved_at: null, ...o });
  const report = (event_vendor_id: string | null) => ({ dispute_id: 'd1', vendor_profile_id: 'shop1', event_vendor_id, event_id: 'e1' });
  const ask = async (bookings: Row[], r: ReturnType<typeof report>, fail: Fail = null) => {
    const db = makeDb({ event_vendors: bookings });
    db.state.fail = fail;
    const need = createRequire(import.meta.url);
    const Mod = need('node:module');
    const load = Mod._load;
    Mod._load = function (request: string, ...rest: unknown[]) {
      if (request === 'server-only') return {};
      if (/error-detect$/.test(request)) return { logQueryError: () => {} };
      return load.call(this, request, ...rest);
    };
    try {
      const { settledBookingsOf } = need('./booking-report.server') as typeof import('./booking-report.server');
      return (await settledBookingsOf(db.client as never, [r])).get('d1');
    } finally {
      Mod._load = load;
    }
  };
  assert.equal(await ask([booking('b1')], report('b1')), 'hosts');
  assert.equal(await ask([booking('b1', { completion_resolved_at: 'y' })], report('b1')), 'team');
  assert.equal(await ask([booking('b1')], report(null)), 'hosts', 'an older report, one booking');
  assert.equal(await ask([booking('b1'), booking('b2')], report(null)), undefined, 'two bookings: nobody guesses which');
  assert.equal(await ask([booking('b1', { completion_status: 'disputed' })], report('b1')), undefined);
  assert.equal(await ask([booking('b1', { completion_disputed_at: null })], report('b1')), undefined, 'it was never reported by the hosts');
  assert.equal(await ask([booking('b1')], report('b1'), { table: 'event_vendors', op: 'select' }), undefined);
});

test('the page says Setnayan has a report only when it read one, and one helper files for the hosts and the team', () => {
  const page = readFileSync('app/dashboard/[eventId]/vendors/[vendorId]/review/_components/reported-problem.tsx', 'utf8');
  assert.match(page, /!report \? 'unsent' : report\.status === 'open' \? 'open' : 'settled'/);
  assert.equal(page.match(/and Setnayan have the report/g)?.length, 1);
  for (const f of ['app/dashboard/[eventId]/vendors/[vendorId]/review/actions.ts', 'app/admin/completions/actions.ts']) {
    const src = readFileSync(f, 'utf8');
    assert.match(src, /fileBookingReport\(/, f);
    assert.doesNotMatch(src, /from\('vendor_disputes'\)/, `${f} files a report of its own`);
  }
  const today = readFileSync('lib/vendor-overview-desk-reads.ts', 'utf8');
  const read = today.slice(today.indexOf('export async function readOpenDeliveryReports'));
  for (const want of [".eq('status', 'open')", ".eq('booking.completion_status', 'disputed')", ".is('booking.completion_resolved_at', null)"]) assert.ok(read.slice(0, 1400).includes(want), want);
});
