/**
 * THE SCHEDULE'S TYPED PLACE OPENS AFTER A REPLY — owner, 25 Dec 2026 ("yes to all four small choices").
 *
 * A visitor who has not replied read "The address and directions open as soon as you reply", while the schedule on the
 * same page printed whatever place the host typed, sometimes the full street address. It now closes and opens with the
 * venue, by the venue's own `venueIsOpen`, and the text never leaves the server: not in the page's HTML, not in the
 * data handed to the browser, not in the schedule the phone re-reads.
 *
 * 🪤 Same harness as the neighbouring render tests: `globalThis.React` before the DYNAMIC imports.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PLACE_AFTER_REPLY, SCHEDULE_PLACES_WITHHELD_LINE, placesForViewer, venueIsOpen, withheldPlaces, type VenueViewer } from '@/lib/venue-disclosure';
import { guestScheduleByChapter } from '@/lib/invitation-chapters';

(globalThis as unknown as { React: unknown }).React = React;

const h = React.createElement;
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

/** An invented address, split so any fragment of it that escapes is caught. */
const ADDRESS = '18 Mabolo Street, Barangay Santol, Tagaytay';
const LEAKS = [ADDRESS, 'Mabolo', 'Santol', 'Tagaytay', 'Gate Kalapati'];
const clean = (text: string, where: string) => {
  for (const bit of LEAKS) assert.ok(!text.includes(bit), `${where} still holds "${bit}"`);
};

const block = (id: string, label: string, at: string, location: string | null) => ({
  block_id: id, public_id: id, event_id: 'e1', block_type: 'custom', label, start_at: at, end_at: null, location,
  spot: location ? 'Gate Kalapati' : null, notes: null, is_public: true, sort_order: 0, parent_block_id: null,
  audience: null, run_state: 'upcoming', actual_start_at: null,
});
const BLOCKS = [
  block('b1', 'Ceremony', '2027-02-20T15:00:00Z', ADDRESS),
  block('b2', 'Reception', '2027-02-20T18:00:00Z', `Garden hall, ${ADDRESS}`),
  block('b3', 'Send-off', '2027-02-20T22:00:00Z', null),
];
const day = { eventDate: '2027-02-20', timeZone: 'Asia/Manila', now: new Date('2027-01-05T04:00:00Z') };
const NOT_REPLIED: VenueViewer[] = [{ ...day }, { ...day, rsvpStatus: null }, { ...day, rsvpStatus: 'pending' }];
const OPEN: VenueViewer[] = [{ ...day, isHost: true }, { ...day, rsvpStatus: 'attending' }, { ...day, rsvpStatus: 'declined' }];

test('1 · before a reply, what the browser is handed holds no typed place at all', () => {
  for (const viewer of NOT_REPLIED) {
    assert.equal(venueIsOpen(viewer), false);
    const sent = placesForViewer(BLOCKS, viewer);
    // `JSON.stringify` of the props is what a client component's payload carries.
    clean(JSON.stringify(sent), 'the page data');
    assert.deepEqual(sent.map((b) => b.place_withheld === true), [true, true, false], 'a part with no place is not said to have one');
    assert.deepEqual(sent.map((b) => b.label), ['Ceremony', 'Reception', 'Send-off'], 'the parts and their times stay');
  }
  assert.equal(BLOCKS[0]!.location, ADDRESS, 'the host’s own rows were changed');
});

test('2 · a guest who replied, and the host, read exactly what they read before', () => {
  for (const viewer of OPEN) {
    if (!venueIsOpen(viewer)) continue; // the venue's own rule decides; this test never restates it
    assert.deepEqual(placesForViewer(BLOCKS, viewer), BLOCKS);
  }
  assert.equal(venueIsOpen(OPEN[0]!), true);
  assert.equal(venueIsOpen(OPEN[1]!), true);
});

test('3 · the drawn schedule: no address in any style, and one plain line saying when it opens', async () => {
  const { ScheduleWidget } = await import('./schedule-widget');
  const draw = (blocks: unknown, sceneStyle: string | null) =>
    renderToStaticMarkup(h(ScheduleWidget, { blocks, eventTz: 'Asia/Manila', sceneStyle } as never));
  for (const style of [null, 'one-per-screen', 'clock-face']) {
    const closed = draw(withheldPlaces(BLOCKS), style);
    assert.ok(closed.includes('Ceremony'), `${style}: nothing was drawn`);
    clean(closed, `the ${style ?? 'shipped'} schedule`);
    assert.equal(closed.split(SCHEDULE_PLACES_WITHHELD_LINE).length - 1, 1, `${style}: the line is not said once`);
    const open = draw(BLOCKS, style);
    assert.ok(!open.includes(SCHEDULE_PLACES_WITHHELD_LINE), `${style}: the line is said to a guest who can read the place`);
  }
  assert.ok(draw(BLOCKS, null).includes(ADDRESS), 'a guest who replied lost the place');
});

test('4 · the reply page and the by-chapter schedule keep it too', async () => {
  const { RsvpChapterList } = await import('./rsvp-chapters');
  const chapters = withheldPlaces(BLOCKS);
  clean(renderToStaticMarkup(h(RsvpChapterList, { chapters, answers: new Map() } as never)), 'the reply page');
  clean(JSON.stringify(guestScheduleByChapter(chapters as never, chapters as never)), 'the by-chapter schedule');
});

test('5 · every row that says where is dropped, whatever column it was typed in', () => {
  const [row] = withheldPlaces([{ location: ADDRESS, spot: 'Gate Kalapati', travel_from: ADDRESS, travel_to: ADDRESS, place: ADDRESS, label: 'Transfer' }]);
  clean(JSON.stringify(row), 'the row');
  assert.equal(row!.label, 'Transfer');
  assert.ok(PLACE_AFTER_REPLY.length > 0);
});

test('6 · the page, the reply page and the phone’s own re-read all go through the one rule', () => {
  const page = read('app/[slug]/page.tsx');
  assert.match(page, /scheduleBlocks: placesForViewer\(scheduleBlocks, placeViewer\(\{ isHost: hostSeesOwnPlaces \}\)\)/, 'the page hands every visitor the typed places');
  assert.match(page, /scheduleBlocks=\{placesOpen \? scheduleBlocks : withheldPlaces\(scheduleBlocks\)\}/, 'a guest who has not replied is handed the typed places');
  assert.match(page, /const guestChapters = invitedChapters && !placesOpen \? withheldPlaces\(invitedChapters\) : invitedChapters;/);
  assert.match(page, /const placesOpen = venueOpen \|\|/, 'the places no longer open with the venue');
  assert.match(read('app/[slug]/invite/reply/page.tsx'), /placesForViewer\(/);
  assert.match(read('app/api/live/run-of-show/[eventId]/route.ts'), /if \(!dayIsHere\) return NextResponse\.json\(\{ blocks: withheldPlaces\(blocks\) \}/);
  // One rule: nobody works out "has replied" for the schedule a second time.
  assert.match(read('lib/venue-disclosure.ts'), /return venueIsOpen\(viewer\) \? \[\.\.\.rows\] : withheldPlaces\(rows\);/);
});
