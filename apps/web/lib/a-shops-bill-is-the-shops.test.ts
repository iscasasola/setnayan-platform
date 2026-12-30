/** A bill of the shop itself: who the page says pays for whom, and whose name its receipt carries. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');

test('the plan behind a bill is read once the bill is proven the reader’s, a Shop Manager’s too', () => {
  const lib = read('lib/payable-by-reference.ts');
  const plan = lib.slice(lib.indexOf('async function readPlanStatus('), lib.indexOf('export async function fetchPayableByReference'));
  assert.match(plan, /await createAdminClient\(\)\s*\.from\('vendor_subscriptions'\)/);
  // Only after the session's own read of the order.
  const page = lib.slice(lib.indexOf('export async function fetchPayableByReference'));
  assert.ok(page.indexOf('if (!data) return null;') < page.indexOf('readPlanStatus('));
});

test('a shop’s bill is one for no event, of a shop, for something a shop buys', () => {
  const lib = read('lib/payable-by-reference.ts');
  assert.match(lib, /const isShopBill = !order\.event_id && Boolean\(order\.vendor_profile_id\) && !isBookingFee && Boolean\(order\.service_key\?\.startsWith\('vendor_'\)\);/);
  // Paying for the shop is the database's answer, asked only for a bill of somebody else.
  assert.match(lib, /!someoneElses \? Promise\.resolve\(false\) : isBookingFee \? paysThisFeeForTheShop\(supabase, order\.order_id\) : isShopBill \? paysThisBillForTheShop\(supabase, order\.order_id\) : Promise\.resolve\(false\)/);
});

test('one bill, one payment is asked wherever a shop’s bill can be paid', () => {
  for (const f of ['app/pay/[reference]/actions.ts', 'app/pay/[reference]/maya-start.ts', 'app/pay/[reference]/page.tsx'])
    assert.match(read(f), /payable\.isBookingFee \|\| payable\.isShopBill \? await readFeeBillInHand\(/, f);
  assert.match(read('lib/maya-checkout.server.ts'), /if \(payable\.isBookingFee \|\| payable\.isShopBill\) \{/);
});

test('the receipt of a shop’s bill carries the shop’s name', () => {
  const approve = read('app/admin/payments/approve-payment.server.ts');
  assert.match(approve, /const shopName = order\.event_id \|\| !order\.service_key\?\.startsWith\('vendor_'\) \? null :/);
  assert.match(approve, /issued_to_name: shopName \?\? buyer\?\.display_name \?\? guestReceiptFallback,/);
});
