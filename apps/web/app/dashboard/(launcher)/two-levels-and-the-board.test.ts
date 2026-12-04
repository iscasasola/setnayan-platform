/**
 * two-levels-and-the-board.test.ts — the menu says which level you are on, and
 * finished events have their own place.
 *
 * ─── THE THREE THINGS THIS HOLDS ────────────────────────────────────────────
 *
 * 1 · BOTH SHELVES ALWAYS EXIST. A finished event used to hide behind a
 *     `?show=all` query param, and prod held exactly one: a wedding whose day
 *     had passed. **A thing you have to switch on reads as a thing that might
 *     not be there** — and what was behind it is somebody's memories. Owner
 *     2026-08-13: Coming up and Finished, two always-present sections.
 *
 * 2 · A CARD SAYS WHICH SIDE OF THE EVENT YOU ARE ON, AND GOES SOMEWHERE THAT
 *     ADMITS YOU. `/dashboard/[eventId]` admits `member_type = 'couple'` ONLY
 *     (app/dashboard/[eventId]/layout.tsx). Now that invited events reach the
 *     board, a hardcoded `/dashboard/${event_id}` on any card is a 404 shown to
 *     somebody who was told they belong — the exact harm Session 8 found on an
 *     Alaala card on 2026-08-12 and deliberately did not propagate.
 *
 * 3 · A TAB PRESS NEVER DROPS WHICH EVENT YOU ARE IN, and creating a trip is
 *     never refused. Both were already true; nothing guarded either.
 *
 * ─── WHY BOTH A BEHAVIOUR HALF AND A SOURCE HALF ────────────────────────────
 * 🔑 TESTING THE PRIMITIVE IS NOT TESTING THE CALLER. `lib/event-board.ts` is
 * pure and exercised for real below — but a page that stops CALLING it fails
 * nothing, and that is precisely how a control disappears. So every pure
 * assertion has a source-anchored twin proving the launcher still renders it.
 *
 * Every source assertion runs over `stripComments` output and is anchored to the
 * ACT (a rendered element, a called helper) rather than to a bare identifier —
 * a mention in a comment or an unused import must never satisfy it. Each one was
 * mutation-checked with its occurrence count printed before → after.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '@/lib/strip-comments';
import type { EventWithRole } from '@/lib/events';
import {
  eventBoardHref,
  eventStance,
  isFinishedEvent,
  landingJumpTarget,
  splitFinishedByStory,
  mergeBoardMemberships,
  splitEventBoard,
  stanceLabel,
} from '@/lib/event-board';
import { buildCustomerNavGroups } from '../[eventId]/_components/customer-nav-config';
import { buildCustomerMenuTree } from '@/lib/customer-menu';
import {
  findBlockingLifeEvent,
  isGatedLifeType,
  type LifeEventRow,
} from '@/lib/life-event-gate';

const HERE = dirname(fileURLToPath(import.meta.url));
const LAUNCHER = resolve(HERE, '..', '..', '(hub)', 'dashboard', 'page.tsx');
/** The Yours list (simpler My Home, 2 Dec 2026): its view, its list and its pure rules. */
const VIEW = resolve(HERE, '_components', 'unihome.tsx');
const LIST = resolve(HERE, '_components', 'yours-list.tsx');
const UNIHOME_LIB = resolve(HERE, '..', '..', '..', 'lib', 'unihome.ts');
const AUTOSURFACED = resolve(
  HERE,
  '..',
  '(account)',
  '_components',
  'autosurfaced-events.tsx',
);
const PICKER = resolve(
  HERE,
  '..',
  '(account)',
  'create-event',
  '_components',
  'event-type-picker.tsx',
);

const read = (p: string) => stripComments(readFileSync(p, 'utf8'));
const launcher = () => read(LAUNCHER);
/** The card SHELL (link-or-inert, `CardShell`) moved to the collection card
 *  2026-09-24 — the standard's step 1. The launcher fills its slots. */
const COLLECTION_CARD = resolve(HERE, '..', '..', '_components', 'collection-card.tsx');
const collectionCard = () => read(COLLECTION_CARD);

/** Count non-overlapping matches — the number a mutation run has to move. */
function count(src: string, re: RegExp): number {
  return (src.match(new RegExp(re.source, re.flags.replace('g', '') + 'g')) ?? [])
    .length;
}

/**
 * The body of one top-level `function NAME(...)` declaration.
 *
 * 🔑 WHY THIS EXISTS, MEASURED. The first cut of this file asserted
 * `count(stanceLabel(stance)) >= 2` across the WHOLE launcher — and there are
 * THREE call sites, because `StanceChip` uses the helper too. Deleting the stance
 * line out of the phone chip left two, and the guard stayed GREEN. A file-level
 * count cannot tell you WHICH component still renders a thing; slicing to the
 * component can. (Same family as the guard that matched a file-level substring
 * so an import exempted the file.)
 */
