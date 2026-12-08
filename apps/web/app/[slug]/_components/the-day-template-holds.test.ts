/**
 * THE DAY TEMPLATE HOLDS (owner-approved 8 Dec 2026; drawing PR #8894, `build-sessions/event-hub-day-template-2026-12-08/`
 * PLAN §2–§6, and the walk faults of PR #8891).
 *
 *   1 · Live's order follows the moment (before · during · between · after), and a viewer with no ticket sees the
 *       stream first (owner, question 4).
 *   2 · The moment is read from the program by ONE reader (`dayNowNext` → `dayMomentOf`), and the course being served
 *       is matched to the moment on now (`menuCourseNow`).
 *   3 · My seat · Directions · E-Gifts: a tile whose data is not set is absent; a failed seat read says so.
 *   4 · F1 — no "Watch the event live" card without a stream, and the card lands on the player.
 *   5 · "Today" over the names on the day, and "the details ↓" opens the Details page (F4).
 *   6 · A camera that is off is not there for a guest (owner, question 3); the couple keeps theirs.
 *   7 · F2 — after the day, no Memories tab and no "See the photos" where the page draws no photos.
 *   8 · F6 — a guest who said No is not promised a QR, nor an update the reply form would refuse; F5 — the reply form
 *       names a linked seat by its profile.
 *   9 · The real guest page on the day: the first screen's order, and each removal (the "Live now" box, the second
 *       camera, "You are invited", Our love story, the Details sub-line).
 *
 * Sabotage seen red (restored): `liveOrder`'s no-ticket rule dropped (1 red); `pickHomeSpotlight`'s stream gate
 * dropped (4 red); `storyOffHere`'s `pageStage === 'event'` dropped (9 red); the cover put back on the day (9 red, by the
 * render: "something stands before Now · Next"); the second "Happening now" card put back (9 red, by the source).
 */
/* FIRST: this import brings in the renderer, which installs its seam before anything draws the guest page. */
import { STAGE_CASES, STAGE_WORDS, caseName, renderStagePage, withEveryPart } from '@/lib/stage-pages-fixture';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { dayMomentOf, dayNowNext, liveOrder, menuCourseNow, programLeftFrom, type DayMomentRow } from '@/lib/day-moment';
import { pickHomeSpotlight } from '@/lib/site-body-plan';
import { resolveArrivalAction } from '@/lib/arrival-action';
import { PASS_CARD_CANNOT_COME_LINE, PASS_CARD_DECLINED_LINE, passCardLine } from '@/lib/pass-card';
import { DAY_EYEBROW, dayCoverCard, invitationCard, mastheadEyebrow } from '../_lib/invitation-card';
import { resolveSiteNav } from '../_lib/site-nav';
import { SITE_WATCH_LIVE_ANCHOR } from '../_lib/site-menu';
import { dayQuickRowTiles } from './day-quick-row';

const body = stripComments(readFileSync(join(__dirname, 'site-body.tsx'), 'utf8'));
const TZ = 'Asia/Manila';
/* A stored time is the venue's wall clock parked in UTC: 14:00 "Z" is 2 pm in Manila, which is 06:00 UTC. */
const PROGRAM: DayMomentRow[] = [
  { block_id: 'a', start_at: '2026-12-18T14:00:00Z', end_at: '2026-12-18T15:00:00Z' },
  { block_id: 'b', start_at: '2026-12-18T16:00:00Z', end_at: '2026-12-18T18:00:00Z' },
];
const manila = (hh: number, mm = 0) => Date.UTC(2026, 11, 18, hh - 8, mm);
const momentAt = (nowMs: number) => dayMomentOf(dayNowNext({ blocks: PROGRAM, eventTz: TZ, nowMs, nowTrigger: false }));

