/**
 * a-booked-package-has-its-door.test.ts — a package's own page can be opened again after the day it was booked.
 *
 * "See the package" is on the supplier's row in Suppliers and on the supplier's page, for a host and a package that is
 * booked now. Anybody else would meet "not found" there, so nobody else is offered it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PACKAGE_LINE_WORDS, readBookedPackages, whyPackageLineStays } from './booked-packages';
import { bookedView, type BookedFacts } from './booked-rows';
import { buildBudgetList } from './budget-page-view';
import { computeEventMoney } from './budget-truth';
import { routes } from './routes';
import { stripComments } from './strip-comments';
import { teamRows } from './your-team-rows';

const E = '00000000-0000-4000-8000-000000000000';
const NOW = new Date('2026-10-01T04:00:00Z');
const VENDORS = join(process.cwd(), 'app', 'dashboard', '[eventId]', 'vendors');
const code = (...p: string[]) => stripComments(readFileSync(join(VENDORS, ...p), 'utf8')).replace(/\s+/g, ' ');

const rowWith = (packageBookingId?: string | null, more: Partial<BookedFacts> = {}) => {
  const fact: BookedFacts = { vendorId: 'v1', groupId: null, own: false, shopId: 's1', pricePhp: 90_000, threadId: null, moneyMoved: false, lockRequestExpiresAt: null, packageBookingId, ...more };
  const rows = teamRows(
    [{ vendorId: 'v1', name: 'Lantern Table', service: 'Catering', logoUrl: null, status: 'contracted', lockRequestState: null, lockRequestExpiresAt: null, inBuild: false, lockGroupId: null, lockBlocked: null, inquiryStatus: null, threadId: null, pricePhp: 90_000, depositStep: 'due', reviewStatus: null, quoteWaitingOnCouple: false }],
    { eventId: E, lockHandshakeEnabled: true, now: NOW },
  );
  const money = buildBudgetList(
    computeEventMoney({ targetCentavos: 0, vendors: [], lineItems: [], payments: [], orders: [], costs: [], pricing: new Map(), packageLockedCentavos: new Map(), benchmarks: [], now: NOW }),
  ).suppliers;
  return bookedView({ rows, facts: [fact], money, now: NOW }).booked[0];
};

test('the row keeps the package it was booked with, and a supplier booked on their own has none', () => {
  assert.equal(rowWith('b1')?.packageBookingId, 'b1');
  assert.equal(rowWith(null)?.packageBookingId, null);
  assert.equal(rowWith()?.packageBookingId, null);
});

test('the door is the package page', () => {
  assert.equal(routes.dashboard.vendors.packages.detail('e1', 'b1'), '/dashboard/e1/vendors/packages/b1');
});

type Answer = { data: unknown[] | null; error: { message: string } | null };
/** A session that answers each table once, whatever is asked of it. */
const session = (tables: Record<string, Answer>) => {
  const from = (table: string) => {
    const q: Record<string, unknown> = { then: (ok: (a: Answer) => unknown) => Promise.resolve(tables[table]!).then(ok) };
    for (const step of ['select', 'eq', 'not', 'maybeSingle']) q[step] = () => q;
    return q;
  };
  return { from } as unknown as Parameters<typeof readBookedPackages>[0];
};
const LINKS: Answer = { data: [{ vendor_id: 'v1', event_vendor_package_id: 'b1' }, { vendor_id: 'v2', event_vendor_package_id: 'let-go' }], error: null };

test('only a package that is booked now is opened from a row; one that was let go is not', async () => {
  const read = await readBookedPackages(session({ event_vendor_packages: { data: [{ booking_id: 'b1' }], error: null }, event_vendors: LINKS }), 'e1');
  assert.deepEqual([...read], [['v1', 'b1']]);
});