function fnBody(src: string, name: string): string {
  const start = src.indexOf(`function ${name}(`);
  assert.notEqual(
    start,
    -1,
    `Component ${name} is gone from the launcher — re-read this test before ` +
      'regenerating anything.',
  );
  const rest = src.slice(start + 1);
  const next = rest.search(/\nfunction \w/);
  return next === -1 ? rest : rest.slice(0, next);
}

/**
 * The body of a `<section id="NAME">` … `</section>` block, by brace-free
 * scanning from the opening tag to the matching closing tag at the same depth.
 */
function sectionBody(src: string, id: string): string {
  const open = src.indexOf(`id="${id}"`);
  assert.notEqual(open, -1, `<section id="${id}"> is gone from the launcher.`);
  const from = src.lastIndexOf('<section', open);
  let depth = 0;
  let i = from;
  while (i < src.length) {
    if (src.startsWith('<section', i)) depth++;
    else if (src.startsWith('</section>', i)) {
      depth--;
      if (depth === 0) return src.slice(from, i + 10);
    }
    i++;
  }
  assert.fail(`<section id="${id}"> is never closed.`);
}

const TODAY = '2026-08-13';

function ev(over: Partial<EventWithRole> & { event_id: string }): EventWithRole {
  return {
    public_id: `S89E-${over.event_id}`,
    event_type: 'wedding',
    display_name: over.event_id,
    event_date: null,
    is_primary: false,
    archived: false,
    venue_name: null,
    venue_address: null,
    monogram_text: null,
    monogram_color: null,
    concierge_status: null,
    member_type: 'couple',
    ...over,
  } as EventWithRole;
}

// ── 1 · THE TWO SHELVES ─────────────────────────────────────────────────────

test('a past event goes to Finished, an upcoming one to Coming up', () => {
  const { comingUp, finished } = splitEventBoard(
    [
      ev({ event_id: 'past', event_date: '2026-08-01' }),
      ev({ event_id: 'soon', event_date: '2026-12-18' }),
    ],
    TODAY,
  );
  assert.deepEqual(comingUp.map((e) => e.event_id), ['soon']);
  assert.deepEqual(finished.map((e) => e.event_id), ['past']);
});

test('an event happening TODAY in Manila is not finished yet', () => {
  // 🔑 The boundary is a PH CALENDAR DAY, never an instant. A wedding is not
  // "celebrated" at 8am on its own morning because UTC still says yesterday.
  assert.equal(isFinishedEvent({ event_date: TODAY, archived: false }, TODAY), false);
  assert.equal(
    isFinishedEvent({ event_date: '2026-08-12', archived: false }, TODAY),
    true,
  );
});

test('an archived event is Finished whatever its date says', () => {
  const { comingUp, finished } = splitEventBoard(
    [ev({ event_id: 'shelved', event_date: '2027-01-01', archived: true })],
    TODAY,
  );
  assert.deepEqual(comingUp, []);
  assert.deepEqual(finished.map((e) => e.event_id), ['shelved']);
});

test('an UNDATED event sits at the TAIL of Coming up — never on Finished', () => {
  // "Date to be set" is a real state, not a missing value. An event with no
  // locked date has certainly not happened, so it cannot be a memory.
  const { comingUp, finished } = splitEventBoard(
    [
      ev({ event_id: 'undated', event_date: null }),
      ev({ event_id: 'far', event_date: '2027-06-01' }),
      ev({ event_id: 'near', event_date: '2026-09-19' }),
    ],
    TODAY,
  );
  assert.deepEqual(
    comingUp.map((e) => e.event_id),
    ['far', 'near', 'undated'],
    'Coming up must run date DESCENDING with the undated event LAST.',
  );
  assert.deepEqual(finished, []);
});

test('Finished runs most-recent-past first', () => {
  const { finished } = splitEventBoard(
    [
      ev({ event_id: 'older', event_date: '2024-02-02' }),
      ev({ event_id: 'recent', event_date: '2026-08-01' }),
    ],
    TODAY,
  );
  assert.deepEqual(finished.map((e) => e.event_id), ['recent', 'older']);
});

test('the board carries organiser + helper + invited rows and nothing else', () => {
  const { comingUp } = splitEventBoard(
    [
      ev({ event_id: 'mine', member_type: 'couple', event_date: '2026-12-18' }),
      ev({ event_id: 'theirs', member_type: 'guest', event_date: '2026-12-12' }),
      ev({ event_id: 'shop', member_type: 'vendor', event_date: '2026-11-11' }),
      ev({ event_id: 'coord', member_type: 'coordinator', event_date: '2026-10-10' }),
    ],
    TODAY,
  );
  assert.deepEqual(
    comingUp.map((e) => e.event_id).sort(),
    ['coord', 'mine', 'theirs'],
    'A vendor booking is not this board (the shop console is its door). A ' +
      'coordinator row IS a live helper seat (minted only by sync_delegate_membership) ' +
      '— before 2026-09-29 it was dropped here and the helper’s event was on no board.',
  );
});

