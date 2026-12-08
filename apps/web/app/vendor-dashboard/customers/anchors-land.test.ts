import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { BOOKINGS_ANCHOR, CALENDAR_ANCHOR } from './anchors';
import { legacyRedirectTarget } from '@/lib/legacy-redirects';

/**
 * S43 · 3 — a link that names Bookings or the calendar lands on it.
 *
 * `/vendor-dashboard/bookings` and `/vendor-dashboard/calendar` redirect into
 * the My Customers hub. With no fragment the hub opened at the top (the roster),
 * so "Bookings" and "View on calendar" both looked like they went nowhere.
 */

const read = (rel: string) =>
  stripComments(readFileSync(join(process.cwd(), 'app/vendor-dashboard', rel), 'utf8'));

const HUB = read('customers/page.tsx');
// Build 2 #43a: the month (and its `#calendar`) is mounted by the one screen's `CustomersPin` — part of the hub.
const HUB_AND_PIN = HUB + read('customers/_components/customers-pin.tsx');

test('each anchor is rendered exactly once on the hub', () => {
  assert.ok(HUB.length > 5000, 'read the real hub (an empty read is a green lie)');
  for (const anchor of [BOOKINGS_ANCHOR, CALENDAR_ANCHOR]) {
    assert.match(anchor, /^#[a-z]+$/);
    const id = anchor.slice(1);
    const n = [...HUB_AND_PIN.matchAll(new RegExp(`\\bid="${id}"`, 'g'))].length;
    assert.equal(n, 1, `customers/page.tsx (+ its CustomersPin) must render id="${id}" once — found ${n}`);
  }
});

test('the calendar anchor wraps the month grid, not some other block', () => {
  // Build 2 #43a: the month heads the ONE Clients screen and `CustomersPin` mounts it — the anchor sits on it there.
  const PIN = read('customers/_components/customers-pin.tsx');
  assert.equal((HUB.match(/id="calendar"/g) ?? []).length, 0, 'a second #calendar on the page — the anchor must name one block');
  const at = PIN.indexOf('id="calendar"');
  const grid = PIN.indexOf('<CustomersCalendar', at);
  const HUB_ = PIN;
  assert.ok(at > 0 && grid > at, 'id="calendar" is not ahead of <CustomersCalendar>');
  assert.equal(HUB_.slice(at, grid).includes('</div>'), false, 'the calendar anchor closes before the grid');
});

test('the old bookings address always lands on the Bookings list', () => {
  // A row of the one redirect list since consolidation Phase 3 (8 Dec 2026), not a stub page.
  for (const search of ['', '?thread=x', '?tab=other&seg=other']) {
    const to = legacyRedirectTarget('/vendor-dashboard/bookings', search) ?? '';
    assert.ok(to.startsWith('/vendor-dashboard/customers?tab=bookings&seg=money'), `the old Bookings address left Money › Bookings: ${to}`);
    assert.ok(to.endsWith(BOOKINGS_ANCHOR), `the forward drops the anchor: ${to}`);
  }
});

test('a bare calendar link lands on the grid; a link with params keeps landing on the tools', () => {
  // 🔁 S10 (27 Nov walk): `/calendar` is a middleware forward now (`lib/legacy-redirects.ts`), not a page.
  assert.equal(legacyRedirectTarget('/vendor-dashboard/calendar'), `/vendor-dashboard/customers?tab=calendar${CALENDAR_ANCHOR}`);
  assert.equal(legacyRedirectTarget('/vendor-dashboard/calendar', '?m=2026-12'), '/vendor-dashboard/customers?tab=calendar&m=2026-12');
});
