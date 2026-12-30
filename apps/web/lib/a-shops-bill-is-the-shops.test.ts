/** A bill of the shop itself: who the page says pays for whom, and whose name its receipt carries. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { vendorSubscriptionServiceKey } from './vendor-subscription-service-key';
import { seatServiceKey } from './vendor-seats';
import { branchServiceKey } from './vendor-branches';
import { COUNT_ADDON_SERVICE_KEY_PREFIXES } from './vendor-ultra-addons';
import { MAKER_PERIODS, MAKER_STORE_TOOLS, PAID_STORE_TOOLS, STORE_TOOL_SKUS, makerSku, storeToolSku } from './supplier-store';
import { VENDOR_3D_BOOTH_SKU_CODE } from './vendor-3d-booth-pricing';
import { VENDOR_AI_ADDON_SKU_CODE } from './vendor-addon-pricing';
import { VENDOR_AI_ADVANCED_SKU_CODE } from './vendor-ai-level';
import { VENDOR_PHOTO_CHALLENGE_SKU_CODE } from './vendor-photo-challenge';
import { SPECIALIZED_TOOLS_SKU_CODES } from './specialized-tools-access';
import { SHOP_GIFT_CART_CODE, shopGiftServiceKey } from './shop-gifts';
import { VENDOR_PAPIC_PORTFOLIO_PACK_SKU_CODE, shopPapicPackServiceKey } from './vendor-papic-credits';
import { VENDOR_PAYS_SETNAYAN_PREFIXES, VENDOR_PAYS_SETNAYAN_SKUS } from './vendor-pays-setnayan';

/** Each writes a shop's own bill under a key of the test above (the last one is only the helper's own example). */
const DOORS = [
  'app/vendor-dashboard/branches/actions.ts',
  'app/vendor-dashboard/on-the-day/live/[eventId]/papic/portfolio-pack-actions.ts',
  'app/vendor-dashboard/shop/store/store-actions.ts',
  'app/vendor-dashboard/subscription/actions.ts',
  'app/vendor-dashboard/subscription/ai-addon-actions.ts',
  'app/vendor-dashboard/subscription/booth-addon-actions.ts',
  'app/vendor-dashboard/subscription/photo-challenge-actions.ts',
  'app/vendor-dashboard/subscription/specialized-tools-purchase.ts',
  'app/vendor-dashboard/subscription/ultra-addon-actions.ts',
  'app/vendor-dashboard/team/actions.ts',
  'lib/iap/fulfil.server.ts',
  'lib/maker-renewals.server.ts',
  'lib/order-mint-identity.ts',
];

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

/** Every key the app writes on a shop's own bill, from the app's own constants. The database opens the ones named `vendor_…`. */
test('everything a shop buys for itself is keyed vendor_…, as the database’s rule asks', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const keys: Record<string, readonly string[]> = {
    plan: [vendorSubscriptionServiceKey(id)],
    seat: [seatServiceKey(id)],
    branch: [branchServiceKey(id)],
    'count add-ons': [...COUNT_ADDON_SERVICE_KEY_PREFIXES],
    'tools and makers': [...STORE_TOOL_SKUS, ...PAID_STORE_TOOLS.map(storeToolSku), ...MAKER_STORE_TOOLS.flatMap((k) => MAKER_PERIODS.map((p) => makerSku(k, p)))],
    booth: [VENDOR_3D_BOOTH_SKU_CODE],
    AI: [VENDOR_AI_ADDON_SKU_CODE, VENDOR_AI_ADVANCED_SKU_CODE],
    'photo challenge': [VENDOR_PHOTO_CHALLENGE_SKU_CODE],
    'specialized tools': [...SPECIALIZED_TOOLS_SKU_CODES],
    gifts: [shopGiftServiceKey(SHOP_GIFT_CART_CODE)],
    'portfolio pack': [shopPapicPackServiceKey('X'), VENDOR_PAPIC_PORTFOLIO_PACK_SKU_CODE],
    'the list of what shops pay us for': [...VENDOR_PAYS_SETNAYAN_SKUS, ...VENDOR_PAYS_SETNAYAN_PREFIXES],
  };
  for (const [what, all] of Object.entries(keys)) {
    assert.ok(all.length > 0, `${what}: no key`);
    for (const k of all) assert.ok(k.startsWith('vendor_'), `${what}: ${k} would stay closed to a Shop Manager`);
  }
  assert.match(read('../../supabase/migrations/20271417500461_a_shops_own_bill_opens_for_its_managers.sql'), /o\.service_key LIKE 'vendor\\_%'/);
});

test('and every file that writes such a bill is known here, so a new door cannot bring a key of its own unseen', () => {
  const files = execFileSync('git', ['grep', '-lE', 'eventId: null, vendorProfileId', '--', 'app', 'lib'], { encoding: 'utf8' })
    .split('\n')
    .filter((f) => f && !f.endsWith('.test.ts') && /orderRowFor\(/.test(read(f)));
  assert.deepEqual(files.sort(), DOORS.sort());
});
