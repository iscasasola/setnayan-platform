import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { packageBudgetLineItems } from './budget';
import { bookedPackage, bookedPackageItems, buildAgreedPackage, liveMatchesBooking, readAgreedPackage } from './package-agreed-copy';
import { buildPricingSnapshot, repriceAfterRemoval } from './package-pricing-snapshot';
import type { PackageCustomizationsStored, VendorPackageItemRow, VendorPackageWithItems } from './vendor-packages';

/** A booking keeps the package as agreed, and an older booking is never re-priced on a guess. */

const line = (id: string, words: string, worth: number, over: Partial<VendorPackageItemRow> = {}): VendorPackageItemRow => ({
  item_id: id,
  package_id: 'PKG',
  canonical_service: 'catering',
  service_description: words,
  is_default_included: true,
  is_required: false,
  replacement_value_centavos: worth,
  display_order: 0,
  created_at: '2026-01-01T00:00:00Z',
  parent_option_id: null,
  options: [],
  ...over,
});
const AT_LOCK: VendorPackageWithItems & { includes_setnayan_gift: boolean; gift_pack_code: string | null } = {
  package_id: 'PKG',
  vendor_profile_id: 'SHOP',
  package_name: 'Garden table',
  description: 'As agreed',
  total_price_centavos: 80_000_00,
  consumable_budget_centavos: 0,
  is_consumable_flexible: false,
  primary_canonical_service: 'catering',
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  includes_setnayan_gift: true,
  gift_pack_code: null,
  items: [line('table', 'Long table', 30_000_00), line('cake', 'Cake', 10_000_00)],
};
/** The shop saved it anew: other name, other price, every line with a new id. */
const NOW: VendorPackageWithItems = { ...AT_LOCK, package_name: 'Hall table', total_price_centavos: 60_000_00, items: [line('new-1', 'Buffet', 5_000_00), line('new-2', 'Cake', 9_000_00)] };
const snapshot = buildPricingSnapshot({ pkg: AT_LOCK, chosenOptionIds: [], extraHours: {}, paxCount: 0, creditEnabled: false });
const stored = (over: PackageCustomizationsStored = {}): PackageCustomizationsStored => ({ pricing_snapshot: snapshot, ...over });
const withCopy = (over: PackageCustomizationsStored = {}) => JSON.parse(JSON.stringify(stored({ agreed_package: buildAgreedPackage(AT_LOCK), ...over }))) as PackageCustomizationsStored;

const booking = (customizations_json: unknown) => ({ package_id: 'PKG', customizations_json });

test('a booking with its copy reads the copy: name, price, lines, values and gift', () => {
  const booked = bookedPackage(booking(withCopy()), { row: NOW, items: NOW.items })!;
  assert.equal(booked.package_name, 'Garden table');
  assert.equal(booked.description, 'As agreed');
  assert.equal(booked.total_price_centavos, 80_000_00);
  assert.deepEqual(booked.items.map((i) => [i.service_description, i.replacement_value_centavos]), [['Long table', 30_000_00], ['Cake', 10_000_00]]);
  assert.equal(readAgreedPackage(booking(withCopy()))!.package.includes_setnayan_gift, true);
  assert.equal(bookedPackage(booking(withCopy()), { row: null, items: null })!.package_name, 'Garden table', 'an offline package took the booking with it');
});

test('a booking made before the copy reads the live package, as it always did', () => {
  assert.equal(bookedPackage(booking(stored()), { row: NOW, items: NOW.items })!.package_name, 'Hall table');
  assert.deepEqual(bookedPackageItems(booking(null), NOW.items), NOW.items);
  assert.equal(bookedPackage(booking(stored()), { row: null, items: null }), null);
});

test('half a copy is no copy, and a package that makes none is not booked', () => {
  const broken = withCopy();
  (broken.agreed_package as { items: Array<Record<string, unknown>> }).items[1]!.replacement_value_centavos = 'much';
  assert.equal(readAgreedPackage(booking(broken)), null);
  assert.equal(readAgreedPackage({ package_id: 'OTHER', customizations_json: withCopy() }), null, 'a copy of another package was read');
  assert.equal(buildAgreedPackage({ ...AT_LOCK, package_name: '' }), null);
  assert.equal(readAgreedPackage(booking({ agreed_package: { version: 2 } })), null);
});