test('1 · Live’s order by moment, and the stream first for a viewer with no ticket', () => {
  assert.deepEqual(liveOrder({ moment: 'before', ticketHolder: true }), ['watch', 'directions', 'wear', 'program', 'wall', 'rite', 'message']);
  assert.deepEqual(liveOrder({ moment: 'during', ticketHolder: true }), ['watch', 'menu', 'song', 'wall', 'program', 'rite', 'message']);
  assert.deepEqual(liveOrder({ moment: 'between', ticketHolder: true }), ['wall', 'program', 'watch', 'rite', 'message']);
  assert.deepEqual(liveOrder({ moment: 'after', ticketHolder: true }), ['wall'], 'after the last moment: no stream');
  assert.deepEqual(liveOrder({ moment: 'after', ticketHolder: false }), ['wall'], 'after the last moment: no stream, ticket or none');
  assert.equal(liveOrder({ moment: 'between', ticketHolder: false })[0], 'watch', 'no ticket: the stream leads');
  // …and on the page, for a guest with no ticket, the stream sits ABOVE the first screen, drawn once (#8907 review 1).
  assert.match(body, /const streamLeads = dayTemplate && !dayTicketHolder && liveOrder\(\{ moment: dayMoment, ticketHolder: false \}\)\.includes\('watch'\);/);
  assert.match(body, /\{streamLeads \? liveWatchSection : null\}\s*(?:\{\s*\}\s*)*\{group\(leadTab,/, 'the stream above the first tab’s top');
  assert.match(body, /watch: streamLeads \? null : liveWatchSection,/, 'the stream drawn twice');
  for (const moment of ['before', 'during', 'between', 'after', 'none'] as const) {
    const order = liveOrder({ moment, ticketHolder: false });
    assert.equal(new Set(order).size, order.length, `${moment}: a section twice`);
  }
});

test('2 · the moment comes from the program, and the course being served from the moment on now', () => {
  assert.equal(momentAt(manila(13)), 'before');
  assert.equal(momentAt(manila(14, 30)), 'during');
  assert.equal(momentAt(manila(15, 30)), 'between');
  assert.equal(momentAt(manila(19)), 'after');
  assert.equal(dayMomentOf(dayNowNext({ blocks: [], eventTz: TZ, nowMs: manila(13), nowTrigger: false })), 'none');
  // The program on Live lists what is left: all of it before, from the row on now during, nothing after.
  const left = (ms: number) => programLeftFrom(dayNowNext({ blocks: PROGRAM, eventTz: TZ, nowMs: ms, nowTrigger: false }));
  assert.equal(left(manila(13)), 0);
  assert.equal(left(manila(16, 30)), 1);
  assert.equal(left(manila(19)), PROGRAM.length);

  const menu = [{ title: 'Cocktails', dishes: ['Lumpia'] }, { title: 'Dinner', dishes: ['Lechon', 'Kare-kare'] }, { title: 'Dessert', dishes: [] }];
  assert.equal(menuCourseNow(menu, 'Dinner')?.title, 'Dinner');
  assert.equal(menuCourseNow(menu, 'Dinner is served')?.title, 'Dinner', 'a moment that names the course');
  assert.equal(menuCourseNow(menu, 'Dessert'), null, 'a course with no dishes is no door');
  assert.equal(menuCourseNow(menu, 'First dance'), null);
  assert.equal(menuCourseNow(null, 'Dinner'), null);
});

test('3 · My seat · Directions · E-Gifts: absent when not set, honest when a read failed', () => {
  const venue = { role: 'both', name: 'The Hall', address: '1 Road', latitude: 14.5, longitude: 121 } as never;
  assert.deepEqual(dayQuickRowTiles({ table: '7', seatUnreadable: false, venue, eGiftsHref: '/x/pabuya' }), ['seat', 'directions', 'gifts']);
  assert.deepEqual(dayQuickRowTiles({ table: null, seatUnreadable: true, venue: null, eGiftsHref: null }), ['seat-failed']);
  assert.deepEqual(dayQuickRowTiles({ table: null, seatUnreadable: false, venue: null, eGiftsHref: null }), []);
  // 🎁 A gift read that failed is a tile that says so — never the couple-takes-no-gifts row (#8907 review 1).
  assert.deepEqual(dayQuickRowTiles({ table: null, seatUnreadable: false, venue: null, eGiftsHref: null, eGiftsUnreadable: true }), ['gifts-failed']);
  assert.deepEqual(dayQuickRowTiles({ table: null, seatUnreadable: false, venue: null, eGiftsHref: '/x/pabuya', eGiftsUnreadable: true }), ['gifts']);
  const loaders = stripComments(readFileSync(join(__dirname, '../_lib/loaders.ts'), 'utf8'));
  assert.match(loaders, /egiftsUnreadable: !egifts\.read,/);
  // A failed-read tile is read at arm's length: at least 15 px (`text-sn-lg`), #8907 review 1.
  const retry = stripComments(readFileSync(join(__dirname, 'day-seat-retry.tsx'), 'utf8'));
  assert.match(retry, /<span className="min-w-0 text-sn-lg /);
  assert.doesNotMatch(retry, /text-sn-(?:3xs|2xs|xs|sm|md|base)\b/);
});

test('3b · a failed stream or program read says so — never "no broadcast", never a broken page (#8907 review 1)', () => {
  const loaders = stripComments(readFileSync(join(__dirname, '../_lib/loaders.ts'), 'utf8'));
  assert.match(loaders, /\} catch \{\s*watchLive = null;\s*watchLiveUnreadable = true;\s*\}/, 'a thrown stream read is unreadable');
  assert.match(loaders, /onUnreadable: \(\) => \{\s*watchLiveUnreadable = true;/, 'a refused stream read is unreadable');
  assert.match(loaders, /return \{ scheduleBlocks: \[\], scheduleUnreadable: true \};/, 'a failed program read no longer throws the page');
  const page = stripComments(readFileSync(join(__dirname, '../page.tsx'), 'utf8'));
  for (const flag of ['watchLiveUnreadable', 'scheduleUnreadable', 'liveWallUnreadable']) {
    assert.equal((page.match(new RegExp(`\\b${flag},`, 'g')) ?? []).length, 2, `${flag}: read by the loader and handed to the page`);
  }
  assert.match(body, /\{scheduleUnreadable \? \(/);
  assert.match(body, /\{PROGRAM_UNREADABLE_LINE\}/);
  assert.match(body, /\) : streamUnreadableNote, \{ chapters: true, className: 'space-y-12 scroll-mt-24', id: SITE_WATCH_LIVE_ANCHOR \}\);/);
  assert.match(body, /\) : plan\.liveMediaVisible && streamUnreadableNote \? \(/, 'the no-ticket tree says it too');
});

test('4 · F1: no "Watch the event live" without a stream; with one it lands on the player', () => {
  assert.equal(pickHomeSpotlight('guest', 'event', false), null);
  assert.equal(pickHomeSpotlight('guest', 'event', false, false), null);
  assert.deepEqual(pickHomeSpotlight('guest', 'event', false, true), { kind: 'watch_live' });
  const card = stripComments(readFileSync(join(__dirname, 'spotlight-card.tsx'), 'utf8'));
  assert.match(card, /href: `#\$\{SITE_WATCH_LIVE_ANCHOR\}`/);
  assert.match(body, /id: SITE_WATCH_LIVE_ANCHOR/, 'the player carries the card’s landing');
  assert.match(body, /<section id=\{SITE_WATCH_LIVE_ANCHOR\} className="mt-10 scroll-mt-24">\s*<WatchLiveBlock/, 'the no-ticket tree’s player carries it too');
  assert.match(body, /streamOn: Boolean\(watchLive\)/);
  // The card is drawn on the player's own condition: a stream AND live media this viewer may see (#8907 review 1).
  const plan = stripComments(readFileSync(join(__dirname, '../../../lib/site-body-plan.ts'), 'utf8'));
  assert.match(plan, /Boolean\(input\.streamOn\) && \(identity === 'guest' \|\| liveMediaPublic\),/);
  assert.equal(SITE_WATCH_LIVE_ANCHOR, 'site-watch-live');
});

test('5 · "Today" on the day, and the cover’s link opens Details (F4)', () => {
  const words = { solemn: false, twoPeople: true, eventWord: 'wedding' };
  assert.equal(mastheadEyebrow(words, true), DAY_EYEBROW);
  assert.equal(DAY_EYEBROW, 'Today');
  assert.notEqual(mastheadEyebrow(words), DAY_EYEBROW, 'every other stage keeps its words');
  assert.equal(mastheadEyebrow({ solemn: true }, true), null, 'a wake keeps its quiet masthead');
  const card = invitationCard({ words, firstStartAt: null });
  const day = dayCoverCard(card, '?tab=home');
  assert.equal(day?.eyebrow, DAY_EYEBROW);
  assert.equal(day?.hubHref, '?tab=home');
  assert.equal(dayCoverCard(null, '?tab=home'), null);
  // …and no "Today's programme" press to the one-page `#site-details` the tabbed day does not have (found in this
  // build's own render): on the day template Now · Next is the programme, right under that spot.
  const dayOf = { slug: 'ana', rsvpStatus: 'attending', eventDate: '2026-10-10', today: '2026-10-10', hasPass: false, replyOpen: false } as const;
  assert.equal(resolveArrivalAction({ ...dayOf, programmeHref: null }), null, 'a dead "Today’s programme" press on the day template');
  assert.equal(resolveArrivalAction(dayOf)?.href, '/ana#site-details', 'the one-page hub keeps its programme press');
  assert.equal(resolveArrivalAction({ ...dayOf, hasPass: true, programmeHref: null })?.kind, 'day-of', 'a ticket holder keeps Show my QR');
  const BODY = stripComments(readFileSync(join(__dirname, 'site-body.tsx'), 'utf8'));
  assert.match(BODY, /programmeHref: pageStage === 'event' && !isMakerCanvas \? null : undefined,/);
});

test('6 · a camera that is off is not there for a guest; the couple keeps theirs', () => {
  const nav = (kind: 'guest' | 'couple', hostAllowsCamera: boolean) =>
    resolveSiteNav({
      viewer: { kind } as never,
      phase: 'day',
      hostAllowsCamera,
      anyChapterPublic: false,
      hasWelcome: true,
      liveBroadcast: false,
      tabbed: true,
      destinations: { camera: hostAllowsCamera ? '/papic/guest?from=x' : null, join: '/x/invite' } as never,
    });
  assert.equal(nav('guest', false).find((s) => s.key === 'camera'), undefined, 'no locked Camera slot for a guest');
  assert.equal(nav('guest', true).find((s) => s.key === 'camera')?.state, 'live');
  assert.ok(nav('couple', false).some((s) => s.key === 'camera'), 'the couple still has their camera slot');
});

test('7 · F2: after the day, nothing points at photos the page does not draw', () => {
  const after = (galleryDrawn?: boolean) =>
    resolveSiteNav({
      viewer: { kind: 'guest' },
      phase: 'after',
      hostAllowsCamera: false,
      anyChapterPublic: true,
      memoriesHasPhotos: true,
      galleryDrawn,
      hasWelcome: false,
      liveBroadcast: false,
      tabbed: false,
      destinations: { camera: null, join: '/x/invite' } as never,
    });
  assert.ok(after().some((s) => s.key === 'gallery'), 'precondition: Memories is there when the page draws it');
  assert.equal(after(false).find((s) => s.key === 'gallery'), undefined);
  const seePhotos = (photosHref?: string | null) =>
    resolveArrivalAction({ slug: 'x', rsvpStatus: 'attending', eventDate: '2026-11-01', today: '2026-12-08', photosHref });
  assert.equal(seePhotos()?.label, 'See the photos');
  assert.equal(seePhotos(null), null, 'no "See the photos" to an anchor that is not on the page');
  assert.match(body, /if \(recap && recap\.audience && !storyAudienceAdmits\(recap\.audience, storyViewer\)\)/, 'the bar asks the recap’s own door');
});

test('8 · F6: a guest who said No is promised no QR and no update the form would refuse', () => {
  assert.equal(passCardLine('cannotCome'), PASS_CARD_CANNOT_COME_LINE);
  assert.equal(passCardLine('cannotCome', false), PASS_CARD_DECLINED_LINE);
  assert.doesNotMatch(PASS_CARD_DECLINED_LINE, /update|appear/i);
  const reply = stripComments(readFileSync(join(__dirname, '../invite/reply/page.tsx'), 'utf8'));
  assert.match(reply, /=== 'declined' \? 'Open your invitation' : 'Open your invitation and your QR'/);
  // F5 — the reply form names a linked seat by its PROFILE, as the Event Hub does (never the couple's "Fred Perry").
  assert.match(reply, /const linkedAhead = canvas \? null : linkedNamesOnce\(admin, event\.event_id as string\);/);
  assert.match(reply, /const named = linkedAhead \? wearProfileNames\(\[guest\], await linkedAhead\)\[0\]! : guest;/);
  assert.match(reply, /display_name: \(named\.display_name as string \| null\) \?\? null,\s*first_name: \(named\.first_name/);
});

test('9 · the real guest page on the day: the first screen in order, and every removal', async () => {
  // Source: the removed pieces are not mounted on the day.
  assert.doesNotMatch(body, /<DayOfBanner[^>]*kind="live"/, 'the "Live now" box is gone');
  assert.doesNotMatch(body, /<PapicGuestCapture\b/, 'no second camera on Live');
  assert.match(body, /const guestSpotlight = dayTemplate \? null : plan\.spotlight;/, 'a second "Happening now · Watch live" card on the day');
  assert.match(body, /\{guestSpotlight \? <SpotlightCard spotlight=\{guestSpotlight\}/);
  assert.match(body, /const guestCoverDrawn = !dayTemplate && \(/, 'the cover above the ticket on the day');
  assert.match(body, /const storyOffHere = \(pageStage === 'event' && SCENES_OFF_THE_DAY\.includes\('our_love_story'\)\) \|\|/, 'Our love story leaves the day');

  let days = 0;
  let before = 0;
  for (const c of STAGE_CASES) {
    if (c.arrangement !== 'plain') continue;
    const { html } = await renderStagePage(c, undefined, withEveryPart(c));
    if (c.stage === 'event') {
      assert.doesNotMatch(html, /You are invited/, `${caseName(c)}: "You are invited" on the day`);
      assert.doesNotMatch(html, /Live now/, `${caseName(c)}: the "Live now" box`);
      assert.ok(!html.includes(STAGE_WORDS.howWeMet), `${caseName(c)}: Our love story on the day`);
      assert.doesNotMatch(html, /Everything from your invitation, in one page\./);
      if (c.reader === 'guest') {
        const first = html.indexOf('data-day-first-screen');
        assert.ok(first > -1, `${caseName(c)}: no first screen`);
        const strip = html.indexOf('data-ticket-strip');
        const row = html.indexOf('data-day-quick-row');
        if (strip > -1 && row > -1) assert.ok(strip < row, 'the ticket comes before the row');
        assert.ok(row > -1, `${caseName(c)}: My seat · Directions · E-Gifts is missing`);
        const nowNext = html.indexOf('data-day-now-next');
        if (nowNext > -1) assert.ok(row < nowNext, 'the row comes before Now · Next');
        // 📐 NOTHING ELSE BEFORE NOW · NEXT (#8907 review 1; drawing C2): from Live's top to Now · Next stand only the
        // ticket (or, with no ticket, the stream and the row's one action in its slot), My seat · Directions · E-Gifts,
        // and the honest lines when a read failed. No cover, no second "Happening now" card. (The announcement is
        // pinned by the layout, outside this page.)
        const top = html.indexOf(`data-hub-tab="live"`);
        const end = nowNext > -1 ? nowNext : html.indexOf('</nav>', row);
        const seen = new Set(html.slice(top, end).match(/data-[a-z-]+/g) ?? []);
        const FIRST_SCREEN = /^data-(hub-tab|hub-page|pahina-first-screen|pahina-chapters|motion|day-first-screen|day-quick-row|day-row|read-failed|get-directions|venue-directions|needs-internet|arrival-action|ticket-[a-z-]+|your-number(-state)?|stream-unreadable|program-unreadable|watch-live[a-z-]*|block-look)$/;
        const extra = [...seen].filter((a) => !FIRST_SCREEN.test(a));
        assert.deepEqual(extra, [], `${caseName(c)}: something stands before Now · Next that the drawing does not hold`);
        assert.match(html, /data-everyone-door=""/, 'the door to Everyone, for a guest');
        days += 1;
      } else {
        assert.doesNotMatch(html, /data-everyone-door/, 'Everyone is for guests only');
      }
    } else if (c.stage === 'rsvp' && c.reader === 'guest') {
      if (html.includes(STAGE_WORDS.howWeMet)) before += 1;
    }
  }
  assert.ok(days >= 1, 'anti-vacuity: no day page was drawn');
  assert.ok(before >= 1, 'anti-vacuity: the love story never drew before the day either');
});