// ── 2 · STANCE, AND THE DOOR IT DECIDES ─────────────────────────────────────

test('an INVITED card never points into the couple dashboard', () => {
  // THE 404 ASSERTION. /dashboard/[eventId] admits member_type='couple' only.
  const href = eventBoardHref({
    event_id: 'abc',
    slug: 'maria-and-jose',
    member_type: 'guest',
  });
  assert.equal(href, '/maria-and-jose');
  assert.ok(
    !href!.startsWith('/dashboard'),
    'An invited person was sent into the organiser dashboard, which 404s for them.',
  );
});

test('an invited card carries NO side effect — see the sibling guard', () => {
  // 🚨 A first cut pointed this at a `/{slug}/enter` GET handler that minted the
  // guest cookie, and a <Link> PREFETCHES: a card scrolling into view rewrote
  // which wedding the single-event cookie named. The rule — a card's destination
  // must be a page, never a route handler — is asserted in
  // app/[slug]/an-invited-person-is-recognised.test.ts, which resolves the href
  // to a file. Here we only pin the value.
  assert.equal(
    eventBoardHref({ event_id: 'abc', slug: 'cale-ice', member_type: 'guest' }),
    '/cale-ice',
  );
});

test('an organiser card opens the event dashboard', () => {
  assert.equal(
    eventBoardHref({ event_id: 'abc', slug: 'x', member_type: 'couple' }),
    '/dashboard/abc',
  );
});

test('an invited event with no public page yet gets NO link, not a broken one', () => {
  // 🪤 One prod event has a NULL slug today — and it is the finished one.
  for (const slug of [null, undefined, '   ']) {
    assert.equal(
      eventBoardHref({ event_id: 'abc', slug, member_type: 'guest' }),
      null,
      `slug ${JSON.stringify(slug)} must yield null, never "/null" or "/undefined".`,
    );
  }
});

test('the three stances read as three different sentences', () => {
  const organiser = stanceLabel('organiser');
  const invited = stanceLabel('invited');
  const helper = stanceLabel('helper');
  assert.ok(organiser.length > 0 && invited.length > 0 && helper.length > 0);
  assert.equal(new Set([organiser, invited, helper]).size, 3);
  // Owner 2026-09-28, verbatim wording for a Limited helper's card.
  assert.equal(helper, 'You help with this');
  assert.equal(eventStance('coordinator'), 'helper');
  assert.equal(eventStance('vendor'), null);
});

test('a helper seat outranks an invitation and yields to the organiser', () => {
  const helperOverGuest = mergeBoardMemberships(
    [],
    [ev({ event_id: 'e1', member_type: 'guest' })],
    [ev({ event_id: 'e1', member_type: 'coordinator' })],
  );
  assert.deepEqual(helperOverGuest.map((e) => e.member_type), ['coordinator']);
  const organiserOverHelper = mergeBoardMemberships(
    [ev({ event_id: 'e1', member_type: 'couple' })],
    [],
    [ev({ event_id: 'e1', member_type: 'coordinator' })],
  );
  assert.deepEqual(organiserOverHelper.map((e) => e.member_type), ['couple']);
});

test('a lone helper card never auto-jumps into the dashboard', () => {
  // The landing jump is for a person with ONE event of their OWN. A helper
  // lands on the board and presses the card — the chip says what it is first.
  assert.equal(
    landingJumpTarget([ev({ event_id: 'h', member_type: 'coordinator', event_date: '2026-12-12' })], TODAY),
    null,
  );
});

test('holding both memberships on one event resolves to the organiser', () => {
  const merged = mergeBoardMemberships(
    [ev({ event_id: 'e1', member_type: 'couple' })],
    [ev({ event_id: 'e1', member_type: 'guest' })],
  );
  assert.equal(merged.length, 1, 'The event was listed twice.');
  assert.equal(merged[0]!.member_type, 'couple');
});

// ── 3 · THE CALLER — the launcher actually renders all of it ────────────────
/*
  ⚖ RE-AIMED 2 Dec 2026 (simpler My Home, drawing `prototypes/my_home_simpler_2026-12-02/`, owner DECISION_LOG
  2026-12-02 "MY HOME SIMPLER: YES TO ALL 10"). The board's five shelves are ONE list now, Yours (frame 1). What each
  check below held, and where it lives now:
    · "every shelf, always" → every event lands on Yours in exactly one phase, and every phase has its own Show
      (frame 3). ⚠ Celebrated events are no longer drawn at rest: they are under Show › Celebrated (and `#finished`
      opens it). That is the drawing's call, and the 13 Aug "two always-present shelves" wording is superseded by it.
    · the Untold card → the story page: retired here — Untold · Told moved to ⚙ › Your story (map card).
    · "a card with nowhere to go SAYS SO": the row with no destination is drawn as a fact, never a dead door (no link,
      no chevron); it says "You’re invited" but no longer the reason. Flagged in the hand-over.
    · the stance, the one door derivation, and the invited memberships: unchanged, on the Yours row.
*/

