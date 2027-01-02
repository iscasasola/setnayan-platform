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
 *       camera, "You are invited", Our love story, the Details sub-line). The first screen is walked ELEMENT BY ELEMENT
 *       (#8907 review 2, B2): every element from Live's top to the end of `[data-day-first-screen]` must be one the
 *       drawing holds — for a guest with no reply yet AND for a ticket holder, whose strip must lead.
 *   3b · Rendered, not read off the source (#8907 review 2, B1): a failed stream read says so to the anonymous visitor
 *       (plain and Theatre), and to a guest whose couple arranged the stream with the wall; a failed program read says
 *       so on the day's first screen, on the Invitation's Details › Schedule and on the anonymous day page.
 *
 * Sabotage seen red (restored): `liveOrder`'s no-ticket rule dropped (1 red); `pickHomeSpotlight`'s stream gate
 * dropped (4 red); `storyOffHere`'s `pageStage === 'event'` dropped (9 red); the cover put back on the day (9 red, by the
 * render: "something stands before Now · Next"); the second "Happening now" card put back (9 red, by the source).
 * Review 2: a `<SpotlightCard>` put above My seat (9 red, by the render); the anonymous `playerShown` back on
 * `watchLive` alone (3b red); the guest's arranged player back to `null` on a failed read (3b red); `onTheDay` dropped
 * from the arrival action (9 red: no ticket strip).
 */
/* FIRST: this import brings in the renderer, which installs its seam before anything draws the guest page. */
import { STAGE_CASES, STAGE_WORDS, asTicketHolder, caseName, renderStagePage, stageProps, withEveryPart, type StageCase } from '@/lib/stage-pages-fixture';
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
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import type { ScheduleBlockRow } from '@/lib/schedule';
import { DayNowNext, waitWords } from './day-now-next';
import { venueTimeOf } from '@/lib/day-moment';

const body = stripComments(readFileSync(join(__dirname, 'site-body.tsx'), 'utf8'));
const TZ = 'Asia/Manila';
/* A stored time is the venue's wall clock parked in UTC: 14:00 "Z" is 2 pm in Manila, which is 06:00 UTC. */
const PROGRAM: DayMomentRow[] = [
  { block_id: 'a', start_at: '2026-12-18T14:00:00Z', end_at: '2026-12-18T15:00:00Z' },
  { block_id: 'b', start_at: '2026-12-18T16:00:00Z', end_at: '2026-12-18T18:00:00Z' },
];
const manila = (hh: number, mm = 0) => Date.UTC(2026, 11, 18, hh - 8, mm);
const momentAt = (nowMs: number) => dayMomentOf(dayNowNext({ blocks: PROGRAM, eventTz: TZ, nowMs, nowTrigger: false }));

/* ── A small walker over React's HTML: the ELEMENT children of a range, in order (React writes well-formed HTML). ── */
type El = { open: string; tag: string; start: number; end: number; inner: [number, number] };
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
function children(html: string, from: number, to: number = html.length): El[] {
  const out: El[] = [];
  const re = /<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  re.lastIndex = from;
  let depth = 0;
  let cur: El | null = null;
  for (let m = re.exec(html); m && m.index < to; m = re.exec(html)) {
    const [whole, close, tag, , self] = m;
    if (close) {
      depth -= 1;
      if (depth < 0) break;
      if (depth === 0 && cur) {
        cur.inner[1] = m.index;
        cur.end = m.index + whole.length;
        out.push(cur);
        cur = null;
      }
      continue;
    }
    const leaf = Boolean(self) || VOID.has(tag!.toLowerCase());
    if (depth === 0) {
      cur = { open: whole, tag: tag!.toLowerCase(), start: m.index, end: -1, inner: [m.index + whole.length, -1] };
      if (leaf) {
        cur.end = cur.inner[1] = cur.inner[0];
        out.push(cur);
        cur = null;
        continue;
      }
    }
    if (!leaf) depth += 1;
  }
  return out;
}
const textOf = (html: string, el: El) => html.slice(el.inner[0], el.inner[1]).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const has = (el: El, attr: string) => new RegExp(`\\s${attr}(=|\\s|>)`).test(el.open);
/** An element that draws nothing a reader sees: a hidden mark, or an empty aria-hidden landing anchor. */
const invisible = (html: string, el: El) =>
  has(el, 'hidden') || (has(el, 'aria-hidden') && el.inner[1] === el.inner[0]);

/**
 * 📐 THE FIRST SCREEN, ELEMENT BY ELEMENT (drawing C2; #8907 reviews 1 and 2). From Live's top to the end of
 * `[data-day-first-screen]`, every element must be one the drawing holds — a new card, a cover or a second "Happening
 * now" fails here by being there, whatever attributes it carries. Returns what stands there, in order.
 */
function firstScreenOf(html: string, name: string): string[] {
  const art = html.indexOf('<article');
  assert.ok(art > -1, `${name}: no article`);
  const fs = html.indexOf('data-day-first-screen');
  assert.ok(fs > -1, `${name}: no first screen`);
  const seen: string[] = [];
  const stray = (el: El) => `${name}: something stands on the first screen that the drawing does not hold: ${el.open.slice(0, 120)} “${textOf(html, el).slice(0, 80)}”`;
  for (const group of children(html, html.indexOf('>', art) + 1)) {
    const holdsFirst = group.start < fs && fs < group.end;
    if (!holdsFirst) {
      if (/\sdata-hub-tab="(?!live")/.test(group.open)) continue; // another tab's page: not on Live
      if (invisible(html, group)) continue;
      // Before the first screen, Live may hold only the stream (a viewer with no ticket: the stream leads).
      assert.ok(/\sid="site-watch-live"/.test(group.open), stray(group));
      seen.push('stream');
      continue;
    }
    for (const el of children(html, group.inner[0], group.inner[1])) {
      if (invisible(html, el)) continue;
      if (has(el, 'data-ticket-strip')) seen.push('ticket');
      else if (has(el, 'data-arrival-action')) seen.push('action');
      else if (has(el, 'data-day-first-screen')) {
        for (const part of children(html, el.inner[0], el.inner[1])) {
          if (invisible(html, part)) continue;
          if (has(part, 'data-day-quick-row')) seen.push('row');
          else if (has(part, 'data-program-unreadable')) seen.push('program-unreadable');
          else if (has(part, 'data-day-now-next')) seen.push('now-next');
          else assert.fail(stray(part));
        }
        return seen;
      } else assert.fail(stray(el));
    }
    assert.fail(`${name}: the first screen was not reached`);
  }
  assert.fail(`${name}: the first screen was not reached`);
}

