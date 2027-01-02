/**
 * the-hub-after-the-day-and-after-a-no.test.ts — three small things a guest walk found (24 Dec 2026, invented data):
 *
 *   1  After the day, "Find your seat" still led to "No table was set for you at this event." It is offered before and
 *      on the day, and goes once The Day has closed — 06:00 the morning after the LAST day, at the venue (Manila when
 *      there is none), the app's one clock — so never at midnight, while the event is still running. A seated guest
 *      keeps "Your seat · Table 12"; the 3D room and the other rooms stay.
 *   2  A guest who said they cannot come still read "See you soon." The couple's own closing words stay.
 *   3  Gallery lines named the event a "celebration" through `EventWords.occasion` or a typed caption (owner, 2026-10-04:
 *      "yes, use event everywhere"). A funeral's "gathering" stays.
 *
 * SABOTAGE: `seatFinderOver` → false: 1 red · `|| (identity.kind === 'guest' …declined)` dropped: 2 red ·
 * `watchLiveOccasion(occasion)` back to `occasion` in photos-of-you-gallery.tsx: 3 red.
 */
/* FIRST: the renderer installs its seam as it loads. */
import { renderStagePage, withEveryPart, type StageCase } from '@/lib/stage-pages-fixture';
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { eventClock, theDayClosed } from '@/lib/event-clock';
import { resolveRoomLinks, type RoomLinksInput } from '../_lib/room-links';

const HERE = import.meta.dirname;
const read = (f: string) => stripComments(readFileSync(join(HERE, f), 'utf8'));
const FINDER = />\s*Find your seat/;

const page = (c: StageCase, more: Parameters<typeof withEveryPart>[1] = {}) => renderStagePage(c, undefined, withEveryPart(c, more));

test('1 · before and on the day the page offers the seat finder; once the day has closed it does not', async () => {
  const c: StageCase = { stage: 'event', reader: 'guest', arrangement: 'plain' };
  // A listed guest nobody has seated, on an event whose seat plan is posted.
  const more = withEveryPart(c);
  if (more.identity?.kind !== 'guest') throw new Error('the fixture reader is not a guest');
  const identity = { ...more.identity, seatMap: null, seatPassActive: true, guestHubData: { ...more.identity.guestHubData, tableLabel: null } } as typeof more.identity;
  const offered = async (storyDayOver: boolean) => FINDER.test((await page(c, { identity, storyDayOver })).html);
  assert.equal(await offered(false), true, 'the finder is not offered on the day');
  assert.equal(await offered(true), false, 'the finder is still offered after the day');
  // The host's own page: the pill and the Home tab's own count of it ask the same question.
  const body = read('site-body.tsx');
  assert.match(body, /insideAllowed && !storyLeads && !seatFinderOver && doorwayFacts\?\.seatingSurfaceEnabled/);
  assert.match(body, /insideAllowed && !seatFinderOver && doorwayFacts\?\.seatingSurfaceEnabled/);
});

test('1b · the seat line: an unseated guest loses it after the day, a seated guest keeps their table', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { SeatDoorLine } = await import('./seat-door-line');
  const line = (p: { tableLabel: string | null; dayOver: boolean }) =>
    renderToStaticMarkup(React.createElement(SeatDoorLine, { slug: 'fx', ...p }));
  assert.match(line({ tableLabel: null, dayOver: false }), /Find your seat/);
  assert.equal(line({ tableLabel: null, dayOver: true }), '');
  assert.match(line({ tableLabel: 'Table 12', dayOver: true }), /Your seat · Table 12/);
  // (A read that failed is still said — the line's first branch, above this one.)
  const src = read('seat-door-line.tsx');
  assert.ok(src.indexOf('if (unreadable') < src.indexOf('if (dayOver &&'), 'a failed read must be said before the line is dropped');
  // Both mounts hand it the page's one "is the day over".
  assert.match(read('site-body.tsx'), /<SeatDoorLine [^>]*dayOver=\{seatFinderOver\}/);
  assert.match(read('site-body.tsx'), /const seatFinderOver = storyDayOver && !isEditorCanvas;/);
  assert.match(read('../page.tsx'), /<SeatDoorLine [^>]*dayOver=\{eventIsPast\}/);
});

test('1c · the rooms strip drops only the finder, and reads the one clock', () => {
  const open: RoomLinksInput = {
    slug: 'fx', current: null, guestToken: null, seatingSurfaceEnabled: true, seatingPublished: true, dayOver: false, venueRoomPosted: true,
    pabuyaRouteEnabled: true, enabledEgiftCount: 1, pabuyaViewerAllowed: true, recapPublished: true, liveHubOpen: false,
  };
  assert.deepEqual(resolveRoomLinks(open).map((r) => r.key), ['home', 'seat', 'venue', 'gifts', 'album']);
  assert.deepEqual(resolveRoomLinks({ ...open, dayOver: true }).map((r) => r.key), ['home', 'venue', 'gifts', 'album']);
  assert.match(read('../_lib/room-links.server.ts'), /dayOver: clock \? theDayClosed\(clock\) : false,/);
});