test('the launcher renders EVERY shelf, always', () => {
  const page = launcher();
  // Every membership's events are split by the board's own pure rules, and every phase reaches the list.
  for (const phase of ['happeningNow', 'planning', 'celebrated', 'putAway']) {
    assert.match(page, new RegExp(`\\.\\.\\.${phase}\\.map\\(\\(e\\) => \\(\\{ e, phase:`), `the ${phase} events never reach the Yours list`);
  }
  assert.match(page, /const celebrated = boardFinished\(finished\);/, 'the finished events are not all kept');
  // Each phase has its own Show, so none can be lost behind the default view.
  const lib = read(UNIHOME_LIB);
  assert.match(lib, /case 'celebrated':\s*return r\.phase === 'celebrated';/, 'Celebrated has no Show — the memories have no way in');
  assert.match(lib, /case 'putaway':\s*return r\.phase === 'putaway';/, 'Put away has no Show');
  assert.match(lib, /if \(h === 'finished' \|\| h === 'celebrated'\) return \{ show: 'celebrated' \};/, '`#finished` no longer opens Celebrated');
});

test('NOTHING gates the finished shelf behind a query param', () => {
  // The old `?show=all` toggle in front of the finished cards must not return on the SERVER: what the list shows is
  // the viewer's Show & sort choice, never a read that leaves events out.
  const page = launcher();
  assert.equal(count(page, /\bshowAll\b/), 0, 'A `showAll` gate is back on the launcher.');
  assert.equal(count(page, /show=all/), 0, 'The `?show=all` destination is back.');
  assert.doesNotMatch(page, /\.filter\([^)]*initial\.show/, 'Home filters the rows on the server by the Show — a reload can drop events');
  assert.match(page, /rows: ordered\.map\(toCard\),/, 'not every event reaches the list');
});

