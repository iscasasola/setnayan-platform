/**
 * 🔒 THE AWARDS MODEL (owner 14 Dec 2026, "Dark stage, build the awards now"; drawing
 * `build-sessions/2026-12-14-awards/awards.html`):
 *   1 · earned = lit, not yet = unlit — the same art; a failed read is "Couldn't load", never unlit "Not yet" or 0;
 *   2 · "Next to earn" is the shelf's own closest goal, with its progress and the tier's reward;
 *   3 · the stage: what was achieved, the reward and its date, the row of tiers / seals; a tier not reached shows its
 *       progress and what it gives;
 *   4 · Share is allowed ONLY for an earned award;
 *   5 · the share card carries NO number (docs/brand.md: no badge numbers as claims);
 *   6 · the seals: Verified stays lit beside Verified Partner, the partner's rules met, the yearly date, no No. 1.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FALLBACK_REWARD_NAMES, type BadgeRewardFacts, type GrantedReward } from './badge-rewards';
import { SHOP_BADGE_STEPS } from './badge-tiers';
import { judgeVerifiedPartner } from './shop-seals';
import { shopBadgeShelf, type ShelfInput } from './shop-badge-shelf';
import { SHARE_LATER, SHOWN_SEALS, awardShareCard, awardStage, awardsModel, type AwardsInput } from './shop-awards';

const COUNTS: BadgeRewardFacts = {
  verified: true,
  completedEvents: 40,
  trustedReviews: 62,
  firstSourcedBooking: true,
  branchIds: ['hq'],
  serviceCards: 4,
  inspirationPhotos: 0,
  awards: [],
  completedBookings: 38,
  fiveStarReviews: 62,
  giftPoints: 180,
  trustedBy: 3,
  invites: 0,
};
const granted = (key: string, at: string): GrantedReward => ({ rewardId: key, key, badge: key.split(':')[0]!, kind: 'papic', units: 1, grantedAt: at, revokedAt: null, usedAt: null, usedOn: null });
const SHELF: ShelfInput = {
  counts: COUNTS,
  verified: true,
  granted: [granted('completed_bookings:tier2', '2026-10-03T04:00:00Z'), granted('verified', '2026-08-12T04:00:00Z')],
  names: { ...FALLBACK_REWARD_NAMES, papic: 'Papic 150', papic_1000: 'Papic 1000', papic_3000: 'Papic 3000' },
};
const PARTNER = judgeVerifiedPartner({
  verified: true,
  bookedTotalPhp: 0,
  findBookings: 12,
  websiteBookings: 0,
  qrImportBookings: 0,
  bookingQrEvents: 0,
  trustedAvgRating: 4.9,
  trustedReviewCount: 62,
  recommenders: 0,
  invites: null,
}).rules;
const INPUT: AwardsInput = { shelf: SHELF, seals: [], partner: PARTNER };

test('1 · earned is lit, not yet is unlit — the same art; a failed read is said, never "Not yet"', () => {
  const m = awardsModel(INPUT);
  const cb = m.badges.find((b) => b.id === 'completed_bookings')!;
  assert.equal(cb.lit, true);
  assert.equal(cb.caption, 'Silver');
  assert.equal(cb.reached, 2);
  assert.deepEqual(cb.art, { kind: 'tier', family: 'calendar', tier: 2, src: '/badges/v84/calendar-2.webp' });
  const inv = m.badges.find((b) => b.id === 'invites')!;
  assert.equal(inv.lit, false);
  assert.equal(inv.caption, 'Not yet');
  assert.equal(inv.art.kind === 'tier' && inv.art.tier, 1, 'a badge not yet earned is not drawn as its Bronze shape');
  assert.equal(m.earned, 5, '4 badges + Setnayan Verified');
  assert.equal(m.total, 10);
  assert.equal(m.complete, true);
  assert.equal(m.badges.length, 5);
  assert.equal(m.seals.length, 5);

  const unread = awardsModel({ shelf: { ...SHELF, counts: null }, seals: null, partner: null });
  for (const b of unread.badges) {
    assert.equal(b.read, 'unread');
    assert.equal(b.lit, false);
    assert.equal(b.caption, 'Couldn’t load', `${b.id} reads as "Not yet" over a failed read`);
  }
  for (const s of unread.seals.filter((x) => x.id !== 'verified')) assert.equal(s.caption, 'Couldn’t load');
  assert.equal(unread.complete, false, 'a failed read still claims "N of M earned"');
  assert.equal(unread.next, null);
});

test('2 · next to earn is the shelf’s closest goal, with progress and reward', () => {
  const m = awardsModel(INPUT);
  const goal = shopBadgeShelf(SHELF).find((t) => t.goal)!;
  assert.equal(m.next?.id, goal.key, 'next to earn is not the shelf’s own goal');
  // 38 completed bookings: Silver reached (25), Gold at 50 → 12 to go, gives Papic 1000.
  assert.equal(m.next?.id, 'completed_bookings');
  assert.equal(m.next?.tierName, 'Gold');
  assert.equal(m.next?.need, SHOP_BADGE_STEPS.completed_bookings[2]);
  assert.equal(m.next?.have, 38);
  assert.equal(m.next?.toGo, 12);
  assert.equal(m.next?.gives, 'Papic 1000');
  assert.equal(m.next?.line, '12 more bookings to Gold · gives Papic 1000');
  assert.deepEqual(m.next?.art, { kind: 'tier', family: 'calendar', tier: 3, src: '/badges/v84/calendar-3.webp' });
});

test('3 · the stage: achieved, reward and date, tiers; a tier not reached shows progress and what it gives', () => {
  const m = awardsModel(INPUT);
  const lit = awardStage(m, 'completed_bookings')!;
  assert.equal(lit.tier, 2, 'opens on the tier reached');
  assert.equal(lit.lit, true);
  assert.equal(lit.eyebrow, 'Silver badge');
  assert.equal(lit.title, 'Completed bookings');
  assert.equal(lit.line, 'Reached 25 bookings');
  assert.deepEqual(lit.reward, { label: 'It gave you · 3 Oct 2026', value: 'Papic 150' });
  assert.equal(lit.progress, null);
  assert.equal(lit.row.items.length, 7);
  assert.equal(lit.row.label, 'All 7 tiers · by completed bookings');
  assert.deepEqual(lit.row.items.map((x) => x.lit), [true, true, false, false, false, false, false]);
  assert.equal(lit.row.items.find((x) => x.next)?.name, 'Gold');

  const gold = awardStage(m, 'completed_bookings', 3)!;
  assert.equal(gold.lit, false);
  assert.equal(gold.eyebrow, 'Gold badge · not yet');
  assert.equal(gold.line, 'Reach 50 bookings');
  assert.deepEqual(gold.progress, { have: 38, need: 50, toGo: '12 to go' });
  assert.deepEqual(gold.reward, { label: 'It gives you', value: 'Papic 1000' });

  const verified = awardStage(m, 'verified')!;
  assert.equal(verified.kind, 'seal');
  assert.equal(verified.tier, null);
  assert.equal(verified.line, 'Your papers were approved');
  assert.deepEqual(verified.reward, { label: 'It gave you · 12 Aug 2026', value: 'Papic 150' });
  assert.deepEqual(verified.row.items.map((x) => x.id), [...SHOWN_SEALS], 'a seal’s row is not the five seals');
  assert.equal(awardStage(m, 'top10')!.reward, null, 'a seal that gives nothing shows a reward');
});

test('4 · Share only for an earned award', () => {
  const m = awardsModel(INPUT);
  assert.equal(awardStage(m, 'completed_bookings')!.share, true);
  assert.equal(awardStage(m, 'completed_bookings', 3)!.share, false, 'a tier not reached can be shared');
  assert.equal(awardStage(m, 'invites')!.share, false, 'a badge not earned can be shared');
  assert.equal(awardStage(m, 'verified')!.share, true, 'an earned seal cannot be shared');
  assert.equal(awardStage(m, 'top10')!.share, false, 'a seal not held can be shared');
  assert.equal(awardShareCard(awardStage(m, 'completed_bookings', 3)!, 'Luna Blooms'), null);
  assert.match(SHARE_LATER, /once you earn it/);
  // A badge whose count could not be read is never shareable, whatever tier is asked for.
  const unread = awardsModel({ shelf: { ...SHELF, counts: null }, seals: null, partner: null });
  assert.equal(awardStage(unread, 'completed_bookings', 1)!.share, false);
});

test('5 · the share card carries no number', () => {
  const m = awardsModel(INPUT);
  for (const [id, tier] of [['completed_bookings', 2], ['five_star_reviews', 1], ['gifts_given', 1], ['trusted_by', 1], ['verified', null]] as const) {
    const card = awardShareCard(awardStage(m, id, tier)!, 'Luna Blooms Studio')!;
    assert.ok(card, `${id} is earned but has no share card`);
    for (const words of [card.eyebrow, card.title, card.brand, card.site]) assert.doesNotMatch(words, /\d/, `${id}: a number on the share card (“${words}”)`);
    assert.equal(card.shop, 'Luna Blooms Studio');
    assert.equal(card.brand, 'Setnayan');
    assert.equal(card.site, 'setnayan.com');
  }
  const cb = awardShareCard(awardStage(m, 'completed_bookings')!, 'Luna Blooms Studio')!;
  assert.equal(cb.eyebrow, 'Silver badge');
  assert.equal(cb.title, 'Completed bookings');
  assert.equal(Object.keys(cb).sort().join(','), 'art,brand,eyebrow,shop,site,title', 'the share card grew a field (a count?)');
});

test('6 · the seals: Verified stays lit with Partner; partner rules; yearly date; no No. 1', () => {
  const held = awardsModel({
    ...INPUT,
    seals: [
      { seal: 'verified_partner', award_year: 2026, awarded_at: '2026-11-20T04:00:00Z' },
      { seal: 'top10', award_year: 2026, awarded_at: '2026-12-18T01:00:00Z' },
      { seal: 'no1', award_year: 2026, awarded_at: '2026-12-18T01:00:00Z' },
    ],
  });
  assert.equal(held.seals.find((s) => s.id === 'verified')!.lit, true, 'Setnayan Verified went dark beside Verified Partner');
  assert.equal(held.seals.find((s) => s.id === 'verified_partner')!.lit, true);
  const top = held.seals.find((s) => s.id === 'top10')!;
  assert.equal(top.caption, 'Given 18 Dec 2026');
  assert.deepEqual(top.art, { kind: 'seal', seal: 'top10', year: 2026 });
  assert.ok(!held.seals.some((s) => (s.id as string) === 'no1'), 'No. 1 is drawn (a rank claim)');

  const m = awardsModel(INPUT);
  const partner = m.seals.find((s) => s.id === 'verified_partner')!;
  const met = PARTNER.filter((r) => r.state === 'met').length;
  assert.equal(partner.caption, `${met} of ${PARTNER.length} rules met`);
  assert.equal(PARTNER.length, 10);
  assert.equal(m.seals.find((s) => s.id === 'clients_choice')!.caption, 'Yearly · 18 Dec');
  assert.deepEqual(awardStage(m, 'verified_partner')!.progress, { have: met, need: 10, toGo: `${10 - met} to go` });
});
