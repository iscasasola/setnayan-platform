/**
 * lib/portfolio-select.test.ts — ✋ THE PORTFOLIO'S MOVE TO GROUP · DELETE, EXECUTED (owner 3 Dec 2026; DECISION_LOG
 * "OWNER — PORTFOLIO DELETE / MOVE RULE"). Every rule the bar counts with and the server plans with:
 *   · a photo filed into a client's event files is never deleted or moved — counted as kept, named by its event;
 *   · a photo that is not the shop's, or not in the group the phone named, is never touched (`missing`);
 *   · Delete takes the photo off the page AND every card; Move lands it first, then takes it off its old group;
 *   · a card never takes more than its limit, nor an event-album page photo;
 *   · 🗑 (owner 3 Dec 2026, "Delete for good") Delete also takes the event-album photos — Move never does — and the
 *     confirmation says so: "Delete N photos for good?", N = what will really go, one line per kind that stays, and the
 *     album line about credits; a stored file is deleted only when no row still names it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALBUM_GROUP,
  PAGE_GROUP,
  cardGroup,
  parsePicks,
  planAlbumDelete,
  planPortfolioDelete,
  planPortfolioMove,
  portfolioBulkPlan,
  portfolioDeleteLine,
  portfolioDeleteNotes,
  portfolioDeleteTitle,
  portfolioDoneWords,
  portfolioFilesToDelete,
  portfolioStaysLine,
  type StillNamed,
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

const ALB = (n: number) => `r2://setnayan-media/papic/vendor-shop/portfolio/ev-1/a${n}.jpg`;
const albumTile = (n: number): PortfolioTile => ({ id: `events|${n}`, group: ALBUM_GROUP, ref: ALB(n) });

test('🗑 Delete takes the event-album photos too; Move never does — the drawing’s six picks, five go', () => {
  const picked = [tile(1), tile(2), tile(3), tile(4), albumTile(1), albumTile(2)];
  const plan = portfolioBulkPlan(picked, FILED);
  const [move, del] = plan.actions;
  assert.equal(move!.key, 'move');
  assert.equal(move!.can.length, 3, 'Move took an event-album photo, or the filed one');
  assert.equal(del!.can.length, 5, 'Delete must take the album photos and leave only the filed one');
  assert.equal(portfolioDeleteTitle(del!.can.length), 'Delete 5 photos for good?');
  assert.equal(portfolioDeleteLine(5), 'This is permanent. They leave your page, every album and your storage, and can’t be brought back.');
  assert.deepEqual(portfolioDeleteNotes(picked, FILED), [
    '1 is in the Santos – Dela Cruz wedding’s files. It stays.',
    '2 are from your event albums. The credits used to import them aren’t returned.',
  ]);
  assert.deepEqual(portfolioDeleteNotes([tile(1)], new Map()), [], 'no lines when every photo goes and none is from an album');
  assert.equal(portfolioDeleteNotes([albumTile(1)], new Map())[0], '1 is from your event albums. The credit used to import it isn’t returned.');
});

test('the toast counts what really went: "5 photos deleted. Your storage has the room back."', () => {
  assert.equal(portfolioDoneWords('delete', 5, 0), '5 photos deleted. Your storage has the room back.');
  assert.equal(portfolioDoneWords('delete', 1, 0), '1 photo deleted. Your storage has the room back.');
  assert.equal(portfolioDoneWords('delete', 4, 1), '4 photos deleted. Your storage has the room back. 1 couldn’t be deleted.');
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
  assert.deepEqual(parsePicks(JSON.stringify([{ id: 'a', group: 'inspiration', ref: R(1) }, { id: 'b', group: 'page', ref: 'https://x' }])), []);
  assert.equal(parsePicks(JSON.stringify([{ id: 'a', group: 'card:c1', ref: R(1) }])).length, 1);
  assert.equal(parsePicks(JSON.stringify([{ id: 'a', group: ALBUM_GROUP, ref: ALB(1) }])).length, 1, 'an event-album pick is a Delete pick now');
});

test('🗑 album delete: only a row the server found under the shop; a filed one stays; Move never takes it', () => {
  const rows = [{ photoId: 'p1', ref: ALB(1) }, { photoId: 'p2', ref: ALB(2) }];
  const plan = planAlbumDelete(rows, [pick(ALB(1), ALBUM_GROUP), pick(ALB(2), ALBUM_GROUP), pick(ALB(9), ALBUM_GROUP), pick(ALB(1), PAGE_GROUP)], new Set([ALB(2)]));
  assert.deepEqual(plan.photoIds, ['p1']);
  assert.deepEqual(plan.done, [`${ALBUM_GROUP}|${ALB(1)}`]);
  assert.deepEqual(plan.kept, [`${ALBUM_GROUP}|${ALB(2)}`], 'a filed album photo must stay');
  assert.equal(plan.missing.length, 2, 'a stranger’s photo, or one not named from the albums, is missing');
  const moved = planPortfolioMove({ page: [ALB(1)], cards: [{ id: 'c1', order: [] }] }, [pick(ALB(1), ALBUM_GROUP)], cardGroup('c1'), new Set());
  assert.deepEqual(moved.done, [], 'Move took an event-album photo');
});

test('🔒 a stored file is deleted only when no row still names it', () => {
  const cand = (ref: string) => ({ ref });
  const named: StillNamed = {
    page: [R(1)],
    cards: [R(2)],
    filed: [R(3)],
    notices: [{ photoId: 'p-other', ref: R(4) }, { photoId: 'p-gone', ref: R(5) }],
    albums: [{ photoId: 'p-other', refs: [ALB(1)] }, { photoId: 'p-gone', refs: [ALB(2), ALB(3)] }],
  };
  const go = portfolioFilesToDelete([R(1), R(2), R(3), R(4), R(5), ALB(1), ALB(2), ALB(3), R(6), R(6)].map(cand), named, new Set(['p-gone']));
  assert.deepEqual(
    go.map((c) => c.ref),
    [R(5), ALB(2), ALB(3), R(6)],
    'a file still on the page, a card, a filed event file, another notice or another album row was deleted — or a gone one kept',
  );
});