test('the finished cards are gated by NOTHING except emptiness', () => {
  // On the list, a Show with nothing in it says so plainly — never a silent blank where memories should be.
  const list = read(LIST);
  assert.match(list, /title=\{q\.trim\(\) \? `Nothing matches “\$\{q\.trim\(\)\}”` : `Nothing under \$\{YOURS_SHOW_WORD\[show\]\}`\}/, 'an empty Show draws nothing at all');
  assert.equal(count(list, /\{list\.map\(\(r\) =>/), 1, 'the rows render twice, or not at all');
});

test('every finished celebration is on exactly one shelf', () => {
  // The split is only safe because it is EXHAUSTIVE: unmeasured puts everything
  // on the first shelf, measured puts each event on exactly one of the two.
  // Proven on the function, not on the markup.
  const finished = [
    { event_id: 'a', member_type: 'couple' },
    { event_id: 'b', member_type: 'couple' },
  ] as never as Parameters<typeof splitFinishedByStory>[0];
  for (const ids of [null, new Set<string>(), new Set(['a']), new Set(['a', 'b'])]) {
    const { unpublished, published } = splitFinishedByStory(finished, ids);
    assert.deepEqual(
      [...unpublished, ...published].map((e) => e.event_id).sort(),
      ['a', 'b'],
      'A finished celebration fell off the board entirely.',
    );
  }
});

test('the empty Finished shelf explains the shelf and claims no zero', () => {
  // `fetchUserEvents` graceful-degrades to [] on every error, so an empty Show cannot be told apart from a refused
  // read — the list says which it is (the unread line), and no measured count of hidden events is ever printed.
  const list = read(LIST);
  assert.match(list, /Couldn’t read all your events just now/, 'a refused read looks like an empty list');
  assert.equal(count(launcher() + list, /finished events? hidden/), 0, 'A measured count of finished events is being printed again.');
});

test('no card on the board hardcodes the organiser dashboard path', () => {
  const page = launcher();
  assert.equal(count(page, /`\/dashboard\/\$\{e(vent)?\.event_id\}`/), 0, 'A row hardcodes `/dashboard/${event_id}` again.');
  assert.match(
    fnBody(page, 'deriveEventView'),
    /const href = eventBoardHref\(event\);/,
    'deriveEventView stopped deriving the destination, so the row and its status line can drift apart again.',
  );
  assert.match(page, /dashboardHref: stance === 'invited' \? null : v\.href,/, 'a Yours row does not take its door from the one derivation');
});

test('a card with nowhere to go SAYS SO, on every shelf', () => {
  const page = launcher();
  assert.match(
    fnBody(page, 'deriveEventView'),
    /const closedReason =\s*href === null && invited/,
    'The reason a row cannot be opened is derived from something other than "it has no destination".',
  );
  // The row with no destination is a FACT, not a door: no link, no chevron that leads nowhere.
  const view = read(VIEW);
  const row = fnBody(view, 'EventRow');
  const tail = row.slice(row.indexOf('if (card.hubUrl) {'));
  assert.match(tail, /<div className=\{u\.rowLink\} data-yours-static-row="">/, 'a row with nowhere to go became a link');
  assert.doesNotMatch(tail.slice(tail.indexOf('data-yours-static-row')), /ChevronRight/, 'a row with nowhere to go grew a chevron');
});

test('CardShell actually renders a LINK when there is a destination', () => {
  const body = fnBody(collectionCard(), 'CardShell');
  assert.match(
    body,
    /<Link href=\{href\} className=\{className\} style=\{style\}>/,
    'CardShell stopped rendering a <Link>.',
  );
  assert.match(body, /if \(!href\) \{/, 'CardShell no longer distinguishes "has a destination" from "does not".');
  // The Yours row: with a dashboard it is a link (or the menu's link); invited with a hub, the hub.
  const view = read(VIEW);
  assert.match(fnBody(view, 'Pressable'), /<Link href=\{card\.dashboardHref\} className=\{u\.rowLink\}>/, 'a row with a dashboard is not a link');
  assert.match(fnBody(view, 'EventRow'), /<a href=\{card\.hubUrl\} className=\{u\.rowLink\}/, 'an invited row with a hub is not a link');
});

test('a card with no destination is inert to look at, not just to press', () => {
  // 🚨 The first cut passed the caller's className straight to the <div>, and it
  // carries `sn-press` (:active scale 0.97) and `sn-lift-4` (:hover translateY).
  // Both are plain class selectors in globals.css, so they fire on a div exactly
  // as on a link: the card lifted under the pointer and squashed under the
  // finger, then did nothing. A control that animates has promised something.
  const body = fnBody(collectionCard(), 'CardShell');
  assert.match(
    body,
    /PRESSABLE_CLASSES/,
    'CardShell stopped stripping the press/hover affordances from a linkless card.',
  );
  // Anchored to the ACT (the named list is consulted by the strip), not to the
  // exact formatting of the expression — a prettier run must not break CI.
  assert.match(
    body,
    /\.filter\([\s\S]{0,200}?PRESSABLE_CLASSES as readonly string\[\]\)\.includes\(c\)/,
    'The affordance strip is gone or no longer consults PRESSABLE_CLASSES.',
  );
  assert.match(
    collectionCard(),
    /const PRESSABLE_CLASSES = \['sn-press', 'sn-lift-4'\] as const;/,
    'The affordance list changed. Every class that makes a card LOOK pressable ' +
      'must be in it, or a dead card animates again.',
  );
});

test('every card names the stance — checked per component, not per file', () => {
  const view = read(VIEW);
  assert.match(fnBody(view, 'Hero'), /\{stanceLabel\(card\.stance\)\}/, 'The photo stopped naming the stance.');
  const row = fnBody(view, 'EventRow');
  assert.match(row, /You help/, 'A helper row stopped naming the stance.');
  assert.match(row, /You’re invited/, 'An invited row stopped naming the stance.');
});

test('the launcher asks for the invited memberships at all', () => {
  const page = launcher();
  assert.match(page, /fetchUserEventsOrReconnect\(supabase, userId, m\)/, 'The launcher no longer reads memberships through the one helper.');
  assert.match(page, /membership\('guest'\)/, 'The launcher no longer reads guest memberships.');
});

test('the invited memberships are actually PUT ON the board', () => {
  const src = launcher();
  assert.match(
    src,
    /const boardEvents = mergeBoardMemberships\(organiserEvents, invitedEvents, helpingEvents\);/,
    'The invited or helper rows are read and then discarded.',
  );
  assert.match(src, /splitEventBoard\(boardEvents, todayISO\)/, 'The list is split from something other than the merged set.');
});

test('the ⌘K index cannot offer a dead jump', () => {
  /*
    🪤 THIS GUARD READ THE WRONG FILE FOR ONE COMMIT, AND THAT IS THE LESSON.
    The index it protects moved on 2026-08-14 — out of `(launcher)/page.tsx`
    and into `_components/frontdoor/command-data.ts`, because the shared top
    bar renders the palette on all five signed-in trees and two builders would
    have listed different things on /dashboard than inside a wedding. Left
    pointed here the guard would have gone green over a file that no longer
    contains an index at all: a guard reading a file that cannot contain the
    defect is decoration.

    🔑 WHAT IT PROTECTS IS UNCHANGED AND IS NOT NEGOTIABLE. The couple
    dashboard admits ORGANISERS ONLY, so an index that derives
    `/dashboard/${event_id}` puts a 404 behind a search result offered to the
    very person who was just told they belong. `lib/event-board.ts` is the only
    authority on where a membership may go — see
    [[project_setnayan_guest_doors_are_not_dashboards]], where this rule has
    now been broken NINE times across four PRs.
  */
  const src = readFileSync(
    resolve(HERE, '..', '..', '_components', 'frontdoor', 'command-data.ts'),
    'utf8',
  );
  assert.ok(
    src.length > 500,
    'command-data.ts is missing or a stub — every assertion below would pass ' +
      'vacuously. The index has moved again; follow it, do not delete this.',
  );
  assert.match(
    src,
    /\.map\(\(e\) => \(\{ e, href: eventBoardHref\(e\) \}\)\)/,
    'The search index went back to deriving its own href.',
  );
  assert.match(
    src,
    /\.filter\(\(x\): x is \{ e: EventWithRole; href: string \}/,
    'The search index stopped dropping events with nowhere to go, so it can list a ' +
      'result that opens onto nothing.',
  );
  // …and the launcher must NOT have grown a second index back.
  assert.doesNotMatch(
    launcher(),
    /const commandItems: HomeCommandItem\[\]/,
    'The launcher is building its own palette index again, beside the shared ' +
      'one. Two builders is two answers to one question.',
  );
});

test('the auto-surfaced "you were added" row routes a GUEST correctly', () => {
  // Every row there is a member_type='guest' membership. It linked into the
  // couple dashboard — a 404 for every person it was ever shown to.
  const src = read(AUTOSURFACED);
  assert.equal(
    count(src, /href=\{`\/dashboard\/\$\{event\.event_id\}`\}/),
    0,
    'The auto-surfaced row hardcodes the organiser dashboard again — a guaranteed ' +
      '404 for the guest it is shown to.',
  );
  assert.match(
    src,
    /eventBoardHref\(event\)/,
    'The auto-surfaced row no longer resolves its destination through eventBoardHref.',
  );
});

// ── 4 · OPENING AN EVENT NEVER DROPS WHICH EVENT YOU ARE IN ─────────────────

test('every rail destination stays inside the event you opened', () => {
  const groups = buildCustomerNavGroups('EVT123', { websiteEnabled: true });
  const items = groups.flatMap((g) => g.items);
  assert.ok(items.length >= 5, 'The event rail lost destinations.');
  for (const item of items) {
    assert.ok(
      item.href.startsWith('/dashboard/EVT123'),
      `Rail item "${item.key}" points at ${item.href} — outside the event, so a tab ` +
        'press would drop which event you are in.',
    );
    if (item.matchPrefix && item.matchPrefix !== '__home__') {
      assert.ok(
        item.matchPrefix.startsWith('/dashboard/EVT123'),
        `Rail item "${item.key}" highlights on ${item.matchPrefix}, outside the event.`,
      );
    }
  }
});

test('the event rail is the one tree — five rows (Stage D; More left 22 Oct 2026; Memories joined 23 Oct)', () => {
  /*
    🔄 2026-09-29 — Stage D (owner: *"so basically. this is what an event
    needs. Guestlist · Your Team · Event Hub Maker · Our Services"*). The
    "by moment" sections (2026-09-24) became ONE list of five rows (the
    interim Seat plan row left in train n — its Details home is on main).
    Every key is the key it was; only
    the words moved (Overview → Home, Guests → Guest list, Suite → Our
    Services).
  */
  const groups = buildCustomerNavGroups('EVT123', { websiteEnabled: true });
  const keysByGroup = Object.fromEntries(
    groups.map((g) => [g.key, g.items.map((i) => i.key)]),
  );
  assert.deepEqual(groups.map((g) => g.key), ['event', 'pillars']);
  assert.deepEqual(keysByGroup.event, ['personalization']);
  // More Services left the rail with the bar's More (owner 22 Oct 2026, "Yes remove more"); Memories joined after
  // Hub (owner 23 Oct 2026, prototypes/event_bar_memories_tab_2026-10-23.html).
  // Memories before Hub (THE ONE BUILD, owner 7 Nov 2026 — spec §9 #3).
  assert.deepEqual(keysByGroup.pillars, ['home', 'guests', 'explore', 'memories', 'launch']);
  /*
    🚨 PERSONALIZATION AND HOSTS WERE ADDED 2026-08-18 BECAUSE THEY HAD NO DOOR.
    🔑 A LINK IN A COMPONENT NOBODY MOUNTS IS NOT A LINK. Personalization —
    renamed Details, drawn as the event's name row — stays in the EVENT's own
    list. Hosts folded into the Guest list (its parts row was cut in F2), and
    its old address lands there; the Guest list row lights on it.
  */
  const rows = groups.flatMap((g) => g.items);
  const personalization = rows.find((i) => i.key === 'personalization');
  assert.equal(personalization?.href, '/dashboard/EVT123/details');
  assert.equal(personalization?.label, 'Event Details', 'Personalization → Event Details (owner d15, 2026-10-02: "Event Details" everywhere)');
  assert.ok(
    rows.find((i) => i.key === 'guests')?.alsoMatch?.includes('/dashboard/EVT123/hosts'),
    'Hosts has no home on the rail — the Guest list row must claim it',
  );
  /*
    ⏳ REFER A COUPLE → THE ACCOUNT MENU (Stage D). It is no longer an event
    row; the layout hands `referHref` to the account switcher behind the
    programme toggle (held in `the-event-menu-is-one-tree.test.ts`).
  */
  assert.ok(!rows.some((i) => i.key === 'refer'), 'Refer a couple is an event row again');
  /*
    🔒 BUDGET IS NOT A MAIN ROOM (owner 2026-07-10). Since Stage D it is a
    part — never a row, never a phone tab. Since 2026-11-01 it is Home's own
    page (owner: "Okay place it in home"), so Home lights it.
  */
  assert.ok(!rows.some((i) => i.key === 'budget'), 'Budget is a menu row again');
  assert.ok(rows.find((i) => i.key === 'home')?.alsoMatch?.includes('/dashboard/EVT123/budget'));
  assert.ok(
    !buildCustomerMenuTree('EVT123', { websiteEnabled: true }).some((m) => (m.key as string) === 'budget'),
    'Budget was promoted to a bottom-bar tab. The owner removed that on 2026-07-10.',
  );
});

/* ── THE EVENT ROW'S TWO FILES MUST AGREE ─────────────────────────────────
   The account row has had this guard since 2026-08-15, after one row shipped
   wearing two words for three days ("Find a supplier" on `/`, "Marketplace"
   inside the app) because the shell and the nav registry each stayed
   self-consistent while disagreeing with each other.

   The EVENT row had no such guard. Measured 2026-09-06 during the
   Marketplace → Your Team rename: reverting the registry's event label to
   "Marketplace" broke NOTHING — `customer-menu.ts` feeds the phone, the
   registry feeds /admin/menus and the desktop rail, and nothing compared them.
   An admin renaming the row, or a half-applied rename, would ship silently.

   🔑 Same defect class, opposite side of the app. One file cannot see it. */
test('the event row says the same word in customer-menu and in the nav registry', () => {
  const registry = readFileSync(resolve(HERE, '../../../lib/nav-registry-defaults.ts'), 'utf8');
  const entry = /key:\s*"customer\.bottom-nav\.explore"[\s\S]{0,400}?label:\s*"([^"]+)"/.exec(
    registry,
  );
  assert.ok(entry, 'no nav-registry default for customer.bottom-nav.explore');

  const menuLabel = buildCustomerNavGroups('EVT123')
    .flatMap((g) => g.items)
    .find((i) => i.key === 'explore')?.label;

  assert.equal(
    menuLabel,
    entry![1],
    `the phone menu would say "${menuLabel}" and the registry "${entry![1]}" ` +
      'for the SAME row and the SAME destination.',
  );

  // And the sidebar slot must not drift from the bottom-nav slot either.
  const sidebar = /key:\s*"customer\.sidebar\.explore"[\s\S]{0,400}?label:\s*"([^"]+)"/.exec(
    registry,
  );
  assert.ok(sidebar, 'no nav-registry default for customer.sidebar.explore');
  assert.equal(sidebar![1], entry![1], 'the sidebar and bottom-nav slots disagree');
});

