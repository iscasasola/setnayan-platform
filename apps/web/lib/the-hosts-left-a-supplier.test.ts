/**
 * "WE LEFT THIS SUPPLIER": a supplier the hosts typed, with no shop here and a payment logged. What the app shows after a host
 * left them, and after they took that back. The steps themselves: tests/db/the-hosts-left-a-supplier-with-no-shop.db.test.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hostsLeft, withBookedByPayment } from './booked-by-payment';
import { cancelRefusalOf } from './booking-cancel-refusal';
import { leftLine, leftSaid, LEFT_WORDS } from './left-supplier';
import { buildMyList } from './my-list';
import type { ShortlistFolder } from './shortlist-taxonomy';
import { stripComments } from './strip-comments';

const row = { vendor_id: 'lake', status: 'considering', marketplace_vendor_id: null, manual_vendor_id: 'card', booking_ends: [{ state: 'ended_by_hosts' }], date_answers: [] };
const PAID = [{ vendor_id: 'lake' }];
type Seen = { status: string | null; hosts_left?: true; own_paid?: true };
const seen = (r: object): unknown[] => {
  const s = withBookedByPayment([r as typeof row], PAID)[0] as Seen;
  return [s.status, s.hosts_left, s.own_paid];
};

test('left: the payment books them nowhere; booked again by hand, joined, or taken back: not "left"', () => {
  assert.deepEqual(seen(row), ['considering', true, undefined]);
  assert.deepEqual(seen({ ...row, status: 'contracted' }), ['contracted', undefined, true]);
  assert.deepEqual(seen({ ...row, booking_ends: [{ state: 'taken_back' }] }), ['contracted', undefined, true]);
  assert.equal(hostsLeft({ ...row, marketplace_vendor_id: 'shop' }), false);
});

const list = (leftPaidPhp: ReadonlyMap<string, number | null> | undefined, link?: 'sent' | 'joined') =>
  buildMyList({
    eventId: 'e',
    folders: [{ tiles: [{ tile: 'venue', label: 'Venue', vendors: [{ vendorId: 'lake', name: 'Lake House', photoUrl: null, planGroupId: null, status: 'considering', threadId: null, href: '/x', marketplaceVendorId: null, lockRequestState: null }] }] }] as unknown as ShortlistFolder[],
    standings: {},
    payHrefByVendorId: {},
    starredVendorIds: new Set(),
    leftPaidPhp,
    ...(link ? { inviteStatusByVendorId: { lake: { key: link, line: 'Link made today', tone: 'warn' as const } } } : {}),
  }).groups[0]!.rows[0]!;

test('a link sent before they left is not said on the row; that they joined is', () => {
  const left = new Map([['lake', 10_000]]);
  assert.equal(list(left, 'sent').link, null);
  assert.ok(list(left, 'joined').link);
  assert.ok(list(undefined, 'sent').link);
});

test('the row: "You left · ₱10,000 paid", and no amount for somebody who doesn’t see payments', () => {
  const host = list(new Map([['lake', 10_000]]));
  assert.deepEqual([host.line, host.ownRecord, host.ownPaid], ['You left · ₱10,000 paid', null, undefined]);
  assert.match(host.href, /\/vendors\/lake\/workspace/, 'it opens where "We still have them" stands');
  assert.equal(list(new Map([['lake', null]])).line, 'You left');
  assert.notEqual(list(undefined).line, 'You left');
  assert.equal(leftLine(0), 'You left');
  const page = stripComments(readFileSync('app/dashboard/[eventId]/vendors/page.tsx', 'utf8'));
  assert.match(page, /v\.hosts_left\)\.map\(\(v\) => \[v\.vendor_id, paidPhpOf\(toPay\.money,/);
});

test('the words, before and after', () => {
  assert.equal(LEFT_WORDS.after('Lake House', 10_000), 'Lake House is no longer your supplier. The ₱10,000 you logged stays in your Budget, and nothing is left to pay.');
  assert.deepEqual(leftSaid('left', 'Lake House'), { ok: true, said: 'You left Lake House.' });
  assert.equal(LEFT_WORDS.undo, `If that was a mistake, press “${LEFT_WORDS.back}”.`);
  // Every answer the two functions can give has its own sentence, never a code.
  const sql = readFileSync('../../supabase/migrations/20271417500488_the_hosts_left_a_supplier_with_no_shop.sql', 'utf8');
  const answers = [...new Set([...sql.matchAll(/'result', '(\w+)'/g)].map((m) => m[1]!))];
  assert.ok(answers.length >= 9, answers.join(', '));
  for (const a of answers) {
    const { said } = leftSaid(a, 'X');
    assert.notEqual(said, leftSaid(undefined, 'X').said, a);
    assert.match(said, /^[^_]+\.$/, a);
  }
});

test('the page: both buttons are a host’s, and the plan is not drawn while they are left', () => {
  const page = stripComments(readFileSync('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx', 'utf8'));
  assert.match(page, /const mayLeave =\s*isHost && !shopId && !left && !inPackage/);
  assert.match(page, /\{left && isHost \? \(/);
  assert.match(page, /paidSoFarPhp > 0 && !left;/);
});

test('where a button refuses because of that payment, it names the way; once they are left it does not', () => {
  const at = (shop: string | null, does: 'remove' | 'undo' | 'release', ends: { state: string }[] = []) =>
    cancelRefusalOf([{ vendor_id: 'lake', marketplace_vendor_id: shop, status: 'contracted', booking_ends: ends, deposit_acknowledged_at: null, deposit_declined_at: null, deposit_recorded_at: null } as never], [{ vendor_id: 'lake', amount_php: 10_000 } as never], does)!.message;
  for (const does of ['remove', 'undo'] as const) assert.match(at(null, does), /open their page and press “We left this supplier”: the payment stays\.$/);
  const gone = cancelRefusalOf([{ vendor_id: 'lake', marketplace_vendor_id: null, status: 'considering', booking_ends: [{ state: 'ended_by_hosts' }], deposit_acknowledged_at: null, deposit_declined_at: null, deposit_recorded_at: null } as never], [{ vendor_id: 'lake', amount_php: 10_000 } as never], 'remove')!.message;
  assert.doesNotMatch(at(null, 'release') + at('shop', 'remove') + gone, /We left/);
});
