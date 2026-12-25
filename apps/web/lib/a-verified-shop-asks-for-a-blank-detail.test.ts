/**
 * a-verified-shop-asks-for-a-blank-detail.test.ts — a verified shop's missing detail is asked for, never typed into a
 * box that cannot save.
 *
 * 25 Dec 2026, shop walk at 360 px: a verified shop with no owner name, year, phone or logo drew ordinary boxes for
 * them. The typing was refused ("these details are locked") and the box came back empty, so "3 left" could never go
 * down. The rule about WHICH details are locked is unchanged; only the row now matches it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripComments } from '@/lib/strip-comments';
import { ADMIN_SET_UP_ROW_FIELD, identityLockOf, identityLockRefusal, rowAsks } from '@/lib/vendor-corrections';
import { parseInBusinessSince } from '@/lib/in-business-since';

const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
const ROWS = ['logo', 'business_name', 'business_owner_name', 'maps_pin', 'contact_phone', 'contact_email', 'in_business_since_year'];

test('every row the server refuses on a verified shop asks, blank or filled', () => {
  const lock = identityLockOf({ public_visibility: 'verified' });
  const asks = { requestOnly: lock.requestOnly, pending: [] as string[] };
  for (const key of ROWS) {
    assert.ok(identityLockRefusal(lock, key), `${key} is not refused — this test is about nothing`);
    assert.equal(rowAsks(key, false, asks), 'ask', `a blank ${key} is a box that cannot save`);
    assert.equal(rowAsks(key, true, asks), 'ask', `a filled ${key} is a box that cannot save`);
  }
  assert.equal(rowAsks('contact_phone', false, { ...asks, pending: ['contact_phone'] }), 'pending');
});

test('a shop that is not verified still types into every box', () => {
  const lock = identityLockOf({ public_visibility: 'coming_soon' });
  for (const key of ROWS) assert.equal(rowAsks(key, false, { requestOnly: lock.requestOnly, pending: [] }), null, key);
});

test('the ask is filed under the detail the row shows', () => {
  assert.deepEqual(Object.keys(ADMIN_SET_UP_ROW_FIELD).sort(), [...ROWS].sort());
});

test('a start year is one a shop can have started in', () => {
  assert.equal(parseInBusinessSince('2099', 2026), null);
  assert.equal(parseInBusinessSince('2026', 2026), 2026);
  const actions = src('app/vendor-dashboard/actions.ts');
  assert.equal([...actions.matchAll(/parseInBusinessSince\(\w+, new Date\(\)\.getFullYear\(\)\)/g)].length, 2, 'the save and the ask no longer share the range');
  assert.doesNotMatch(actions, /y > 2100/);
});