test('the Marketplace row is the one the mobile tabs also carry', () => {
  const groups = buildCustomerNavGroups('EVT123');
  const market = groups
    .flatMap((g) => g.items)
    .find((i) => i.key === 'explore');
  assert.equal(market?.href, '/dashboard/EVT123/vendors');
  // EVENT-scoped row → "Suppliers" (owner 2026-10-01, "Home - Guests -
  // Suppliers - Hub - More"; "Your Team" before). The account row (/explore)
  // also says "Suppliers" — inside an event the rail FOCUSES on the event and
  // draws no account rows (2026-09-21), so the two never sit side by side.
  assert.equal(market?.label, 'Suppliers');
});

// ── 5 · CREATING A TRIP IS NEVER REFUSED ────────────────────────────────────

test('ten trips yes — travel is not a gated life type', () => {
  assert.equal(isGatedLifeType('travel'), false);
  const existingTrip: LifeEventRow = {
    event_id: 'trip-1',
    event_type: 'travel',
    display_name: 'Palawan',
    event_date: '2026-12-01',
    archived: false,
    honoree_label: null,
    honoree_dependent_id: null,
    created_at: '2026-08-01T00:00:00Z',
  };
  assert.equal(
    findBlockingLifeEvent([existingTrip], { eventType: 'travel' }, TODAY),
    null,
    'An in-planning trip blocked a second trip. Lifestyle types are UNLIMITED — ' +
      'this is the exact mistake a first draft of the 2026-08-12 drawing made.',
  );
  // …and an admin-created type nobody has taught the gate about fails OPEN.
  assert.equal(isGatedLifeType('brand_new_admin_type'), false);
});