test('1d · "over" is 06:00 the morning after the last day in Manila, never midnight', () => {
  const closed = (iso: string, end: string | null = null) =>
    theDayClosed(eventClock({ event: { event_date: '2026-12-24', event_end_date: end }, tz: 'Asia/Manila', nowMs: Date.parse(iso) }));
  assert.equal(closed('2026-12-24T21:00:00+08:00'), false, 'the evening of the day');
  assert.equal(closed('2026-12-25T01:30:00+08:00'), false, 'still dancing past midnight');
  assert.equal(closed('2026-12-25T06:00:00+08:00'), true);
  assert.equal(closed('2026-12-25T12:00:00+08:00', '2026-12-26'), false, 'a three-day event on its second day');
});

test('2 · "See you soon." is not said to a guest who declined; the couple’s own words are', async () => {
  const c: StageCase = { stage: 'rsvp', reader: 'guest', arrangement: 'plain' };
  const as = (status: string) => {
    const more = withEveryPart(c);
    if (more.identity?.kind !== 'guest') throw new Error('the fixture reader is not a guest');
    return { identity: { ...more.identity, guest: { ...more.identity.guest, rsvp_status: status } } } as Parameters<typeof withEveryPart>[1];
  };
  const said = async (status: string) => /See you soon\./.test((await page(c, as(status))).html);
  assert.equal(await said('attending'), true);
  assert.equal(await said('pending'), true);
  assert.equal(await said('declined'), false, 'a guest who is not coming still reads "See you soon."');
  // (The couple's own words staying is `ClosingLine`'s rule, held by lib/the-guest-walk-round-two-is-fixed.test.ts H2.)
  const { SeatFrame } = await import('../find-seat/_components/seat-frame');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const frame = (notComing: boolean) =>
    renderToStaticMarkup(React.createElement(SeatFrame, { slug: 'fx', backHref: '/fx', who: 'Ana', names: 'Maria & Juan', roomFooter: null, notComing } as React.ComponentProps<typeof SeatFrame>, null));
  assert.match(frame(false), /See you soon\./);
  assert.doesNotMatch(frame(true), /See you soon/);
  assert.match(read('../find-seat/page.tsx'), /notComing=\{guest\.rsvp_status === 'declined'\}/);
  // The seat pass: every shell a known guest can land on is told.
  const pass = read('../seat/page.tsx');
  const personal = pass.slice(pass.indexOf('async function PersonalPass('), pass.indexOf('async function ', pass.indexOf('async function PersonalPass(') + 10));
  assert.equal(personal.match(/<SeatPassShell /g)?.length, personal.match(/notComing=\{guest\.rsvp_status === 'declined'\}/g)?.length);
  assert.match(pass, /\{dayOver \|\| notComing \|\| solemn \? null : <p [^>]*>See you soon\.<\/p>\}/);
});

test('3 · the gallery lines say "event"; a funeral keeps "gathering"', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { PhotosOfYouGallery } = await import('./photos-of-you-gallery');
  const draw = (occasion: string) =>
    renderToStaticMarkup(
      React.createElement(PhotosOfYouGallery, {
        gallery: { photos: [], enrolled: false } as never, eventId: 'e', isLive: false, isPost: true, showClaimAccountCta: false, occasion, eventWord: 'wedding',
      }),
    );
  assert.match(draw('celebration'), /No photos of you were tagged at this event\./);
  assert.match(draw('gathering'), /tagged at this gathering\./);
  const { SectionEmptyPlate } = await import('./empty-states');
  assert.match(renderToStaticMarkup(React.createElement(SectionEmptyPlate, { kind: 'story', pastTense: true, occasion: 'celebration' })), /for this event\./);
  // Wherever the guest's pages print the occasion, it goes through the one mapping (a prop handed on is not print).
  for (const f of ['photos-of-you-gallery.tsx', 'live-wall-block.tsx', 'empty-states.tsx', 'guest-doorway-strip.tsx', 'story/story-spine.tsx']) {
    assert.doesNotMatch(read(f), /(?:this|the|your own|after the|A) \$?\{(?:w\.|words\.|clientWords\.)?occasion\}/, `${f} prints the raw occasion word`);
  }
  assert.match(read('story/story-spine.tsx'), /words: \{ host: words\.host, occasion: watchLiveOccasion\(words\.occasion\) \}/);
  // The captions under the photos (the recap's own headlines are editorial prose and stay as they are).
  for (const f of ['editorial/editorial-content.tsx', '../print/print-sheet.tsx']) {
    assert.match(read(f), /from the \{watchLiveOccasion\((?:w|words)\.eventWord\)\} — captured on the day\./);
  }
  assert.doesNotMatch(read('editorial/editorial-content.tsx'), /during the celebration/);
});