test('Budget lists the agreed lines, and a removed one stays out', () => {
  const cj = withCopy({ removed_item_ids: ['cake'] });
  const lines = packageBudgetLineItems({ items: bookedPackageItems(booking(cj), NOW.items), customizationsJson: cj, vendorBusinessName: 'Shop' });
  assert.deepEqual(lines.map((l) => [l.label, l.amount_php]), [['Long table', 30_000]]);
});

test('a removal is priced from the copy, whatever the shop did since', () => {
  const pkg = bookedPackage(booking(withCopy()), { row: NOW, items: NOW.items })!;
  const again = repriceAfterRemoval({ pkg, snapshot, removedItemIds: ['cake'], additions: [], catalogue: [], lockedTotalCentavos: 80_000_00 });
  assert.ok(again.ok && again.bookingTotalCentavos === 70_000_00);
});

test('without a copy, a removal waits when the live package is no longer the agreed one', () => {
  assert.equal(liveMatchesBooking(AT_LOCK, stored(), 80_000_00), true);
  assert.equal(liveMatchesBooking(AT_LOCK, stored({ removed_item_ids: ['cake'] }), 70_000_00), true);
  assert.equal(liveMatchesBooking(NOW, stored(), 80_000_00), false, 'a lower live price would lower the agreed one');
  assert.equal(liveMatchesBooking({ ...NOW, total_price_centavos: 80_000_00 }, stored({ removed_item_ids: ['cake'] }), 80_000_00), false, 'a removed line that is gone was guessed');
});

const code = (rel: string) => readFileSync(join(import.meta.dirname, '..', rel), 'utf8');

test('the lock writes the copy in the booking’s own insert, with the server’s access, after anything the browser sent', () => {
  const src = code('app/dashboard/[eventId]/vendors/packages/actions.ts');
  const lock = src.slice(src.indexOf('export async function lockPackage'), src.indexOf('export async function releasePackage'));
  const refuses = lock.indexOf('if (!agreedPackage)');
  const insert = lock.indexOf("status: handshakeAsk ? 'considering' : 'locked'");
  assert.ok(refuses > 0 && refuses < insert, 'a booking can be written without its copy');
  const spread = lock.indexOf('...customizations,');
  assert.ok(spread > 0 && spread < lock.indexOf('agreed_package: agreedPackage'), 'the browser’s copy can win');
  assert.match(lock, /await createMoneyWriterClient\(\)\s*\.from\('event_vendor_packages'\)\s*\.insert\(\{[\s\S]{0,300}customizations_json: persistedCustomizations/);
  const member = lock.indexOf("if (!membership) return { status: 'forbidden' }");
  assert.ok(member > 0 && member < insert, 'the server writes before the couple’s place on the event is proven');
});

test('every surface that shows a booking’s package reads it through the one function', () => {
  for (const rel of [
    'app/dashboard/[eventId]/vendors/packages/actions.ts',
    'app/dashboard/[eventId]/vendors/packages/[bookingId]/page.tsx',
    'app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx',
    'lib/budget.ts',
    'lib/print-set.server.ts',
  ]) {
    assert.match(code(rel), /bookedPackage(Items)?\((typedBooking|booking|b), /, `${rel} reads the live package`);
  }
});

test('a refused removal is said on the row, in the action’s own words', () => {
  const src = code('app/dashboard/[eventId]/vendors/packages/actions.ts');
  const removal = src.slice(src.indexOf('export async function removeItemFromPackage'));
  // Production replaces the words of a thrown server action, so these three are answers.
  for (const words of ['The supplier changed this package after you booked it', 'We couldn’t read this package, so nothing was removed', 'This booking was confirmed before prices were recorded']) {
    const at = removal.indexOf(words);
    assert.ok(at > 0, words);
    assert.match(removal.slice(at - 40, at), /return \{\s*error: '$/, `thrown, so the couple never reads it: ${words}`);
  }
  const row = code('app/dashboard/[eventId]/vendors/packages/[bookingId]/_components/package-item-swipe.tsx');
  assert.match(row, /setRefusal\(answer\.error\)/);
  assert.match(row, /role="alert"[\s\S]{0,120}\{refusal\}/);
});
