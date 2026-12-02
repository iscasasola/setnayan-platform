/**
 * home-tiles-open-their-guests.test.ts — Home's two guest tiles open the Guests
 * list ALREADY FILTERED to the people they count (owner 2026-10-07: *"pressing this
 * will show all guests who accepted requests"* · *"no reply will show all guest
 * who have not yet answered"*).
 *
 *   1 · COMING → `/guests?q=coming`, NO REPLY → `/guests?q=no+reply` — the Guests
 *       page's own `?q=` (it seeds the search box, so the couple sees and clears it).
 *   2 · ONE DEFINITION: the tile's number and the filter's rows are the same set —
 *       `rosterStats(rows).yes / .none` against `rosterSearchMatches('coming' /
 *       'no reply')` over one fixture, so the tile can never say 79 and show 64.
 *   3 · the page hands Home the Guests list's own counts — BOTH tiles from one
 *       `rosterStats(guests)` call (`.yes` and `.none`), the function the Guests
 *       summary line reads; Home never counts the list a second way.
 *
 * RE-AIMED 1 Dec 2026 (owner, answers 1 · 2 on the simpler event dashboard — drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/` T1): the Guests widget left Today; Today's "coming" number is the
 * door now and opens `/guests?q=coming`, the same filter. The widget's own figures are held where it is mounted
 * (`drawBoard`).
 *
 * SABOTAGE (each seen red): drop a link's filter · split the "no reply" definition ·
 * hand Home `coming` from another count (a fixture where the two disagree).
 */
import test from 'node:test';
import { drawBoard, loadHome } from './home-render.harness';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import { rosterSearchMatches, rosterStats, type RosterFacts } from '@/lib/guest-roster-view';
import { computeGuestStats, REQUEST_ENTRY_SOURCE, type GuestRow } from '@/lib/guests';
import { homeFacts } from '@/lib/home-facts';
import { pickHomeNext } from '@/lib/home-first-screen';
import { fixtureControl } from '@/lib/home-control-fixture';

(globalThis as unknown as { React: unknown }).React = React;
type CjsModuleCtor = {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
  _cache: Record<string, unknown>;
  new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] };
};
const CjsModule = (createRequire(import.meta.url)('node:module') as { Module: CjsModuleCtor }).Module;
const STUB = join(process.cwd(), '__server_only_stub_home_tiles__.js');
{
  const stub = new CjsModule(STUB);
  stub.filename = STUB;
  stub.loaded = true;
  stub.exports = {};
  stub.paths = [];
  CjsModule._cache[STUB] = stub;
  const original = CjsModule._resolveFilename;
  CjsModule._resolveFilename = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return STUB;
    return original.call(this, request, ...rest);
  };
}
const HERE = dirname(fileURLToPath(import.meta.url));

let n = 0;
const g = (over: Partial<GuestRow>): GuestRow =>
  ({
    guest_id: `g${(n += 1)}`,
    first_name: `G${n}`,
    last_name: 'Test',
    role: 'guest',
    side: 'bride',
    rsvp_status: 'pending',
    entry_source: 'host',
    passed_away: false,
    invitation_sent_at: '2026-10-01T00:00:00Z',
    plus_one_count: 0,
    ...over,
  }) as unknown as GuestRow;

/** Every shape that could split the two definitions apart. */
const ROWS: GuestRow[] = [
  g({ role: 'bride', rsvp_status: 'attending' }),
  g({ role: 'groom', rsvp_status: 'pending' }),
  g({ rsvp_status: 'attending' }),
  g({ rsvp_status: 'attending' }),
  g({ rsvp_status: 'pending' }), // invited, silent
  g({ rsvp_status: 'pending' }),
  g({ rsvp_status: 'pending', invitation_sent_at: null }), // not yet invited — has not answered either
  g({ rsvp_status: 'maybe' }),
  g({ rsvp_status: 'declined' }),
  g({ rsvp_status: 'pending', entry_source: REQUEST_ENTRY_SOURCE }), // a request: on the page, in no count
  g({ rsvp_status: 'pending', passed_away: true }),
];
const FACTS: RosterFacts = { hasSides: true, groupsOf: () => [], tableOf: () => null };

test('2 · the tile counts exactly the rows its filter shows — coming and no reply', () => {
  const stats = rosterStats(ROWS);
  const coming = ROWS.filter((r) => rosterSearchMatches('coming', r, FACTS));
  const noReply = ROWS.filter((r) => rosterSearchMatches('no reply', r, FACTS));
  assert.equal(coming.length, stats.yes, `"coming" shows ${coming.length} rows; the tile says ${stats.yes}`);
  assert.equal(noReply.length, stats.none, `"no reply" shows ${noReply.length} rows; the tile says ${stats.none}`);
  // The owner's words (2026-12-02, superseding 2026-10-07): "invited guests only everywhere" — the two invited, silent
  // guests; never the guest not yet invited (they are "to invite"), never the couple.
  assert.equal(stats.none, 2);
  assert.ok(noReply.every((r) => r.invitation_sent_at), 'a guest never invited is counted as "no reply"');
  assert.ok(noReply.every((r) => r.role !== 'bride' && r.role !== 'groom'), 'the couple are not asked');
  // …and Home's own facts state those same numbers.
  const facts = homeFacts({
    eventDate: null,
    precision: 'day',
    timezone: 'Asia/Manila',
    guests: { stats: computeGuestStats(ROWS), measured: true, noReply: stats.none, coming: stats.yes },
    money: 'hidden',
  });
  assert.equal(facts.figures.noReply, noReply.length);
  assert.equal(facts.figures.coming, coming.length, 'Home\'s "coming" is the list\'s attending');
});

