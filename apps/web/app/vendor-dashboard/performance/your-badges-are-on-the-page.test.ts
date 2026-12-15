/**
 * 🏅 THE SHOP'S BADGES ARE ON SHOP › HOW IT IS GOING — owner, verbatim, 2026-10-29: *"Their badges will be on the
 * supplier shop performance page"*.
 *
 * Properties:
 *   1 · the words are the shipped badges' own: every badge worn today (`shopBadges`) and the next step with how far
 *       (`nextToEarnLine`); a refused read is "—" + "Couldn’t load", never "none" and never "0 to go";
 *   2 · 🎠 since 11 Nov 2026 (owner: *"Analytics should be the carousel"* · *"The badge row stays directly under the
 *       carousel"*) the badges ARE the Shop tab's one badge row, directly under the Analytics carousel — built on the
 *       shipped tracker (`badgeTracker` + its rewards), each badge rising to its progress. Analytics draws no second
 *       copy (the old "Your badges" block would have shown the same badges twice on one scroll);
 *   3 · the tracker facts are read ONCE on the Shop tab; the Analytics section reads them only for the reputation card's
 *       ring, never to draw badges;
 *   4 · Today's earned line stays (it announces a NEW badge once; no ruling moves it).
 *   5 · 📣🗺 ONE HOME (owner 2026-11-06, DECISION_LOG "ONE HOME FOR EVERY PROMOTE TOOL"): the ONE badge tracker is the
 *       Shop tab's badge row; Shop › Page keeps the badge pills only — no tracker, no second drawing of it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import { badgeShelf, badgeTracker, type ShopBadgeFacts } from '@/lib/shop-badges';

const WEB = join(import.meta.dirname, '..', '..', '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const facts = (over: Partial<ShopBadgeFacts> = {}): ShopBadgeFacts => ({
  verified: true,
  completedEvents: 46,
  trusted: { trusted_avg_rating: 4.8, trusted_review_count: 12 },
  inBusinessSinceYear: 2019,
  awards: [],
  nowYear: 2026,
  ...over,
});

test('1 · every badge worn today, and the next step with how far', () => {
  const s = badgeShelf(facts());
  assert.equal(s.measured, true);
  assert.deepEqual(s.pills.map((p) => p.key), ['verified', 'milestone:10', 'rating', 'years']);
  assert.equal(s.next, 'Next to earn: 50 events · Silver · 4 to go');
  assert.equal(badgeShelf(facts({ completedEvents: 10_000 })).next, 'Every milestone earned');
});

test('1 · ⛔ a refused read is said — never "none", never "0 to go"', () => {
  const refused = badgeShelf(null);
  assert.equal(refused.measured, false);
  assert.equal(refused.next, '—');
  assert.deepEqual(refused.pills, []);
  const uncounted = badgeShelf(facts({ completedEvents: null }));
  assert.equal(uncounted.next, 'Next to earn: —');
  assert.ok(!uncounted.pills.some((p) => p.kind === 'milestone'), 'an uncounted milestone is claimed');
  // RE-AIMED (Your awards, 14 Dec 2026): the screen and the Shop tab's Awards card say a refused read first.
  const list = src('app/vendor-dashboard/shop/_components/badges-list.tsx');
  assert.match(list, /if \(!model\) \{\s*return <ToolFail title="Couldn’t load your awards"/, 'the unread state is not drawn first');
  assert.match(list, /Couldn’t load your awards just now\./);
});

test('2 · the badges are Shop › Badges — the face and Analytics draw no second copy', () => {
  // RE-AIMED (five tabs, 1 Dec 2026; drawing frame `shop`): the badge row left the face (it sat under the carousel) for
  // the face's Badges tile — Shop › Badges, every badge with its steps and what is left (`readStoreBadges`).
  const shop = src('app/vendor-dashboard/shop/page.tsx') + src('app/vendor-dashboard/shop/_components/shop-cover.tsx');
  assert.doesNotMatch(shop, /<ShopBadgeRow\b|shopBadgeShelf\(|readBadgeRewardTracker\(/, 'the badge row is back on the face');
  const badges = src('app/vendor-dashboard/shop/badges/page.tsx');
  assert.match(badges, /readShopAwards\(/, 'Shop › Badges no longer reads the badges');
  for (const f of ['analytics-carousel.tsx', 'analytics-growing.tsx', 'one-analytics-section.tsx', 'graph-tile.tsx']) {
    const a = src(`app/vendor-dashboard/performance/_components/${f}`);
    assert.doesNotMatch(a, /<YourBadges\b|<ShopBadgePill\b|<ShopBadgeRow\b|badgeTracker\(|badgeShelf\(/, `${f} draws the badges a second time`);
  }
});

test('3 · the face reads no tracker facts; Analytics reads them once, for the ring only', () => {
  const shop = src('app/vendor-dashboard/shop/page.tsx');
  assert.equal([...shop.matchAll(/readShopTrackerFacts\(/g)].length, 0, 'the face reads the tracker facts again');
  const section = src('app/vendor-dashboard/performance/_components/one-analytics-section.tsx');
  assert.equal([...section.matchAll(/readShopTrackerFacts\(/g)].length, 1, 'the Analytics section reads the tracker facts more than once');
  // S1 (29 Nov): the ring is the Completed bookings badge's own goal — the-badge-ring-says-the-shelf-goal.test.ts.
  assert.match(section, /const goal = badgeFacts && badgeFacts\.completedEvents !== null \? badgeGoal\('completed_bookings', badgeFacts\.completedEvents\) : null;/);
});

// Five tabs (owner 1 Dec 2026): Today is one list, so the “You earned …” line left it — badges live in Shop › Badges.
// The line's component stays (the dev labs mount it); Today must not mount it.
test('4 · Today no longer draws the earned line; the component stays for the labs', () => {
  assert.doesNotMatch(src('app/vendor-dashboard/page.tsx'), /<BadgeEarnedLine\b/, 'Today’s “You earned …” line is back');
  assert.match(src('app/vendor-dashboard/_components/badge-earned-line.tsx'), /export function BadgeEarnedLine\b/, 'the earned line component was deleted');
});

test('5 · 📣🗺 the ONE tracker is the Shop tab’s badge row; Shop › Page keeps the pills only', () => {
  // RE-AIMED (Your awards, owner 14 Dec 2026): the ONE tracker is Shop › Your awards — the grid, Next to earn, and each
  // award on the dark stage (`AwardStageScreen`: its progress, its reward, its tiers) in the ONE Shop door.
  const view = src('app/vendor-dashboard/shop/_components/shop-badge-row.tsx') + src('app/vendor-dashboard/shop/_components/badges-list.tsx');
  for (const a of ['<AwardStageScreen', '<ShopDoorScreen', '<Progress', 'model.next', 'stage.reward', 'stage.row']) {
    assert.ok(view.includes(a), `Your awards lost the tracker’s ${a}`);
  }
  // The rows are the shipped composer's, on the facts the page already read — a refused read draws no rows.
  const rows = badgeTracker({ ...facts(), unreviewed: 2 });
  assert.deepEqual(rows.map((r) => r.kind), ['verified', 'milestone', 'rating', 'years']);
  assert.equal(rows.find((r) => r.kind === 'milestone')?.stateWord, '4 to go');

  // RE-AIMED (five tabs, 1 Dec 2026): Shop › Page lost its Awards and badges fold (a second door) — no pills, no tracker.
  const parts = src('app/vendor-dashboard/website/_components/page-parts.tsx');
  assert.doesNotMatch(parts, /anchor="badges"|<ShopBadgePill\b|BadgeTracker/, 'Page draws the badges again');
  assert.doesNotMatch(parts, /from '\.\/badge-tracker'/);
  const data = src('app/vendor-dashboard/website/page-data.ts');
  assert.doesNotMatch(data, /badgeTracker\(|readShopTrackerFacts\(|nextToEarnLine\(|pills: shopBadges\(/, 'Page still composes the badges');
  const fold = '';
  // No go-elsewhere link between the two homes.
  assert.doesNotMatch(fold + view, /Edit in |↗/);
});
