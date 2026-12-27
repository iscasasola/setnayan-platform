/**
 * 🛒 MY LIST — the cart's rules (owner 3 Dec 2026, drawing `prototypes/suppliers_simplest_2026-12-02/` S7 · E4).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripComments } from './strip-comments';
import { join } from 'node:path';
import type { ShortlistFolder, ShortlistVendor } from './shortlist-taxonomy';
import type { SupplierStanding } from './supplier-standing';
import { askAwareLineOf, askWords, bookedRowWords, buildMyList, listLineOf, listWaitsWords, LIST_WORDS, TO_PAY_UNREAD } from './my-list';
import { askLine, coupleAskEndedLine } from './booking-ask-words';

const v = (id: string, extra: Partial<ShortlistVendor> = {}): ShortlistVendor =>
  ({
    vendorId: id,
    name: `Shop ${id}`,
    status: 'considering',
    threadId: null,
    href: `/shop-${id}`,
    photoUrl: null,
    planGroupId: 'photo',
    marketplaceVendorId: `mp-${id}`,
    ...extra,
  }) as ShortlistVendor;

const folders = (vendors: Record<string, ShortlistVendor[]>): ShortlistFolder[] => [
  {
    folder: 'photos' as ShortlistFolder['folder'],
    label: 'Photos',
    slug: 'photos',
    pickCount: 0,
    plannedCount: 0,
    hint: '',
    tiles: Object.entries(vendors).map(([tile, list]) => ({
      tile: tile as ShortlistFolder['tiles'][number]['tile'],
      label: tile,
      slug: tile,
      vendors: list,
      exploreHref: '',
      category: tile,
      planned: false,
      hint: '',
    })),
  },
];

const quoted = (amountPhp: number | null): SupplierStanding => ({
  segments: [{ kind: 'stage', stage: 'quoted', amountPhp }],
  replied: true,
  needsYou: true,
});

const EV = 'ev1';

test('each supplier says one thing: booked · pay · quote in · asked · not asked', () => {
  const view = buildMyList({
    eventId: EV,
    folders: folders({
      photo_video: [v('a', { status: 'locked' }), v('b', { threadId: 't-b' }), v('c', { threadId: 't-c' }), v('d'), v('e', { status: 'locked' })],
    }),
    standings: { c: quoted(12000) },
    payHrefByVendorId: { e: '/pay/e' },
    starredVendorIds: new Set(),
  });
  const rows = view.groups[0]!.rows;
  assert.deepEqual(
    rows.map((r) => [r.vendorId, r.state]),
    [
      ['b', 'asked'],
      ['c', 'quote_in'],
      ['d', 'not_asked'],
      ['e', 'to_pay'],
    ],
  );
  assert.deepEqual(view.booked.map((r) => r.vendorId), ['a'], 'a booking leaves the category for the Booked row');
  assert.equal(rows.find((r) => r.vendorId === 'c')!.line.startsWith(`${LIST_WORDS.quoteIn} · ₱`), true, 'the quote is read from the standing, formatted by php.ts');
  assert.equal(rows.find((r) => r.vendorId === 'd')!.line, LIST_WORDS.notAsked);
  assert.equal(view.count, 5);
});

test('a quote with no readable amount says "Quote in", never ₱0', () => {
  const view = buildMyList({
    eventId: EV,
    folders: folders({ photo_video: [v('c', { threadId: 't' })] }),
    standings: { c: quoted(null) },
    payHrefByVendorId: {},
    starredVendorIds: new Set(),
  });
  assert.equal(view.groups[0]!.rows[0]!.line, LIST_WORDS.quoteIn);
});

test('one press: the card while not asked, the chat once asked, Pay while a fee waits, the Workspace once booked', () => {
  const view = buildMyList({
    eventId: EV,
    folders: folders({ photo_video: [v('a', { status: 'locked' }), v('b', { threadId: 't-b' }), v('d'), v('e', { status: 'locked' })] }),
    standings: {},
    payHrefByVendorId: { e: '/pay/e' },
    starredVendorIds: new Set(),
    cardHrefByVendorId: { d: '/shop-d?service=S89S-1' },
  });
  const href = (id: string) => [...view.groups[0]!.rows, ...view.booked].find((r) => r.vendorId === id)!.href;
  assert.equal(href('d'), '/shop-d?service=S89S-1');
  assert.equal(href('b'), `/dashboard/${EV}/messages/t-b`);
  assert.equal(href('e'), '/pay/e');
  assert.equal(href('a'), `/dashboard/${EV}/vendors/a/workspace`);
});

test('the checkout: no ★ → ask everyone not asked; a set → only its ★ (Q4); a hand-added supplier is never asked', () => {
  const list = folders({ photo_video: [v('d'), v('f'), v('g', { marketplaceVendorId: null })] });
  const none = buildMyList({ eventId: EV, folders: list, standings: {}, payHrefByVendorId: {}, starredVendorIds: new Set() });
  assert.equal(none.hasSet, false);
  assert.deepEqual(none.askTargets.map((r) => r.vendorId), ['d', 'f']);
  assert.equal(askWords(none.hasSet, 2), LIST_WORDS.askAll);
  assert.equal(askWords(false, 1), 'Ask 1 for a quote');
  assert.equal(askWords(false, 3), 'Ask 3 for a quote');
  const set = buildMyList({ eventId: EV, folders: list, standings: {}, payHrefByVendorId: {}, starredVendorIds: new Set(['f']) });
  assert.deepEqual(set.askTargets.map((r) => r.vendorId), ['f']);
  assert.equal(askWords(set.hasSet, 1), LIST_WORDS.askSet);
});

test('a locked deal or a booking is in the set and cannot be un-starred (Q5)', () => {
  const view = buildMyList({
    eventId: EV,
    folders: folders({ photo_video: [v('a', { status: 'locked' }), v('e', { status: 'locked' })] }),
    standings: {},
    payHrefByVendorId: { e: '/pay/e' },
    starredVendorIds: new Set(),
  });
  for (const r of [...view.groups.flatMap((g) => g.rows), ...view.booked]) {
    assert.equal(r.starred, true);
    assert.equal(r.starLocked, true);
  }
  assert.equal(view.hasSet, true);
});

test('the facts line counts what waits; nothing waiting says nothing', () => {
  const view = buildMyList({
    eventId: EV,
    folders: folders({ photo_video: [v('c', { threadId: 't' }), v('c2', { threadId: 't2' }), v('e', { status: 'locked' })] }),
    standings: { c: quoted(1), c2: quoted(2) },
    payHrefByVendorId: { e: '/pay/e' },
    starredVendorIds: new Set(),
  });
  // 🔢 "To pay" is the money reader's figure (owner 6 Dec 2026), never a count of rows.
  assert.equal(listWaitsWords(view, { paid: 0, owing: 45000 }), '2 quotes in · ₱45,000 to pay');
  assert.equal(listWaitsWords(view, { paid: 45000, owing: 0 }), '2 quotes in');
  assert.equal(listWaitsWords(view, 'hidden'), '2 quotes in', 'not shared: absent');
  assert.equal(listWaitsWords(view, null), `2 quotes in · ${TO_PAY_UNREAD}`, 'a failed read is said, never ₱0');
  assert.equal(listWaitsWords({ groups: [] }, { paid: 0, owing: 0 }), null);
  assert.equal(bookedRowWords([{ name: 'Casa Verde' }, { name: 'Hain Catering' }, { name: 'Kuya Mike' }]), '3 · Casa Verde, Hain Catering…');
});

test('a hand-added supplier says it is your record, and where its claim link stands — a failed read is said', () => {
  const list = folders({ cake: [v('own', { marketplaceVendorId: null }), v('shop'), v('came', { marketplaceVendorId: 'mp-came' })] });
  const base = { eventId: EV, folders: list, standings: {}, payHrefByVendorId: {}, starredVendorIds: new Set<string>() };
  const rows = (x: ReturnType<typeof buildMyList>) => Object.fromEntries(x.groups.flatMap((g) => g.rows).map((r) => [r.vendorId, r]));

  // Not read (the flag is off): no link line at all — never a guess.
  const skipped = rows(buildMyList(base));
  assert.equal(skipped.own!.link, null);
  assert.equal(skipped.own!.ownRecord, 'Added by you · your record, not a booking');
  assert.equal(skipped.shop!.ownRecord, null, 'a marketplace shop is not "your record"');

  // The read failed: the hand-added row says so; a marketplace row stays quiet.
  const failed = rows(buildMyList({ ...base, inviteStatusByVendorId: null }));
  assert.equal(failed.own!.link, 'unread');
  assert.equal(failed.shop!.link, null);

  // Read: the hand-added row shows its status; a shop that joined through the link says it came from you.
  const read = rows(
    buildMyList({
      ...base,
      inviteStatusByVendorId: {
        own: { key: 'opened', line: 'They opened your link · not joined yet', tone: 'warn' },
        shop: { key: 'opened', line: 'They opened your link · not joined yet', tone: 'warn' },
        came: { key: 'joined', line: 'x', tone: 'ok' },
      },
      ownCardVendorIds: new Set(['came']),
    }),
  );
  assert.deepEqual(read.own!.link, { key: 'opened', line: 'They opened your link · not joined yet', tone: 'warn' });
  assert.equal(read.shop!.link, null, 'only a joined status shows on a marketplace row');
  assert.equal(read.came!.link && read.came!.link !== 'unread' ? read.came!.link.key : null, 'joined');
});

test('no price is typed in the rules: money only through php.ts', () => {
  const src = readFileSync(join(process.cwd(), 'lib/my-list.ts'), 'utf8');
  assert.doesNotMatch(stripComments(src), /₱\s*\d/);
  assert.match(src, /from '\.\/php'/);
});

test('an ask that ended says so in the same words as Build (owner 2026-10-10)', () => {
  // A declined, lapsed or withdrawn booking ask never reads "Asked · waiting" or a stale quote.
  assert.equal(askAwareLineOf('asked', 'declined', null), coupleAskEndedLine('declined'));
  assert.equal(askAwareLineOf('quote_in', 'expired', 12000), coupleAskEndedLine('expired'));
  assert.equal(askAwareLineOf('not_asked', 'cancelled', null), coupleAskEndedLine('cancelled'));
  assert.equal(askAwareLineOf('asked', 'requested', null), askLine('requested', 'couple'));
  // A booking and a fee due outrank the ask; no ask leaves the plain line.
  assert.equal(askAwareLineOf('booked', 'declined', null), listLineOf('booked', null));
  assert.equal(askAwareLineOf('to_pay', 'requested', null), listLineOf('to_pay', null));
  assert.equal(askAwareLineOf('asked', null, null), listLineOf('asked', null));
  assert.match(stripComments(readFileSync(join(process.cwd(), 'lib/my-list.ts'), 'utf8')), /line: askAwareLineOf\(state, v\.lockRequestState,/);
});

test('📦 a package that was asked for is one ask: its other lines say so, are not counted as not asked, and are not asked for a quote', () => {
  const ask = { bookingId: 'b1', name: 'Garden table' };
  const view = buildMyList({
    eventId: 'e1',
    folders: folders({ catering: [v('main', { lockRequestState: 'requested' }), v('flowers'), v('other')] }),
    standings: { flowers: quoted(9_000) },
    payHrefByVendorId: {},
    starredVendorIds: new Set(),
    askedPackages: new Map([['main', ask], ['flowers', ask]]),
  });
  const rows = new Map(view.groups.flatMap((g) => g.rows).map((r) => [r.vendorId, r]));
  assert.equal(rows.get('main')?.line, askLine('requested', 'couple'));
  assert.equal(rows.get('flowers')?.line, 'Garden table · Asked');
  assert.equal(rows.get('flowers')?.state, 'asked', 'an older quote does not outrank the ask');
  assert.equal(rows.get('flowers')?.href, '/dashboard/e1/vendors/packages/b1');
  assert.equal(rows.get('other')?.line, LIST_WORDS.notAsked);
  assert.deepEqual(view.askTargets.map((r) => r.vendorId), ['other']);
});