test('a refused read draws no link, whichever of the two was refused', async () => {
  const no: Answer = { data: null, error: { message: 'refused' } };
  assert.equal((await readBookedPackages(session({ event_vendor_packages: no, event_vendors: LINKS }), 'e1')).size, 0);
  assert.equal((await readBookedPackages(session({ event_vendor_packages: { data: [{ booking_id: 'b1' }], error: null }, event_vendors: no }), 'e1')).size, 0);
});

test('a supplier booked again on their own, after their package was let go, is no longer asked about as its line', () => {
  const page = code('[vendorId]', 'workspace', 'page.tsx');
  assert.match(page, /let inPackage = Boolean\(ev\.event_vendor_package_id\);/);
  assert.match(page, /if \(booking\?\.status === 'released'\) inPackage = false;/);
  assert.match(page, /const hasWayBack = isHost && moneyMoved && .{0,120}Boolean\(shopId\) && !inPackage;/);
});

test('the Suppliers page gives the door to a host only', () => {
  assert.match(code('page.tsx'), /packageBookingId: viewer\.isCouple \? \(bookedPackages\.get\(row\.vendor_id\) \?\? null\) : null, inPackage: bookedPackages\.has\(row\.vendor_id\)/);
});

test('both places draw one plain link, and the supplier page keeps it to a host', () => {
  assert.match(code('_components', 'booked-row.tsx'), /row\.packageBookingId \? \( <Link href=\{routes\.dashboard\.vendors\.packages\.detail\(eventId, row\.packageBookingId\)\}/);
  assert.match(code('[vendorId]', 'workspace', 'page.tsx'), /isHost && packageBooked && ev\.event_vendor_package_id \? \( <Link href=\{routes\.dashboard\.vendors\.packages\.detail\(/);
});

const PACKAGE = { data: { status: 'locked' } as unknown as unknown[], error: null };
const row = (link: string | null) => ({ data: { event_vendor_package_id: link } as unknown as unknown[], error: null });
const NONE: Answer = { data: null, error: null };

test('a line of a booked package is answered for in words, by who is asking', async () => {
  const why = (mine: Answer, stands: Answer, link: string | null = 'b1') =>
    whyPackageLineStays(session({ event_vendors: row(link), event_vendor_packages: mine }), session({ event_vendor_packages: stands }), 'e1', 'v1');
  assert.equal(await why(PACKAGE, PACKAGE), PACKAGE_LINE_WORDS.host);
  assert.equal(await why(NONE, PACKAGE), PACKAGE_LINE_WORDS.helper, 'somebody who cannot open the package is sent there');
  assert.equal(await why(NONE, { data: null, error: { message: 'refused' } }), PACKAGE_LINE_WORDS.unread);
  for (const status of ['released', 'considering']) assert.equal(await why(PACKAGE, { data: { status } as unknown as unknown[], error: null }), null, status);
  assert.equal(await why(NONE, NONE, null), null, 'a supplier booked on their own');
});

test('a line of a booked package offers no Cancel; one that holds a payment keeps the report', () => {
  const keys = (inPackage: boolean, moneyMoved = false) => rowWith('b1', { inPackage, moneyMoved })?.verbs.map((v) => v.key) ?? [];
  assert.ok(!keys(true).includes('cancel') && !keys(true).includes('dispute'));
  assert.ok(keys(true, true).includes('dispute'));
  assert.ok(keys(false).includes('cancel'));
  assert.match(code('[vendorId]', 'workspace', 'page.tsx'), /ev\.status === 'contracted' && !reads && !inPackage\)/);
});

test('both ways of taking a supplier off ask before they write, and a release gives back a day it had set', () => {
  const actions = code('actions.ts');
  for (const name of ['deleteVendor', 'cancelBookingAsHost']) {
    const body = actions.slice(actions.indexOf(`export async function ${name}(`));
    const asked = body.indexOf('whyPackageLineStays(');
    assert.ok(asked > 0 && asked < body.indexOf('.delete()'), name);
  }
  const release = code('packages', 'actions.ts');
  assert.ok(release.indexOf('releaseForcedDate(supabase') > release.indexOf("rpc('release_package'"));
});
