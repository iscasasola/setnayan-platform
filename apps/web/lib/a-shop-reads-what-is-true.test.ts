/**
 * What a shop reads about its own day is true for the person reading it (walk of a new shop, 29 Dec 2026).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { giftStoreHref, isShopPath } from './agree-gifts';
import { shopServiceRows } from './shop-services-summary';
import { doneTodayRows, newAsksLine } from './supplier-today-v2';

const WEB = resolve(__dirname, '..');
const read = (p: string) => readFileSync(join(WEB, p), 'utf8');

test('the way back from the gift store works from Today too, and only inside the dashboard', () => {
  assert.equal(giftStoreHref('G', '/vendor-dashboard'), '/vendor-dashboard/shop/promote?gift=G&back=%2Fvendor-dashboard#gifts');
  for (const ok of ['/vendor-dashboard', '/vendor-dashboard?x=1', '/vendor-dashboard/clients/E1']) assert.ok(isShopPath(ok), ok);
  for (const no of ['/vendor-dashboardish', '//evil.example', 'https://evil.example/vendor-dashboard', '/vendor-dashboard/\\evil', '/dashboard']) assert.ok(!isShopPath(no), no);
  assert.match(read('app/vendor-dashboard/shop/promote/_components/gift-return-banner.tsx'), /isShopPath\(raw\)/, 'the store must take what the button sends');
});

test('a card with no coverage is named by its own category, never "not filed"', () => {
  const card = { vendor_service_id: 'a', coverage_id: null, category: 'florals', is_active: true } as unknown as Parameters<typeof shopServiceRows>[1][number];
  assert.deepEqual(shopServiceRows([], [card], (c) => `L:${c}`).map((r) => [r.label, r.liveCards]), [['L:florals', 1]]);
});

test('what was answered today is not said to be the reader’s own answer', () => {
  const rows = doneTodayRows({ replies: 1, payments: 1, delivered: 1, bookings: 1, dates: 1, inquiries: 1, meetings: 1, cancels: 1 }, 0);
  assert.equal(rows.length, 8);
  for (const r of rows) assert.doesNotMatch(r.line, /\byou\b/i, r.key);
});

test('Today is not done while an ask waits, and it opens Clients', () => {
  assert.equal(newAsksLine(1), '1 new ask waits in Clients');
  assert.equal(newAsksLine(2), '2 new asks wait in Clients');
  const a = read('app/vendor-dashboard/_components/today-v2-assemble.tsx');
  assert.match(a, /allDone = progress\.allDone && asksWaiting === 0/);
  assert.match(a, /title: todayTitle\(left, allDone\)/);
  assert.match(read('app/vendor-dashboard/page.tsx'), /newAsks: data\.newAsks/);
});

test('the set-up tour starts by itself for the owner only', () => {
  assert.match(read('app/vendor-dashboard/layout.tsx'), /<Spotlight tourKey="supplier_spotlight_v1"[^>]*mayStart=\{async \(\) => vendorProfile\?\.user_id === user\.id\} replay/, 'sign-up gives the owner an admin seat, so the seat cannot tell an owner from a Shop Manager');
});

test('a refused first payment is kept, and both sides say so', () => {
  for (const f of ['app/vendor-dashboard/page.tsx', 'app/vendor-dashboard/_components/overview-sections.tsx']) {
    assert.doesNotMatch(read(f), /record of paying is cleared/, f);
    assert.match(read(f), /Their record stays, marked as not received/, f);
  }
});

test('a payment already made is logged as paid, not as an amount to pay', () => {
  const f = read('app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/deposit-reservation.tsx');
  assert.equal((f.match(/Amount you paid \(₱\)/g) ?? []).length, 2);
  assert.doesNotMatch(f, /Amount to pay \(₱\)/);
});

test('a helper who doesn’t see the budget reads that steps with amounts are left out', () => {
  const page = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/schedule/page.tsx'), 'utf8');
  assert.match(page, /amountsHidden=\{isDelegateWithoutArea\(viewer, 'budget'\)\}/);
  const list = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/schedule/_components/preparation-agenda.tsx'), 'utf8');
  assert.equal((list.match(/\{amountsHidden \? <AmountsHiddenLine \/> : null\}/g) ?? []).length, 2);
});
