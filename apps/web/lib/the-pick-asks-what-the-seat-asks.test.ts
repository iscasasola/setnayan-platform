/**
 * 📅 The hosts' pick is asked what the seat will be asked, before anything is saved: per booked line, on its own
 * schedules, for a day and for a month. Unread is never "free". The rule itself runs in
 * tests/db/the-pick-asks-what-the-seat-asks.db.test.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
type Asked = { p_lines: { line: string; pools: string[] }[]; p_days: string[] };

async function ask(date: string, precision: 'day' | 'month', opts: { refused?: [string, string][]; pools?: string[] | null; rpcError?: boolean; failClosed?: boolean } = {}) {
  const asked: Asked[] = [];
  const vendor = (vendor_id: string, status: string, shop: string | null) => ({ vendor_id, status, marketplace_vendor_id: shop, category: 'catering', vendor_name: `Shop ${vendor_id}`, created_at: '2026-01-01' });
  const vendors = [vendor('a', 'contracted', 'shop-a'), vendor('own', 'contracted', null), vendor('maybe', 'considering', 'shop-m')];
  const admin = {
    from() {
      let ids: string[] = [];
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq']) q[m] = () => q;
      q.in = (_c: string, v: string[]) => ((ids = v), q);
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: ids.map((vendor_id) => ({ vendor_id, marketplace_vendor_id: 'shop-a', service_id: null, category: 'catering' })), error: null }).then(ok);
      return q;
    },
    rpc: async (name: string, args: Asked) => {
      assert.equal(name, 'booked_lines_refused_on');
      asked.push(args);
      return opts.rpcError ? { data: null, error: { message: 'no answer' } } : { data: (opts.refused ?? []).map(([event_vendor_id, refused_on]) => ({ event_vendor_id, refused_on })), error: null };
    },
  };
  const Mod = require('node:module');
  const load = Mod._load;
  const file = require.resolve('./date-clash.server.ts');
  delete require.cache[file];
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request === './schedule-pools') return { poolIdsOfBooking: async () => (opts.pools === undefined ? ['pool'] : opts.pools) };
    const real = load.call(this, request, ...rest);
    return request === './vendors' ? { ...real, fetchEventVendors: async () => vendors } : real;
  };
  try {
    const { datePickClash } = require(file) as typeof import('./date-clash.server');
    const clash = await datePickClash({ supabase: {} as never, admin: admin as never, eventId: 'event', date, precision, live: { date: null, precision: null }, failClosed: opts.failClosed ?? true });
    return { clash, asked };
  } finally {
    Mod._load = load;
    delete require.cache[file];
  }
}

test('a day the seat gate would refuse names the supplier; a day it takes fits', async () => {
  const { clash, asked } = await ask('2027-07-18', 'day', { refused: [['a', '2027-07-18']] });
  assert.deepEqual(clash?.clash.map((c) => c.vendorId), ['a']);
  assert.deepEqual(asked, [{ p_event_id: 'event', p_lines: [{ line: 'a', pools: ['pool'] }], p_days: ['2027-07-18'] }], 'only booked shops, each on its own schedules');
  assert.equal((await ask('2027-07-18', 'day')).clash, null);
});

test('a month clashes only when no Saturday of it works', async () => {
  const saturdays = ['2027-07-03', '2027-07-10', '2027-07-17', '2027-07-24', '2027-07-31'];
  const all = await ask('2027-07-01', 'month', { refused: saturdays.map((d) => ['a', d]) });
  assert.deepEqual(all.asked[0]!.p_days, saturdays);
  assert.deepEqual(all.clash?.clash.map((c) => c.vendorId), ['a']);
  assert.equal((await ask('2027-07-01', 'month', { refused: saturdays.slice(1).map((d) => ['a', d]) })).clash, null);
});

test('unread is never free: an unread schedule stops the save before the question is asked', async () => {
  await assert.rejects(ask('2027-07-18', 'day', { pools: null }), /schedules of a could not be read/);
  await assert.rejects(ask('2027-07-18', 'day', { rpcError: true }), /could not be asked/);
  // A shop without a schedule is asked too: the database answers from its calendar.
  assert.deepEqual((await ask('2027-07-18', 'day', { pools: [] })).asked[0]!.p_lines, [{ line: 'a', pools: [] }]);
});
