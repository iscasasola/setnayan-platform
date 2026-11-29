/**
 * 🏅 S1 (29 Nov re-measure, W1-1): THE ANALYTICS BADGE RING AND THE SHOP SHELF SAY ONE GOAL.
 *
 * The ring under "What couples say · your badges" climbed `MILESTONE_THRESHOLDS` (first step 10) while the Shop shelf
 * and the Shop header said "Bronze at 5 bookings". Owner, 15 Nov (DECISION_LOG, "CORRECTION to e6cd652e"): the
 * Completed bookings badge keeps its own steps, `SHOP_BADGE_STEPS.completed_bookings`. Properties:
 *   1 · for every count, the ring's goal (`badgeGoal`) is the shelf tile's own goal — same step, same words;
 *   2 · a shop with no booking yet is told the FIRST step of `SHOP_BADGE_STEPS.completed_bookings`, never 10;
 *   3 · the Analytics section builds the ring from `badgeGoal('completed_bookings', …)` and never from the retired
 *       events ladder; the growth view draws the goal's words, not a sentence of its own.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import { badgeGoal, shelfNextBadgeLine, shopBadgeShelf } from '@/lib/shop-badge-shelf';
import { SHOP_BADGE_STEPS } from '@/lib/badge-tiers';
import type { BadgeRewardFacts } from '@/lib/badge-rewards';

const WEB = join(import.meta.dirname, '..', '..', '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const counts = (completedBookings: number): BadgeRewardFacts => ({
  verified: true,
  completedEvents: completedBookings,
  trustedReviews: 0,
  firstSourcedBooking: false,
  branchIds: [],
  serviceCards: 0,
  inspirationPhotos: 0,
  awards: [],
  completedBookings,
  fiveStarReviews: 0,
  giftPoints: 0,
  trustedBy: 0,
  invites: null,
});

test('1 · the ring’s goal is the shelf tile’s goal, at every count', () => {
  const steps = SHOP_BADGE_STEPS.completed_bookings;
  const top = steps[steps.length - 1]!;
  const probes = new Set<number>([0, 1, top + 1]);
  for (const s of steps) [s - 1, s, s + 1].forEach((n) => probes.add(Math.max(0, n)));
  for (const n of probes) {
    const ring = badgeGoal('completed_bookings', n);
    const tile = shopBadgeShelf({ counts: counts(n), verified: true, granted: [] }).find((t) => t.key === 'completed_bookings')!;
    assert.equal(ring.nextShort, tile.nextShort, `${n} bookings: the ring and the shelf name different goals`);
    assert.equal(ring.nextStep, steps.find((s) => s > n) ?? null, `${n} bookings: the ring's next step is not the badge's own`);
    assert.equal(ring.pct, tile.pct, `${n} bookings: the ring and the shelf fill differently`);
    const header = shelfNextBadgeLine([tile]);
    assert.equal(header, ring.nextShort ? `Next badge: ${ring.nextShort}` : null, `${n} bookings: the Shop header says another goal`);
  }
});

test('2 · a new shop is told the first ruled step (owner 15 Nov), not the service-card medal ladder', () => {
  const first = SHOP_BADGE_STEPS.completed_bookings[0]!;
  const g = badgeGoal('completed_bookings', 0);
  assert.equal(g.nextStep, first);
  assert.equal(g.reached, null);
  assert.match(g.nextShort ?? '', new RegExp(`^Bronze at ${first} bookings · ${first} to go$`));
});

test('3 · Analytics builds the ring from the shelf’s goal, never from the retired ladder', () => {
  const section = src('app/vendor-dashboard/performance/_components/one-analytics-section.tsx');
  assert.match(section, /badgeGoal\('completed_bookings', badgeFacts\.completedEvents\)/);
  assert.doesNotMatch(section, /milestoneLadder\(|MILESTONE_THRESHOLDS/, 'the Analytics ring went back to the events ladder');
  const view = src('app/vendor-dashboard/performance/_components/growth-view.ts');
  assert.match(view, /goalWord: b\.nextWord/, 'the ring words its own goal instead of the shelf’s');
  assert.doesNotMatch(view, /MILESTONE_THRESHOLDS|milestoneLadder\(/);
  const ring = src('app/vendor-dashboard/performance/_components/analytics-growing.tsx');
  assert.match(ring, /\{view\.badgeRing\.title\}/);
  assert.doesNotMatch(ring, /badgeRing\.goal\)\} events/, 'the ring still counts "events"');
});
