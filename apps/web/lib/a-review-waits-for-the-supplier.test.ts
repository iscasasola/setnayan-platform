/**
 * 🕰 A REVIEW WAITS FOR THE SUPPLIER — up to 30 days (owner, 20 Dec 2026, two days after the first wedding).
 * The couple's Suppliers page ran a sweep that flipped every booked supplier to "delivered" a day after the event
 * and sent "Their service is marked delivered" although no supplier had marked anything. The supplier's own
 * "Mark service complete" opens the review; the sweep is only the fallback, a month after the day.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PAGE = readFileSync(join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'vendors', 'page.tsx'), 'utf8');

test('the sweep falls back after 30 days, never the day after', () => {
  assert.match(PAGE, /const REVIEW_FALLBACK_DAYS = 30;/);
  assert.match(PAGE, /const cutoffIso = new Date\(Date\.now\(\) - REVIEW_FALLBACK_DAYS \* 24 \* 60 \* 60 \* 1000\)\.toISOString\(\);/);
  assert.doesNotMatch(PAGE, /Date\.now\(\) - 24 \* 60 \* 60 \* 1000\)\.toISOString\(\);\s*const \{ data: ripe/, 'the 24-hour flip is back');
});

test('the fallback never claims the supplier marked it delivered', () => {
  assert.doesNotMatch(PAGE, /Their service is marked delivered/);
  assert.match(PAGE, /It has been a month since your event\. Take a minute to leave a public review\./);
});
