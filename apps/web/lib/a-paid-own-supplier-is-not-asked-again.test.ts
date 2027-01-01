/**
 * 🧾 A SUPPLIER ADDED BY HAND, WITH A PAYMENT LOGGED, IS NOT ASKED FOR THE RESERVATION FEE (31 Dec 2026). With ₱75,000 of
 * ₱130,000 logged, My list said "Pay the reservation fee", and the row no longer opened the hosts' own record. It now says
 * what is still owed, from the one money read, and opens the record.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildMyList, LIST_WORDS, TO_PAY_UNREAD } from './my-list';
import { withBookedByPayment } from './booked-by-payment';
import { owedPhpOf, type EventMoney } from './budget-truth';
import type { ShortlistFolder, ShortlistVendor } from './shortlist-taxonomy';
import { stripComments } from './strip-comments';

const code = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));
const v = (vendorId: string, marketplaceVendorId: string | null) =>
  ({ vendorId, name: vendorId, status: 'locked', threadId: null, href: `/shop-${vendorId}`, photoUrl: null, planGroupId: 'cake', marketplaceVendorId }) as unknown as ShortlistVendor;
const folders = [{ folder: 'cake', label: 'Cakes', slug: 'cake', pickCount: 0, plannedCount: 0, hint: '', tiles: [{ tile: 'cake', label: 'Cakes', slug: 'cake', vendors: [v('own', null), v('shop', 'mp-1')], exploreHref: '', category: 'cake', planned: false, hint: '' }] }] as unknown as ShortlistFolder[];
const PAY = '/pay-the-fee';
const list = (owed?: number | null) =>
  buildMyList({
    eventId: 'ev1',
    folders,
    standings: {},
    // The Setnayan supplier beside it still has its reservation fee due.
    payHrefByVendorId: { shop: PAY },
    owedVendorIds: new Set(['shop', ...(owed ? ['own'] : [])]),
    ...(owed === undefined ? {} : { ownPaidOwedPhp: new Map([['own', owed]]) }),
    starredVendorIds: new Set(),
  });
const rows = (l: ReturnType<typeof list>) => [...l.groups.flatMap((g) => g.rows), ...l.booked];
const own = (owed?: number | null) => rows(list(owed)).find((r) => r.vendorId === 'own')!;

test('the row says what is still to pay, and opens the record', () => {
  const r = own(55_000);
  assert.equal(r.state, 'to_pay');
  assert.equal(r.line, '₱55,000 still to pay');
  assert.equal(r.ownPaid, true);
  assert.match(r.ownRecord!, /booked by hand/);
});

test('paid in full: booked, and nothing is asked', () => {
  const r = own(0);
  assert.equal(r.state, 'booked');
  assert.equal(r.line, LIST_WORDS.booked);
  assert.equal(r.ownPaid, true);
});

test('money that could not be read says so, and asks for no payment', () => {
  const r = own(null);
  assert.equal(r.line, TO_PAY_UNREAD);
  assert.notEqual(r.line, LIST_WORDS.toPay);
  assert.equal(r.ownPaid, true);
});

test('the Setnayan supplier beside it stays as it was', () => {
  for (const owed of [undefined, null, 0, 55_000]) {
    const shop = rows(list(owed)).find((r) => r.vendorId === 'shop')!;
    assert.equal(shop.line, LIST_WORDS.toPay);
    assert.equal(shop.href, PAY);
    assert.equal(shop.ownPaid, undefined);
  }
});

test('only a supplier with no shop and a logged payment counts, booked by hand or not', () => {
  const [a, b, c, d] = withBookedByPayment(
    [
      { vendor_id: 'own', status: 'considering', marketplace_vendor_id: null },
      { vendor_id: 'unpaid', status: 'considering', marketplace_vendor_id: null },
      { vendor_id: 'claimed', status: 'considering', marketplace_vendor_id: 'mp', manual_vendor_id: 'm' },
      { vendor_id: 'booked', status: 'contracted', marketplace_vendor_id: null },
    ],
    [{ vendor_id: 'own' }, { vendor_id: 'claimed' }, { vendor_id: 'booked' }],
  );
  assert.deepEqual([a, b, c, d].map((r) => r!.own_paid === true), [true, false, false, true]);
});

test('what is owed is the sum of its agreed lines, and a refused read is not ₱0', () => {
  const line = (kind: string, vendorId: string, stillOwedPhp: number) => ({ kind, vendorId, stillOwedPhp });
  const money = (suppliers: string) => ({ reads: { suppliers, orders: 'ok', costs: 'ok' }, lines: [line('committed', 'own', 50_000), line('committed', 'own', 5_000), line('estimate', 'own', 900), line('committed', 'x', 7)] }) as unknown as EventMoney;
  assert.equal(owedPhpOf(money('ok'), 'own'), 55_000);
  assert.equal(owedPhpOf(money('failed'), 'own'), null);
  assert.equal(owedPhpOf(null, 'own'), null);
});

test('the page asks no fee of it, hands the amounts to a host only, and the row opens the record', () => {
  const page = code('app/dashboard/[eventId]/vendors/page.tsx');
  assert.match(page, /if \(step === 'due' && ownPaid\.has\(id\)\) continue;\s*m\.set\(id, step\);/);
  assert.match(page, /ownPaidOwedPhp: viewer\.isCouple\s*\? new Map\(vendors\.filter\(\(v\) => v\.own_paid\)/);
  assert.match(code('app/dashboard/[eventId]/vendors/_components/my-list.tsx'), /const opensRecord = \(r: ListRow\) => !r\.waitsForYou && \(r\.ownPaid === true \|\| \(r\.marketplaceVendorId == null/);
});
