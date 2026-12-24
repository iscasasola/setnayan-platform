/**
 * A SETNAYAN ORDER READS THE SAME EVERYWHERE — owner, 25 Dec 2026 ("yes to all four small choices").
 *
 * Budget and Documents showed a couple's Setnayan order before VAT (₱1,000) while Orders showed it with VAT (₱1,120).
 * Every couple page now asks `orderTotalShown`, the figure Orders has always printed. Display only: nothing stored,
 * charged or receipted moves, and a supplier's amount is never grossed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { orderTotalShown } from './orders';
import { computeVatFromBase } from './receipts';
import { resolveEventMoney } from './budget-truth';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

test('1 · it is Orders’ own figure: base plus VAT, the confirmed total first', () => {
  assert.equal(orderTotalShown({ requested_total_php: 1000, confirmed_total_php: null }, 12), 1120);
  assert.equal(orderTotalShown({ requested_total_php: '999', confirmed_total_php: '1000.00' }, 12), 1120);
  for (const base of [0, 1, 837.5, 2499, 12345.67])
    for (const rate of [0, 3, 12]) assert.equal(orderTotalShown({ requested_total_php: base }, rate), computeVatFromBase(base, rate).gross);
});

test('2 · a supplier’s all-in bill is never grossed, and no amount is never ₱0', () => {
  assert.equal(orderTotalShown({ requested_total_php: 999, service_key: 'vendor_tier__pro' }, 12), 999);
  assert.equal(orderTotalShown({ requested_total_php: null, confirmed_total_php: null }, 12), null);
  assert.equal(orderTotalShown({ requested_total_php: 'x' }, 12), null);
});

/** Answers every table the resolver reads; `platform_settings` carries the rate. */
function client(rows: Record<string, unknown[]>, rate: number) {
  const answer = (name: string) => {
    const list = name === 'platform_settings' ? [{ id: 1, default_vat_rate_pct: rate }] : (rows[name] ?? []);
    const q: Record<string, unknown> = {};
    const self = new Proxy(q, {
      get(_t, key) {
        if (key === 'then') return (ok: (v: unknown) => unknown) => Promise.resolve({ data: list, error: null }).then(ok);
        if (key === 'maybeSingle' || key === 'single') return () => Promise.resolve({ data: list[0] ?? null, error: null });
        return () => self;
      },
    });
    return self;
  };
  return { from: answer, rpc: (name: string) => answer(name) };
}
const order = (over: Record<string, unknown>) => ({ order_id: 'o1', description: 'Papic photos', service_key: 'PAPIC', requested_total_php: 1000, confirmed_total_php: null, status: 'paid', vendor_profile_id: null, created_at: '2026-12-01T04:00:00Z', ...over });

test('3 · Budget: the paid row, the unpaid row and the totals all carry VAT; a shop’s bill stays out', async () => {
  const db = client({
    events_host: [{ event_id: 'e', estimated_budget_centavos: null }],
    orders: [order({}), order({ order_id: 'o2', status: 'awaiting_payment', requested_total_php: 500 }), order({ order_id: 'o3', service_key: 'vendor_booking_fee', requested_total_php: 700 })],
    event_costs: [{ cost_id: 'c', plan_group_id: null, label: 'Rings', amount_php: 300, paid_php: 0, due_date: null }],
  }, 12);
  const money = await resolveEventMoney(db as never, 'e');
  const amount = (id: string) => money.lines.find((l) => l.sourceRef === id)?.amountPhp;
  assert.equal(amount('o1'), 1120);
  assert.equal(amount('o2'), 560);
  assert.equal(amount('o3'), undefined);
  assert.equal(money.paid, 1120);
  assert.equal(money.committed, 1120 + 560 + 300, 'their own cost must not be grossed');
  assert.equal(money.stillOwed, 560 + 300);
});

test('4 · no couple page works out an order’s amount by itself', () => {
  const pages = [
    'app/dashboard/[eventId]/orders/page.tsx',
    'app/dashboard/[eventId]/budget/page.tsx',
    'app/dashboard/[eventId]/documents/page.tsx',
    'app/dashboard/[eventId]/details/page.tsx',
    'app/dashboard/[eventId]/_components/event-dashboard.tsx',
    'app/dashboard/[eventId]/delete-actions.ts',
    'lib/activity.ts',
    'lib/upcoming-items.ts',
  ];
  for (const page of pages) {
    const src = read(page);
    assert.match(src, /orderTotalShown\(/, page);
    assert.doesNotMatch(src, /confirmed_total_php \?\? \w+\.requested_total_php/, `${page} reads the pre-VAT base by itself`);
  }
});

test('5 · the rate is read on the server: the browser’s Budget parts take only the bucket names', () => {
  for (const file of ['app/dashboard/[eventId]/budget/_components/budget-sheets.tsx', 'lib/budget-page-view.ts'])
    assert.doesNotMatch(read(file), /import \{[^}]*\} from '(@\/lib|\.)\/budget-truth'/, `${file} pulls the server's settings reader into the browser`);
});