test('2b · Home states the counts it is HANDED — the list\'s own, never a second count of its own', () => {
  // A stats object that DISAGREES with the list's counts: the tiles must print the list's.
  const other = { ...computeGuestStats(ROWS), attending: 41, pending: 17 };
  const facts = homeFacts({
    eventDate: null,
    precision: 'day',
    timezone: 'Asia/Manila',
    guests: { stats: other, measured: true, noReply: 3, coming: 3 },
    money: 'hidden',
  });
  assert.equal(facts.figures.coming, 3, 'COMING came from a second count, not the list\'s');
  assert.equal(facts.coming, '3');
  assert.equal(facts.figures.noReply, 3, 'NO REPLY came from a second count, not the list\'s');
  // A refused read is still "—", never the handed number and never 0.
  const refused = homeFacts({
    eventDate: null,
    precision: 'day',
    timezone: 'Asia/Manila',
    guests: { stats: computeGuestStats([]), measured: false, noReply: 0, coming: 0 },
    money: 'hidden',
  });
  assert.equal(refused.figures.coming, null);
  assert.equal(refused.figures.noReply, null);
  assert.equal(refused.coming, '—');
  assert.equal(refused.noReply, '—');
});

test('1 · COMING opens the list filtered to coming, NO REPLY to no reply, CAN\'T COME to declined — on the one Guests widget', async () => {
  // RE-AIMED 2026-10-24: the two guest tiles became the ONE Guests widget (owner: "one widget per destination"); each
  // of its faces opens the exact list it counts — the tile's faces on the phone, the card's figures from md up.
  const { HomeFirstScreen } = await import('./_components/home-first-screen');
  const control = fixtureControl('e1', { next: pickHomeNext({ guide: null, hasDate: true, guests: { total: 9, unsent: 0 }, noun: 'wedding', papicReady: false, aiOffer: false }) });
  const today = renderToStaticMarkup(
    React.createElement(HomeFirstScreen, { eventId: 'e1', cover: { eyebrow: 'Wedding', name: 'A & B' }, next: control.next, control, services: [] } as never),
  );
  // 🔢 Today's "coming" (1 Dec 2026) opens the list filtered to coming.
  assert.match(today, /<a class="hc-ecard-num" data-home-card-number="coming"[^>]*href="\/dashboard\/e1\/guests\?q=coming"/, 'Today’s "coming" does not open the coming list');
  await loadHome();
  const html = drawBoard({ control });
  // 🌐 23 Nov 2026 (owner, v5 drawing in the website look): the phone's tile is retired — the card's figures (chips on
  // the page) are the ONE copy at every width, and each opens the exact list it counts.
  assert.equal(html.split('data-home-tile="guests"').length - 1, 0, 'the retired Guests tile is back');
  const at = html.indexOf('data-home-card-key="guests"');
  assert.ok(at > 0, 'the Guests card is not drawn');
  const card = html.slice(at, html.indexOf('data-home-card-key="', at + 20));
  const figure = (word: string) => card.match(new RegExp(`<a class="hc-fig[^"]*" href="([^"]*)"[^>]*>(?:(?!</a>)[\\s\\S])*?${word}</a>`))?.[1]?.replace(/&amp;/g, '&') ?? null;
  assert.equal(figure('coming'), '/dashboard/e1/guests?q=coming');
  assert.equal(figure('no reply'), '/dashboard/e1/guests?q=no+reply');
  assert.equal(figure('can’t come'), '/dashboard/e1/guests?q=declined');
  assert.equal(new URLSearchParams('q=no+reply').get('q'), 'no reply', 'the page reads the words the search understands');
});

test('3 · the page hands Home the Guests list\'s own counts — one rosterStats call', () => {
  // Home = the page + the event's one Today reader (`lib/event-today-read.server.ts`).
  const page =
    stripComments(readFileSync(join(HERE, 'page.tsx'), 'utf8')) +
    stripComments(readFileSync(join(HERE, '..', '..', '..', 'lib', 'event-today-read.server.ts'), 'utf8'));
  assert.match(page, /const homeRoster = rosterStats\(guests\);/, 'Home does not read the Guests list\'s own counts');
  assert.match(
    page,
    /guests: \{ stats: guestStats, measured: guestsMeasured, noReply: homeRoster\.none, coming: homeRoster\.yes \}/,
    'a tile is fed by something other than the one rosterStats call',
  );
  assert.match(page, /roster: guestsMeasured \? homeRoster : null,/, 'the Guests widget is fed by something other than the one rosterStats call');
  assert.equal(page.match(/rosterStats\(/g)?.length, 1, 'Home calls rosterStats more than once — two counts of one list');
  const guestsPage = stripComments(readFileSync(join(HERE, 'guests', 'page.tsx'), 'utf8'));
  assert.match(guestsPage, /initialQuery=\{[^}]*search\.q/, 'the Guests page seeds its search box from ?q=');
});
