/**
 * GUARD — SHOP › BUSINESS AND SHOP › PROMOTE ARE THE FIVE-TAB DRAWING (owner 1 Dec 2026; specs
 * `prototypes/supplier_five_tabs_2026-12-01/index.html` @ bd61aa71, frames `shop-business` and `shop-promote`).
 *
 *   1. Business: the carousel, then Booked · Portfolio · Track record. Booked and Portfolio are facts (no chevron);
 *      each number comes from its ONE reader — the funnel (`fetchVendorFunnelTotalsResult`) and the photo-view ledger
 *      (`readPhotoViewDays` → `topPhotos`, shared with the Toolkit graph). A refused read says "Couldn’t read".
 *   2. Promote: three rows, My QRs · Prints · Gifts, each raising its SHIPPED section in the one full screen; every old
 *      `#my-qrs` · `#prints` · `#gifts` link and `?print=` still lands.
 *
 * Sabotage: count photo rows in the page (1 red) · a fourth Promote row (2 red) · drop the hash landing (2 red).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { bookedLine, portfolioLine, manilaMonthStartIso, BUSINESS_ROW_UNREAD } from '@/lib/shop-business-rows';

const WEB = join(import.meta.dirname, '../../..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · Business draws Booked · Portfolio · Track record, after the carousel, from the one readers', () => {
  const page = read('app/vendor-dashboard/shop/business/page.tsx');
  const at = ['<OneAnalyticsSection', 'data="business-booked"', 'data="business-portfolio"', 'data="business-track-record"'].map((k) => page.indexOf(k));
  assert.ok(at.every((n) => n > 0), `a drawn Business part is missing: ${at.join(',')}`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b), 'the Business rows are not in the drawn order');
  assert.match(page, /title="Booked this month" line=\{bookedLine\(rows\.bookedThisMonth\)\} \/>/, 'Booked became a door, or lost its reader');
  assert.match(page, /title="Portfolio" line=\{portfolioLine\(rows\.photosOpenedThisWeek\)\} \/>/, 'Portfolio became a door, or lost its reader');
  assert.doesNotMatch(page, /vendor_portfolio_photo_view|event_vendors|from\('/, 'the page counts rows itself — a second reader');

  const server = read('lib/shop-business-rows.server.ts');
  assert.match(server, /fetchVendorFunnelTotalsResult\(admin, vendorProfileId, manilaMonthStartIso\(today\)\)/);
  assert.match(server, /readPhotoViewDays\(admin, vendorProfileId, weekFrom\)/);
  assert.match(server, /topPhotos\(views, pageKeys, weekFrom\)\.total/);
  assert.match(read('lib/vendor-store-graphs.server.ts'), /const clean = await readPhotoViewDays\(admin, vendorProfileId, since12\);/, 'the Toolkit graph reads the ledger a second way');

  assert.equal(bookedLine(null), BUSINESS_ROW_UNREAD);
  assert.equal(portfolioLine(null), BUSINESS_ROW_UNREAD);
  // 15 Dec 2026: the row names its own window (since the 1st), apart from the carousel's Booked card (last 30 days).
  assert.equal(bookedLine(0), '0 events since the 1st');
  assert.equal(bookedLine(1), '1 event since the 1st');
  assert.equal(portfolioLine(8), '8 photos opened this week');
  assert.equal(manilaMonthStartIso('2026-12-17'), '2026-12-01T00:00:00+08:00');
});

test('2 · Promote is the drawn 3-row list; each row raises its shipped section; old links still land', () => {
  const rows = read('app/vendor-dashboard/shop/promote/_components/promote-rows.tsx');
  const drawn = [...rows.matchAll(/\{ key: '(\w+)', icon: (\w+), title: '([^']+)'/g)].map((m) => [m[1], m[2], m[3]]);
  assert.deepEqual(drawn, [
    ['qrs', 'QrCode', 'My QRs'],
    ['prints', 'Printer', 'Prints'],
    ['gifts', 'Gift', 'Gifts'],
  ]);
  assert.match(rows, /<RiseScreen title=\{cur\.title\}[\s\S]{0,900}<div [^\n]*data-promote-screen=\{cur\.key\}>\s*\{body\[cur\.key\]\}/, 'a row does not raise its section in the one full screen');
  assert.match(rows, /\{ qrs: 'my-qrs', prints: 'prints', gifts: 'gifts' \}/, 'an old #anchor no longer opens its row');
  assert.match(rows, /const asked = promoteRowOfHash\(window\.location\.hash\);/);

  const body = read('app/vendor-dashboard/shop/promote/_components/promote-body.tsx');
  assert.match(body, /<PromoteRows qrs=\{qrsNode\} prints=\{printsNode\} gifts=\{giftsNode \?\? <GiftsUnread \/>\} open=\{printAsk \? 'prints' : null\} \/>/);
  assert.match(body, /<MyQrsList canShare=\{canShare\}/, 'My QRs is not the shipped list');
  assert.match(body, /<ShopPrintsSection\b/, 'Prints is not the shipped section');
  assert.match(body, /<ShopGiftsSection data=\{gifts\} \/>/, 'Gifts is not the shipped section');
});