test('two of the same life event still block — the gate is not gutted', () => {
  // The counterpart. Without this, deleting the whole gate passes the test above.
  const existingDebut: LifeEventRow = {
    event_id: 'debut-1',
    event_type: 'debut',
    display_name: 'Ana at 18',
    event_date: '2026-12-01',
    archived: false,
    honoree_label: 'Ana',
    honoree_dependent_id: null,
    created_at: '2026-08-01T00:00:00Z',
  };
  assert.equal(isGatedLifeType('debut'), true);
  assert.ok(
    findBlockingLifeEvent(
      [existingDebut],
      { eventType: 'debut', honoreeLabel: 'ana' },
      TODAY,
    ) !== null,
    'A second in-planning debut for the same honoree is no longer refused.',
  );
});

// ── 6 · THE CREATE GRID HIDES, AND NEVER LOCKS ──────────────────────────────

test('a folded event type is always one tap from being shown', () => {
  // Already shipped — guarded here because "hidden, NEVER locked" is the whole
  // owner ruling (2026-07-17) and a tidy-up that dropped the expander would turn
  // a default into a wall for the debutante planning her own party.
  const src = read(PICKER);
  assert.match(
    src,
    /[Ss]how all event types/,
    'The "show all event types" doorway is gone from the create grid. Hiding debut ' +
      'and christening then becomes a WALL — and a self-planning debutante or an ' +
      'aunt planning her niece\'s day has no record for us to match.',
  );
  assert.match(
    src,
    /\(showAllTypes && mayShowAll\) \|\| hidden\.length === 0/,
    'The create grid no longer un-folds when "show all" is pressed.',
  );
});

