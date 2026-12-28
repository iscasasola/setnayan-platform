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
import { partOfAnAskWords, readAskedPackages, readBookedPackages } from './booked-packages';
import { wantsToBookWords } from './client-words';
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
    for (const step of ['select', 'eq', 'not', 'in']) q[step] = () => q;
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

test('the Suppliers page reads the packages only for a host or somebody the host gave a seat', () => {
  const page = code('page.tsx');
  assert.match(page, /viewer\.hostsEvent \? readBookedPackages\(/);
  assert.match(page, /viewer\.hostsEvent \? readAskedPackages\(/);
  assert.ok(page.indexOf('const viewer = await viewerRead;') < page.indexOf('readBookedPackages(createAdminClient()'));
});

test('both places draw one plain link, and the supplier page keeps it to a host', () => {
  assert.match(code('_components', 'booked-row.tsx'), /row\.packageBookingId \? \( <Link href=\{routes\.dashboard\.vendors\.packages\.detail\(eventId, row\.packageBookingId\)\}/);
  assert.match(code('[vendorId]', 'workspace', 'page.tsx'), /isHost && packageBooked && ev\.event_vendor_package_id \? \( <Link href=\{routes\.dashboard\.vendors\.packages\.detail\(/);
});

test('a line of a booked package offers no Cancel; one that holds a payment keeps the report', () => {
  const keys = (inPackage: boolean, moneyMoved = false) => rowWith('b1', { inPackage, moneyMoved })?.verbs.map((v) => v.key) ?? [];
  assert.ok(!keys(true).includes('cancel') && !keys(true).includes('dispute'));
  assert.ok(keys(true, true).includes('dispute'));
  assert.ok(keys(false).includes('cancel'));
  // The rule: a line of a package never offers it, and both the button and the reason in its place hang on that rule.
  const page = code('[vendorId]', 'workspace', 'page.tsx');
  assert.match(page, /const offersCancel = [^;]*ev\.status === 'contracted' && !reads && !inPackage;/);
  assert.match(page, /const cancelStands = offersCancel \? await whyBookingNotTakenBack\([^;]*\) : null;/);
  assert.match(page, /if \(cancelStands\) \{[^<]*<CancelRefusalNote/);
  assert.match(page, /if \(offersCancel\) \{ return \( <CancelBookingButton/);
  assert.equal(page.split('<CancelBookingButton').length, 2, 'one button, under the rule');
});

test('every way of taking a line off asks the shared question before it writes, and a release gives back a day it had set', () => {
  const actions = code('actions.ts');
  const writes = { deleteVendor: '.delete()', cancelBookingAsHost: '.delete()', revertVendorToConsidering: "status: 'considering'", finalizeVendor: "status: 'considering'" };
  for (const [name, write] of Object.entries(writes)) {
    const body = actions.slice(actions.indexOf(`export async function ${name}(`));
    const asked = body.indexOf('whyBookingNotTakenBack(');
    assert.ok(asked > 0 && asked < body.indexOf(write), name);
  }
  assert.match(code('_components', 'cancel-refusal-note.tsx'), /refusal\.way === 'package' && refusal\.packageBookingId \? \( <Link href=\{routes\.dashboard\.vendors\.packages\.detail\(eventId, refusal\.packageBookingId\)\}/);
  assert.match(code('_components', 'accordion-lock.tsx'), /<CancelRefusalNote eventId=\{eventId\} vendorId=\{state\.held\.vendorId\} refusal=\{state\.held\.refusal\} \/>/, 'Switch says it before its question');
  const release = code('packages', 'actions.ts');
  assert.ok(release.indexOf('releaseForcedDate(supabase') > release.indexOf("rpc('release_package'"));
});

// ── WHILE THE SHOP HAS NOT ANSWERED ─────────────────────────────────────────
const later = new Date(Date.now() + 86_400_000).toISOString();
const line = (vendor_id: string, more: Record<string, unknown> = {}) => ({
  vendor_id, marketplace_vendor_id: 's1', package_role: 'covered', lock_request_state: null, lock_request_expires_at: null, event_vendor_package_id: 'b1', ...more,
});
const ASK = { booking_id: 'b1', package_id: 'p1', customizations_json: {}, total_locked_centavos: 8_000_000, live: { package_name: 'Garden table' } };
const asked = (main: Record<string, unknown>, packages: Answer = { data: [ASK], error: null }) =>
  readAskedPackages(
    session({ event_vendors: { data: [line('main', { package_role: 'anchor', ...main }), line('flowers')], error: null }, event_vendor_packages: packages }),
    { eventId: 'e1' },
  );

test('every row of a package that was asked for knows the package, its total and the shop', async () => {
  const read = await asked({ lock_request_state: 'pending', lock_request_expires_at: later });
  assert.deepEqual([...read.keys()], ['main', 'flowers']);
  assert.deepEqual(read.get('flowers'), { bookingId: 'b1', name: 'Garden table', totalPhp: 80_000, shopId: 's1' });
});

test('an ask that was answered or ran out, and a refused read, name no package', async () => {
  assert.equal((await asked({ lock_request_state: 'agreed', lock_request_expires_at: later })).size, 0);
  assert.equal((await asked({ lock_request_state: 'pending', lock_request_expires_at: '2026-01-01T00:00:00Z' })).size, 0);
  assert.equal((await asked({ lock_request_state: 'pending', lock_request_expires_at: later }, { data: null, error: { message: 'refused' } })).size, 0);
  assert.equal((await readAskedPackages(session({}), { vendorIds: [] })).size, 0);
});

test('a quote is not asked for a part of it: the press is refused before anything is sent', () => {
  const action = code('_actions', 'contact-shortlist-vendor.ts');
  const list = action.slice(action.indexOf('export async function contactShortlistVendor'), action.indexOf('export async function contactVendorProfile'));
  const shop = action.slice(action.indexOf('export async function contactVendorProfile'));
  assert.match(list, /if \(asked\) return \{ status: 'error', message: partOfAnAskWords\(asked\.name\) \};/);
  assert.ok(list.indexOf('partOfAnAskWords(') < list.indexOf('startServiceInquiry('));
  assert.match(shop, /if \(input\.askAgain\) return \{ status: 'error', message: partOfAnAskWords\(asked\.name\) \}; return openQuietly\(/);
  assert.ok(shop.indexOf('partOfAnAskWords(') < shop.indexOf('startServiceInquiry('));
  assert.match(code('_components', 'my-list.tsx'), /if \(res\.status === 'error'\) why\.add\(res\.message\);/);
  assert.equal(partOfAnAskWords('Garden table'), 'You already asked to book Garden table, and this is part of it. Wait for their answer first.');
});

test('the shop reads the package by its name, with the same words in its notice and on its Today card', () => {
  assert.equal(wantsToBookWords('Ana & Leo', 'Garden table'), 'Ana & Leo want to book your Garden table');
  assert.equal(wantsToBookWords('Debut 18', null), 'Debut 18 wants to book you');
  const card = stripComments(readFileSync(join(process.cwd(), 'app', 'vendor-dashboard', '_components', 'overview-sections.tsx'), 'utf8'));
  assert.match(card, /const asks = wantsToBookWords\(card\.coupleName, asked\?\.name \?\? null\);/);
  assert.match(card, /`Total \$\{formatPhp\(asked\.totalPhp\)\}`/);
  assert.match(code('packages', 'actions.ts'), /title: wantsToBookWords\(who, pkg\.package_name\),/);
});