const dayCase = (reader: StageCase['reader']) => STAGE_CASES.find((c) => c.stage === 'event' && c.reader === reader && c.arrangement === 'plain')!;
/** The day page with the stream and program reads FAILED, the couple's live media public, and `more` on top. */
async function failedReads(c: StageCase, more: Record<string, unknown> = {}) {
  const props = { ...withEveryPart(c), ...more };
  const event = stageProps(c, undefined, props).event as Record<string, unknown>;
  return renderStagePage(c, undefined, {
    ...props,
    watchLive: null,
    watchLiveUnreadable: true,
    scheduleBlocks: [],
    scheduleUnreadable: true,
    event: { ...event, live_media_public: true, ...((more.eventPatch as object) ?? {}) } as never,
  });
}
const THEATRE = { style_preferences: { scene_styles: { live_hub: 'theatre' } } };
const WALL = { tiles: [], count: 0, caption: null, challenge: null, challengeMeasured: true };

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

test('2b · the wait reads in days past a day — never "1552 h" (#8907 review 2)', () => {
  assert.equal(waitWords(48), '48 min');
  assert.equal(waitWords(108), '1 h 48 min');
  assert.equal(waitWords(23 * 60 + 59), '23 h 59 min');
  assert.equal(waitWords(24 * 60), '1 day');
  assert.equal(waitWords(26 * 60 + 15), '1 day 2 h');
  assert.equal(waitWords(1552 * 60 + 23), '64 days 16 h');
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

test('3b · a failed stream or program read says so — rendered, for every reader and arrangement (#8907 reviews 1–2)', async () => {
  // The loaders turn a failure into a flag, never a thrown page (source: their catch arms).
  const loaders = stripComments(readFileSync(join(__dirname, '../_lib/loaders.ts'), 'utf8'));
  assert.match(loaders, /\} catch \{\s*watchLive = null;\s*watchLiveUnreadable = true;\s*\}/, 'a thrown stream read is unreadable');
  assert.match(loaders, /onUnreadable: \(\) => \{\s*watchLiveUnreadable = true;/, 'a refused stream read is unreadable');
  assert.match(loaders, /return \{ scheduleBlocks: \[\], scheduleUnreadable: true \};/, 'a failed program read no longer throws the page');
  const page = stripComments(readFileSync(join(__dirname, '../page.tsx'), 'utf8'));
  for (const flag of ['watchLiveUnreadable', 'scheduleUnreadable', 'liveWallUnreadable']) {
    assert.equal((page.match(new RegExp(`\\b${flag},`, 'g')) ?? []).length, 2, `${flag}: read by the loader and handed to the page`);
  }

  // RENDERED: the stream's line stands where the player would, inside the "Watch live" landing.
  const streamLineInLanding = (html: string, name: string) => {
    const line = html.indexOf('data-stream-unreadable');
    assert.ok(line > -1, `${name}: a failed stream read looks like "no broadcast"`);
    const landing = html.lastIndexOf('id="site-watch-live"', line);
    assert.ok(landing > -1, `${name}: the stream's line is not where "Watch live" lands`);
    assert.match(html, /Couldn’t load the stream/);
  };
  const anon = dayCase('anonymous');
  streamLineInLanding((await failedReads(anon)).html, 'anonymous · plain');
  streamLineInLanding((await failedReads(anon, { eventPatch: THEATRE })).html, 'anonymous · Theatre');
  const guest = dayCase('guest');
  streamLineInLanding((await failedReads(guest)).html, 'guest · plain');
  streamLineInLanding((await failedReads(guest, { eventPatch: THEATRE, liveWall: WALL })).html, 'guest · Theatre with the wall');

  // RENDERED: the program's line, on the day's first screen, on the anonymous day page, and on Details › Schedule.
  const programLine = (html: string, name: string) => {
    assert.ok(html.includes('data-program-unreadable'), `${name}: a failed program read looks like "nothing planned"`);
    assert.match(html, /Couldn’t load the program/);
  };
  programLine((await failedReads(guest)).html, 'guest · the day');
  programLine((await failedReads(anon)).html, 'anonymous · the day');
  const invitation = STAGE_CASES.find((c) => c.stage === 'rsvp' && c.reader === 'guest' && c.arrangement === 'plain')!;
  programLine((await failedReads(invitation)).html, 'guest · the Invitation’s Details › Schedule');
  const anonInvitation = STAGE_CASES.find((c) => c.stage === 'rsvp' && c.reader === 'anonymous' && c.arrangement === 'plain')!;
  programLine((await failedReads(anonInvitation)).html, 'anonymous · the Invitation’s schedule');
  // Read fine → no line: the failure line is not a decoration.
  assert.ok(!(await renderStagePage(guest, undefined, withEveryPart(guest))).html.includes('data-program-unreadable'));
  assert.ok(!(await renderStagePage(guest, undefined, withEveryPart(guest))).html.includes('data-stream-unreadable'));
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

test('9b · the ticket follows the page’s day: a forced day on a test event, and day two of a multi-day event', () => {
  const base = { slug: 'test-walk', rsvpStatus: 'attending' as const, hasPass: true };
  // A test event's forced `?phase=event`, no date set: the page draws the day, so the ticket's button is there.
  assert.equal(resolveArrivalAction({ ...base, eventDate: null, today: '2026-12-08', onTheDay: true })?.label, 'Show my QR');
  // Day two of a two-day event: the clock says the day, the first date is behind — still the ticket, never "See the photos".
  assert.equal(resolveArrivalAction({ ...base, eventDate: '2026-12-07', today: '2026-12-08', onTheDay: true })?.kind, 'day-of');
  // Not given: the dates decide, as before.
  assert.equal(resolveArrivalAction({ ...base, eventDate: '2026-12-08', today: '2026-12-08' })?.kind, 'day-of');
  assert.equal(resolveArrivalAction({ ...base, eventDate: null, today: '2026-12-08' })?.kind, 'going');
  assert.match(body, /onTheDay: pageStage === 'event' \? true : undefined,/, 'the page does not hand the arrival action its day');
});

test('9 · the real guest page on the day: the first screen in order, and every removal', async () => {
  // Source: the removed pieces are not mounted on the day.
  assert.doesNotMatch(body, /<DayOfBanner[^>]*kind="live"/, 'the "Live now" box is gone');
  assert.doesNotMatch(body, /<PapicGuestCapture\b/, 'no second camera on Live');
  assert.match(body, /const guestSpotlight = dayTemplate \|\| rsvpCardIsSpent \? null : plan\.spotlight;/, 'a second "Happening now · Watch live" card on the day');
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
        // No reply yet: the stream leads (no ticket to open on), then the row, then Now · Next — nothing else.
        const order = firstScreenOf(html, caseName(c));
        assert.ok(order.includes('row'), `${caseName(c)}: My seat · Directions · E-Gifts is missing`);
        assert.ok(!order.includes('ticket'), `${caseName(c)}: a ticket for a guest with no pass`);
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

  // 🎫 A TICKET HOLDER — the drawing's own first screen: the ticket leads, then the row, then Now · Next.
  const holder = dayCase('guest');
  const { html: ticketPage } = await renderStagePage(holder, undefined, asTicketHolder(withEveryPart(holder)));
  assert.deepEqual(
    firstScreenOf(ticketPage, 'a ticket holder').filter((p) => p !== 'program-unreadable'),
    ['ticket', 'row', 'now-next'],
    'a ticket holder’s first screen is not ticket · row · Now · Next',
  );
  assert.match(ticketPage, /Show my QR/);
  assert.match(ticketPage, /data-ticket-big=""[^>]*>Table 12</, 'the ticket’s one big value is not the table');
  assert.ok(before >= 1, 'anti-vacuity: the love story never drew before the day either');
});

test('4 · a part the hosts started early is on now, since the minute they started it', () => {
  // Planned 14:00–15:00 (a) and 16:00 (b); at 15:10 the hosts have already started b, at 15:05.
  const blocks = PROGRAM.map((r, i) => ({
    ...r, label: i ? 'Cocktails' : 'Ceremony', location: 'Hall', is_public: true, block_type: 'other', parent_block_id: null, sort_order: i,
    run_state: i ? 'live' : 'done', actual_start_at: new Date(i ? manila(15, 5) : manila(14)).toISOString(),
  })) as unknown as ScheduleBlockRow[];
  const draw = (nowTrigger: boolean) =>
    renderToStaticMarkup(createElement(DayNowNext, { blocks, eventTz: TZ, nowTrigger, renderedAtMs: manila(15, 10), thanks: 'Thank you', photosHref: null }));
  assert.match(draw(true), /Happening now[\s\S]*Cocktails[\s\S]*since 3:05 PM/);
  assert.doesNotMatch(draw(true), /since 4:00 PM/);
  assert.doesNotMatch(draw(false), /since 3:05 PM/, 'off the hosts\u2019 pointer the planned clock speaks');
  assert.equal(venueTimeOf('not a time', TZ), null);
});
