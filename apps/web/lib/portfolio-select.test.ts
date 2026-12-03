/**
 * lib/portfolio-select.test.ts — ✋ THE PORTFOLIO'S MOVE TO GROUP · DELETE, EXECUTED (owner 3 Dec 2026; DECISION_LOG
 * "OWNER — PORTFOLIO DELETE / MOVE RULE"). Every rule the bar counts with and the server plans with:
 *   · a photo filed into a client's event files is never deleted or moved — counted as kept, named by its event;
 *   · a photo that is not the shop's, or not in the group the phone named, is never touched (`missing`);
 *   · Delete takes the photo off the page AND every card; Move lands it first, then takes it off its old group;
 *   · a card never takes more than its limit, nor an event-album page photo.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAGE_GROUP,
  cardGroup,
  parsePicks,
  planPortfolioDelete,
  planPortfolioMove,
  portfolioBulkPlan,
  portfolioDoneWords,
  portfolioStaysLine,
  type FiledIn,
  type PortfolioTile,
  type ShopPhotos,
} from './portfolio-select';

const R = (n: number) => `r2://setnayan-media/vendors/shop/portfolio/p${n}.jpg`;
const ALBUM = 'r2://setnayan-media/vendors/shop/portfolio/from-album/a1.jpg';
const FILED: FiledIn = new Map([[R(2), { eventId: 'ev-1', name: 'Santos – Dela Cruz wedding' }]]);
const tile = (n: number, group = PAGE_GROUP): PortfolioTile => ({ id: `${group}|${n}`, group, ref: R(n) });

test('the bar: Move to group · Delete, Delete last, both skip the filed photo, one plain line', () => {
  const picked = [tile(1), tile(2), tile(3), tile(4), tile(5)];
  const plan = portfolioBulkPlan(picked, FILED);
  assert.deepEqual(plan.actions.map((a) => a.label), ['Move to group', 'Delete']);
  for (const a of plan.actions) assert.equal(a.can.length, 4);
  assert.equal(plan.why, '1 is in the Santos – Dela Cruz wedding’s files.');
  assert.equal(portfolioStaysLine(picked, FILED), '1 is in the Santos – Dela Cruz wedding’s files — it stays.');
});

test('photos the shop does not hold here are skipped with their own words, never counted as movable', () => {
  const picked: PortfolioTile[] = [tile(1), { id: 'e', group: 'events', ref: null }, { id: 'i', group: 'inspiration', ref: null }];
  const plan = portfolioBulkPlan(picked, new Map());
  assert.equal(plan.actions[1]!.can.length, 1);
  assert.match(plan.why ?? '', /1 from your event albums/);
  assert.match(plan.why ?? '', /1 from the inspiration library/);
  assert.equal(portfolioBulkPlan([tile(1), tile(3)], new Map()).why, null);
});

test('the toast counts what happened: "4 deleted · 1 kept"', () => {
  assert.equal(portfolioDoneWords('delete', 4, 1), '4 deleted · 1 kept');
  assert.equal(portfolioDoneWords('move', 3, 0, 'Photo booth'), '3 moved to Photo booth');
});

const SHOP: ShopPhotos = {
  page: [R(1), R(2), R(3), ALBUM],
  cards: [
    { id: 'c1', order: [R(3), R(4)] },
    { id: 'c2', order: [R(5), R(6), R(7), R(8), R(9)] },
  ],
};
const pick = (n: number | string, group = PAGE_GROUP) => ({ id: `${group}|${n}`, group, ref: typeof n === 'number' ? R(n) : n });

test('delete: off the page and every card it sits on; a filed photo stays; a stranger is missing', () => {
  const plan = planPortfolioDelete(SHOP, [pick(3), pick(2), pick(42), pick(4, cardGroup('c2'))], new Set([R(2)]));
  assert.deepEqual(plan.page, [R(1), R(2), ALBUM], 'p3 left the page; filed p2 stayed');
  assert.deepEqual(plan.cards.get('c1'), [R(4)], 'p3 also left card c1');
  assert.equal(plan.cards.has('c2'), false, 'a photo not on c2 is never taken from c2');
  assert.deepEqual(plan.done, [`${PAGE_GROUP}|3`]);
  assert.deepEqual(plan.kept, [`${PAGE_GROUP}|2`]);
  assert.equal(plan.missing.length, 2, 'not on the page / not on the card the phone named');
});

test('move to a card: lands there and leaves the page; a full card and an event-album photo stay', () => {
  const plan = planPortfolioMove(SHOP, [pick(1), pick(ALBUM)], cardGroup('c1'), new Set());
  assert.deepEqual(plan.cards.get('c1'), [R(3), R(4), R(1)]);
  assert.deepEqual(plan.page, [R(2), R(3), ALBUM]);
  assert.deepEqual(plan.full, [`${PAGE_GROUP}|${ALBUM}`]);
  const into = planPortfolioMove(SHOP, [pick(1), pick(2)], cardGroup('c2'), new Set());
  assert.equal(into.cards.has('c2'), false, 'a card holding 5 takes no new photo');
  assert.equal(into.full.length, 2);
  assert.equal(into.page, null);
});

test('move to the page from a card; a filed photo never moves; an unknown group moves nothing', () => {
  const plan = planPortfolioMove(SHOP, [pick(5, cardGroup('c2')), pick(2)], PAGE_GROUP, new Set([R(5)]));
  assert.deepEqual(plan.kept, [`${cardGroup('c2')}|5`]);
  assert.equal(plan.cards.size, 0);
  const moved = planPortfolioMove(SHOP, [pick(6, cardGroup('c2'))], PAGE_GROUP, new Set());
  assert.deepEqual(moved.page, [...SHOP.page, R(6)]);
  assert.deepEqual(moved.cards.get('c2'), [R(5), R(7), R(8), R(9)]);
  const nowhere = planPortfolioMove(SHOP, [pick(1)], cardGroup('not-ours'), new Set());
  assert.equal(nowhere.done.length, 0);
  assert.equal(nowhere.page, null);
});

test('the phone’s list is read defensively', () => {
  assert.deepEqual(parsePicks('not json'), []);
  assert.deepEqual(parsePicks(JSON.stringify([{ id: 'a', group: 'events', ref: R(1) }, { id: 'b', group: 'page', ref: 'https://x' }])), []);
  assert.equal(parsePicks(JSON.stringify([{ id: 'a', group: 'card:c1', ref: R(1) }])).length, 1);
});
