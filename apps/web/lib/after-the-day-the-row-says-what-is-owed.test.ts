/**
 * 🗓 AFTER THE DAY, A BOOKING STILL UNPAID SAYS WHAT IS OWED (walk of a birthday three days past, 2 Jan 2027).
 * My list still said "Pay the reservation fee" for a supplier who had worked the day, and Home said nothing of the money.
 * The sum is the one money reader's. Before the day nothing changes, and the press opens the same page.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { buildMyList, LIST_WORDS, TO_PAY_UNREAD } from './my-list';
import type { ShortlistFolder, ShortlistVendor } from './shortlist-taxonomy';
import { stripComments } from './strip-comments';
import type { AfterSummary } from './after-summary';
import { FinishedEventSummary } from '../app/dashboard/[eventId]/_components/after/finished-event-summary';

(globalThis as { React?: typeof React }).React = React;
const code = (p: string) => stripComments(readFileSync(join(import.meta.dirname, '..', p), 'utf8'));
const v = (vendorId: string) => ({ vendorId, name: vendorId, status: 'locked', threadId: null, href: `/shop-${vendorId}`, photoUrl: null, planGroupId: 'cake', marketplaceVendorId: `mp-${vendorId}` }) as unknown as ShortlistVendor;
const folders = [{ folder: 'cake', label: 'Cakes', slug: 'cake', pickCount: 0, plannedCount: 0, hint: '', tiles: [{ tile: 'cake', label: 'Cakes', slug: 'cake', vendors: [v('fee'), v('rest')], exploreHref: '', category: 'cake', planned: false, hint: '' }] }] as unknown as ShortlistFolder[];
const PAY = '/pay-the-fee';
const rows = (owed?: ReadonlyMap<string, number | null>, sees = true) => {
  const list = buildMyList({
    eventId: 'ev1',
    folders,
    standings: {},
    payHrefByVendorId: sees ? { fee: PAY } : {},
    owedVendorIds: sees ? new Set(['fee', 'rest']) : undefined,
    ...(owed ? { owedAfterTheDayPhp: owed } : {}),
    starredVendorIds: new Set(),
  });
  const all = [...list.groups.flatMap((g) => g.rows), ...list.booked];
  return (id: string) => all.find((r) => r.vendorId === id)!;
};

test('after the day each unpaid booking says its own sum, and opens the same page', () => {
  const before = rows();
  assert.equal(before('fee').line, LIST_WORDS.toPay);
  assert.equal(before('rest').line, LIST_WORDS.stillToPay);
  const after = rows(new Map([['fee', 30_000], ['rest', 12_500]]));
  assert.equal(after('fee').line, '₱30,000 still to pay');
  assert.equal(after('rest').line, '₱12,500 still to pay');
  assert.equal(after('fee').href, PAY);
  assert.equal(after('rest').href, before('rest').href);
  assert.equal(after('fee').state, 'to_pay');
});

test('money that could not be read says so, never ₱0; who sees no money reads no amount', () => {
  const unread = rows(new Map([['fee', null], ['rest', null]]));
  assert.equal(unread('fee').line, TO_PAY_UNREAD);
  const nothing = rows(new Map([['fee', 0], ['rest', 0]]));
  assert.doesNotMatch(nothing('fee').line, /₱/);
  assert.equal(rows(undefined, false)('fee').line, LIST_WORDS.booked);
});

test('only once the day has closed, only for a host, from the one reader', () => {
  const page = code('app/dashboard/[eventId]/vendors/page.tsx');
  assert.match(page, /viewer\.isCouple && ev && theDayClosed\(eventClockOf\(ev\)\)\s*\? new Map\(vendors\.map\(\(v\) => \[v\.vendor_id, owedPhpOf\(toPay\.money, v\.vendor_id\)\] as const\)\)\s*: undefined/);
  assert.match(page, /style_preferences, timezone'/, 'the clock is asked without the venue’s zone');
  assert.match(code('app/dashboard/[eventId]/page.tsx'), /toPay=\{todayRaw\.money\.now\}/, 'Home asks another reader than Today');
});

test('Home’s Suppliers card adds the sum', () => {
  const summary: AfterSummary = { guests: 4, guestsAttending: 1, checkedIn: 0, suppliers: 2, services: 6, photos: 0, editorial: 'none', editorialMeasured: true };
  const draw = (toPay?: React.ComponentProps<typeof FinishedEventSummary>['toPay']) =>
    renderToStaticMarkup(React.createElement(FinishedEventSummary, { eventId: 'E', noun: 'event', dateLabel: 'December 30, 2026', slug: 's', summary, ...(toPay === undefined ? {} : { toPay }) }));
  assert.match(draw({ paid: 4_000, owing: 34_000 }), /data-after-to-pay="">₱34,000 still to pay</);
  assert.match(draw(null), new RegExp(TO_PAY_UNREAD));
  for (const none of [draw({ paid: 38_000, owing: 0 }), draw('hidden'), draw()]) assert.doesNotMatch(none, /to pay|₱/);
});
