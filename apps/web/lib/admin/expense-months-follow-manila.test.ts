/**
 * 🗓 AN EXPENSE'S MONTH IS MANILA'S (26 Dec 2026). "This month" was read on the UTC clock, so on the 1st before 8 AM an
 * expense logged that morning fell in no month at all and "this month" still showed the month before. Run here against
 * a stand-in client with the clock held.
 */
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const need = createRequire(import.meta.url);
const Mod = need('node:module') as { _load: (request: string, ...rest: unknown[]) => unknown };
let rows: unknown[] = [];
let asked = '';
{
  const load = Mod._load;
  const query = { select: () => query, or: (f: string) => ((asked = f), query), order: () => query, limit: async () => ({ data: rows, error: null }) };
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request.endsWith('lib/supabase/admin')) return { createAdminClient: () => ({ from: () => query }) };
    return load.call(this, request, ...rest);
  };
}
const { fetchExpensesOverview } = need('./platform-expenses') as typeof import('./platform-expenses');

const spent = (expensed_on: string, amount_php: number, vendor_name = 'Sample') => ({
  expense_id: `${expensed_on}-${amount_php}`, expensed_on, vendor_name, category: 'infra', amount_php, note: null, receipt_r2_key: null, recurs_monthly: false, next_due_on: null,
});
async function at(clock: string, ledger: unknown[]) {
  rows = ledger;
  mock.timers.enable({ apis: ['Date'], now: new Date(clock) });
  try {
    return await fetchExpensesOverview();
  } finally {
    mock.timers.reset();
  }
}
const LEDGER = [spent('2026-12-01', 500, 'Host'), spent('2026-11-30', 70), spent('2026-07-01', 3), spent('2026-06-30', 9)];

test('on the 1st at 7 AM in Manila, that morning’s expense is this month’s', async () => {
  const ov = await at('2026-12-01T07:00:00+08:00', LEDGER);
  assert.equal(ov.error, null);
  assert.deepEqual(ov.months.map((m) => [m.month, m.total]), [['2026-07', 3], ['2026-08', 0], ['2026-09', 0], ['2026-10', 0], ['2026-11', 70], ['2026-12', 500]]);
  assert.deepEqual([ov.totalThisMonth, ov.totalPrevMonth], [500, 70]);
  assert.deepEqual(ov.byVendorThisMonth, [{ vendor: 'Host', php: 500 }]);
  assert.match(asked, /^expensed_on\.gte\.2026-07-01,next_due_on\.gte\.2026-12-01$/);
});

test('the months are the same all day on the 1st, and the evening before is still the old month', async () => {
  const months = async (clock: string) => (await at(clock, LEDGER)).months.map((m) => m.month).join();
  assert.equal(await months('2026-12-01T07:00:00+08:00'), await months('2026-12-01T09:00:00+08:00'));
  const eve = await at('2026-11-30T23:59:00+08:00', LEDGER);
  assert.deepEqual([eve.months.at(-1)!.month, eve.totalThisMonth], ['2026-11', 70]);
});

test('the new year: 1 January at 7 AM', async () => {
  const ov = await at('2027-01-01T07:00:00+08:00', [spent('2027-01-01', 40), spent('2026-12-31', 8)]);
  assert.deepEqual([ov.months.at(-1)!.month, ov.totalThisMonth, ov.totalPrevMonth], ['2027-01', 40, 8]);
});
