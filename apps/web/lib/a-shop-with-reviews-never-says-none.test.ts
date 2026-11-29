/**
 * ⭐ A SHOP WITH REVIEWS NEVER SAYS "NONE" (walkthrough 29 Nov, item 2). Today said 3 reviews; Shop › Analytics' part
 * stars said "Your first review lands here." (none of the three had part ratings) and Your page › Reviews said "No
 * reviews yet" (it counted only the TRUSTED reviews — booked through Setnayan — and called the rest none). The count is ONE read (`readShopReviewTotals`), worded in `lib/shop-review-totals.ts`,
 * and every "no reviews" sentence on those screens goes through it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { NO_REVIEWS_YET, REVIEWS_UNREAD, reviewsEmptyHereLine, shopHasNoReviews, shopReviewTotalsLine } from './shop-review-totals';

const WEB = join(__dirname, '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('item 2 · "none" only when couples AND guests are zero; a failed read is never none', () => {
  assert.equal(shopHasNoReviews({ hosts: 0, guests: 3 }), false);
  assert.equal(shopHasNoReviews(null), false);
  assert.equal(shopHasNoReviews({ hosts: 0, guests: 0 }), true);
  assert.equal(shopReviewTotalsLine({ hosts: 0, guests: 3 }), '3 reviews from guests');
  assert.equal(shopReviewTotalsLine({ hosts: 1, guests: 3 }), '1 review from couples · 3 reviews from guests');
  assert.equal(shopReviewTotalsLine({ hosts: 0, guests: 0 }), NO_REVIEWS_YET);
  assert.equal(shopReviewTotalsLine(null), REVIEWS_UNREAD);
  // SetnaProd, 29 Nov: three couples' reviews, none rated part by part — the part-stars card said "Your first review".
  assert.equal(reviewsEmptyHereLine({ hosts: 3, guests: 0 }, 'Your first review lands here.', 'none rated part by part yet'), '3 reviews from couples · none rated part by part yet');
  assert.equal(reviewsEmptyHereLine({ hosts: 0, guests: 0 }, 'Your first review lands here.', 'x'), 'Your first review lands here.');
  assert.equal(reviewsEmptyHereLine(null, 'Your first review lands here.', 'x'), 'Your first review lands here.');
});

test('item 2 · Shop › Analytics and Your page word "no reviews" through the one reader', () => {
  const graphs = code('app/vendor-dashboard/performance/_components/store-graphs.tsx');
  assert.doesNotMatch(graphs, /\?\s*'Your first review lands here\.'/, 'a bare "Your first review" denies the guests’ reviews');
  assert.equal((graphs.match(/reviewsEmptyHereLine\(g\.reviewTotals,/g) ?? []).length, 3, 'all three review cards word their empty through the one reader');
  assert.match(code('lib/vendor-store-graphs.server.ts'), /readShopReviewTotals\(session, admin, vendorProfileId\)/);
  // "What couples say" — no TRUSTED review is not no review (SetnaProd: 3 reviews, 0 trusted).
  const growing = code('app/vendor-dashboard/performance/_components/analytics-growing.tsx');
  assert.doesNotMatch(growing, /repEmpty \? 'Your first review lands here\.'/, 'the rating card calls three untrusted reviews "your first review"');
  assert.match(growing, /repEmpty \? reviewsEmptyHereLine\(reviewTotals,/);
  assert.match(code('app/vendor-dashboard/performance/_components/analytics-carousel.tsx'), /reviewTotals: props\.store\?\.\['30'\]\.reviewTotals/);

  const parts = code('app/vendor-dashboard/website/_components/page-parts.tsx');
  assert.doesNotMatch(parts, /:\s*'No reviews yet'/, 'the rating line hand-types "No reviews yet"');
  assert.doesNotMatch(parts, />No reviews yet\.</, 'the pin list hand-types "No reviews yet."');
  assert.match(parts, /shopReviewTotalsLine\(d\.reviewTotals\)/);
  assert.match(code('app/vendor-dashboard/website/page-data.ts'), /readShopReviewTotals\(supabase, createAdminClient\(\), vendorId\)/);
});
