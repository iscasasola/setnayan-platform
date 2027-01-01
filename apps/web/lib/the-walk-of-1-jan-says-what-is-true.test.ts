/**
 * 🚶 THE HOSTS' WALK OF 1 JAN 2027, its untrue lines: a debut with a band and a planner added by hand, and one shop.
 * (The date's own words are run in `help-me-choose.test.ts`.)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const code = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));
const D = 'app/dashboard/[eventId]';

test('the date sheet is told which booked suppliers have a shop, and counts only calendars that were read', () => {
  const src = code(`${D}/vendors/_actions/fact-sheet.ts`);
  assert.match(src, /const bookedShops = bookedRows\.filter\(\(v\) => v\.marketplace_vendor_id\)/);
  assert.match(src, /const shops = vendors\.filter\(\(v\) => v\.marketplace_vendor_id && priced\.has\(v\.vendor_id\)\)\.length;\s*help = \{ month, days, pricedCount: shops,/);
});

test('paid with no price typed is never "overpaid", and the head says no price is set', () => {
  const card = code(`${D}/_components/vendor-itemization-card.tsx`);
  assert.match(card, /const noPriceTyped =\s*!noAgreedTotal && lineItemsMeasured && vendor\.marketplace_vendor_id === null && !vendor\.event_vendor_package_id && vendor\.total_cost_php == null && itemizedTotal === 0/, 'a price of ₱0 is a price');
  assert.match(card, /balance\.state === 'overpaid' && !noPriceTyped\s*\? 'Overpaid by'/);
  assert.match(code(`${D}/vendors/[vendorId]/workspace/page.tsx`), /ev\.total_cost_php == null && vendorBudgetSummary\.itemizedTotal === 0[\s\S]{0,80}\? 'No price set yet'/);
});

test('a supplier without a shop has no Message and no door to the page one is on', () => {
  assert.match(code(`${D}/_components/vendor-itemization-card.tsx`), /const reachLinks = variant === 'embed' && !vendor\.marketplace_vendor_id \? null :/);
});

test('no picture is claimed for a payment that may have none', () => {
  assert.doesNotMatch(code(`${D}/vendors/[vendorId]/workspace/_components/wrong-picture.tsx`), /rong'? ?\}? picture/);
});

test('a stand-in address is never shown as a host’s name', () => {
  assert.match(code(`${D}/_components/event-dashboard.tsx`), /isPlaceholderEmail\(usersById\[id\]\?\.email\) \? 'No account yet'/);
});

test('the open chat re-reads once when the shop answers, and accepting a quote is not called a choice made', () => {
  const stream = code('app/_components/chat-message-stream.tsx');
  assert.match(stream, /moneyHidden \|\| waitsForAnswer/);
  assert.match(stream, /if \(waitsForAnswer && \(payload\.new as \{ inquiry_status\?: string \}\)\.inquiry_status !== 'pending'\) router\.refresh\(\);/);
  assert.match(code(`${D}/messages/[threadId]/page.tsx`), /waitsForAnswer=\{thread\.inquiry_status === 'pending'\}/);
  assert.doesNotMatch(code('app/proposals/[publicId]/page.tsx'), /going with this/);
});