// ── 7 · THE HOME HEADER IS ONE LINE ─────────────────────────────────────────

test('home has no greeting eyebrow and no tail hanging off the title', () => {
  // Owner 2026-08-18, on a screenshot of this exact header: "we do not need
  // these. it just eats up space and we want it to be simpler to understand on
  // each page without too much side comments" — and on the target, "look at how
  // apple makes everything simple." The rest of the app's page headers became
  // one row in PR #4557; this one is built differently and was missed by that
  // sweep's lint, whose scope is an `.sn-eye` inside a `<header>`.
  //
  // Both regressions are silent: a greeting line and a grey tail render
  // perfectly, they just put two more things above the thing you came for.
  const src = stripComments(read(LAUNCHER));
  assert.doesNotMatch(
    src,
    /Kumusta,\s*\{greeting\}/,
    'The greeting eyebrow is back above the title. It is the shape the owner ' +
      'pointed at on 2026-08-18 (and the composer that once repeated the name ' +
      'below it is itself retired, 2026-08-20).',
  );
  assert.doesNotMatch(
    src,
    /Pick up where you left off/,
    'The returning-user tail is back. It is decoration hanging off the title — ' +
      'the state the owner actually screenshotted.',
  );
  // NOT a "no <span> in the h1" rule: the point is ONE line, not a ban on markup.
  // ⚠ UPDATED 2026-08-19. This pinned the per-state title
  // `{noEvents ? '…first event.' : 'Where to?'}`. The page is now ONLY events,
  // and the zero-state had to go with the rest: `fetchUserEvents` degrades to
  // `[]` on any error, so "Let's set up your first event." was a claim the page
  // could not stand behind — and on an events-only page it would be the whole
  // screen shown to somebody with six weddings whose read just failed.
  // ⚠ UPDATED 2026-08-20 — the title is UNPAINTED, not deleted (owner:
  // "Remove Your Events on My Events. we don't need that text."). The top bar
  // already names this place, so the visible h1 was the same word twice.
  //
  // The rule this now holds is the one that survived: the page still HAS a
  // name — stripping the h1 outright would leave the document with no heading
  // at all and start the outline at "Coming up" with no parent — and that name
  // still claims nothing about how many events you have, so it stays true when
  // the read fails.
  // ⚖ 2 Dec 2026 (simpler My Home, frame 1): the page's name is the Yours list's own title, "Yours" — and it still
  // claims nothing about how many events you have (the tally is its own line, and says when it could not count).
  const list = read(LIST);
  assert.match(list, /<h1 className=\{u\.yt\}>Yours<\/h1>/, 'Home lost its one name');
  assert.doesNotMatch(list, /Kumusta|Pick up where you left off/, 'a greeting or a tail is back on the Yours title');
  assert.doesNotMatch(
    src,
    /<h1 className="text-\[1\.375rem\]/,
    'The visible page title is back. The owner removed it on 2026-08-20 as a ' +
      'duplicate of the Events nav entry directly above it.',
  );
});
