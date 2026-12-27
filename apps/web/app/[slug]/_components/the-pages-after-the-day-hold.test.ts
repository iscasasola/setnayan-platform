/**
 * the-pages-after-the-day-hold.test.ts — the guest's Event Hub from the morning after the event to day 30.
 *
 * Owner, 20 Dec 2026: *"yes give guests 30 days for phone photos"*. A guest walk at 360 px on 24 Dec 2026 (invented
 * data) found the hub offering that for ONE day of the thirty, and three more faults on the same page:
 *
 *   A  the phone-photo door stands on the hub until the one gate closes it, not only while the galleries are drawn
 *   B  the memento stops saying "Your photos from the day are on this page" once they have left the page
 *   C  "Your photos" is readable (light words had been put on the card's white paper) and makes no promise about a day
 *      that has passed
 *   D  where the photos go is said only over photos that are there
 *   E  the supplier rows stay inside their card on a phone
 *   F  (25 Dec 2026) the page opened on the guest's table map, with the photos near its foot: the photos now follow the
 *      story, or lead when it is not theirs to read yet, and the table closes the page
 *   G  (25 Dec 2026) Details on the day gave the address twice: "Getting there" stands down for the Venue scene
 *
 * SABOTAGE: drop the `seesOwnPhotosLater` arm · drop the `!important` on `.sn-gal` · drop `photos.length > 0` · `grid gap-2`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { PahinaKeepsake } from './pahina-keepsake';

(globalThis as unknown as { React: typeof React }).React = React; // server .tsx use the classic JSX runtime under tsx

const read = (f: string) => stripComments(readFileSync(join(import.meta.dirname, f), 'utf8'));
const BODY = read('site-body.tsx');

test('A · the phone-photo door outlives the galleries, on the one gate', () => {
  assert.match(
    BODY,
    /const laterPhoneDoor =\s*!isLive && !isPost && papicGuest && guest\.qr_token && guestCameraHref \? phoneDoorAfterTheDay\(event, guestCameraHref\) : null;/,
  );
  assert.match(BODY, /\) : seesOwnPhotosLater \? \([\s\S]{0,1200}?\{laterPhoneDoor \? <AddPhonePhotosLink href=\{laterPhoneDoor\.href\} untilWords=\{laterPhoneDoor\.untilWords\} \/>/);
});

test('B · the memento says where the photos are', () => {
  const words = (photosHere: boolean) =>
    renderToStaticMarkup(
      React.createElement(PahinaKeepsake, {
        variant: 'attended', displayName: 'Ana', guestId: 'g', tableLabel: null, venueName: null, eventDate: '2026-12-18', photosHere,
      }),
    );
  assert.match(words(true), /are on this page/);
  assert.doesNotMatch(words(false), /on this page/);
  assert.match(words(false), /are under Me/);
  assert.match(BODY, /photosHere=\{isLive \|\| isPost\}/);
});

test('C · "Your photos" keeps its dark card, and promises nothing about a day that is over', () => {
  const css = readFileSync(join(import.meta.dirname, '..', '..', 'globals.css'), 'utf8');
  assert.match(css, /\n\.sn-gal \{[^}]*background: var\(--sn-ob-page\) !important;/, 'the hub paints the gallery card its paper again: white words on white');
  const widget = read('your-photos-widget.tsx');
  assert.match(widget, /\{over \? null : \(\s*<div[\s\S]{0,300}Make sure a shutterbug/);
  assert.match(widget, /\) : over \? null : \(\s*<div[\s\S]{0,300}Add more via Shutter/);
  assert.match(read('hideable-widget-render.tsx'), /over=\{guestView && stage === 'editorial'\}/);
});

test('D · where the photos go is said only over photos that are there', () => {
  assert.match(read('photos-of-you-gallery.tsx'), /\{isPost && showClaimAccountCta && photos\.length > 0 \? \(/);
});

test('E · a supplier row cannot grow past its card', () => {
  assert.match(read('hub-suppliers-made-this-day.tsx'), /<ul className="mt-2\.5 grid grid-cols-1 gap-2">/);
});

test('F · after the day the page opens on photos and memories, and the table comes last', () => {
  assert.match(BODY, /\{recapClosed \? galleryPart : null\}\s*\{makerMark\('f:editorial'\)\}/, 'a guest who may not read the story yet meets its closed note first');
  assert.match(BODY, /\{memento\}[\s\S]{0,120}\{recapClosed \? null : galleryPart\}\s*\{normalBody\(\)\}/);
  assert.match(BODY, /recapBody \? galleryPart\(\) : null\)\}\s*\{recapBody \? seatPlace\(\) : null\}/, 'the table stands above the photos again');
  assert.match(BODY, /href=\{`\/papic\/me\/\$\{encodeURIComponent\(guest\.qr_token\)\}`\}[\s\S]{0,200}See your photos/, 'day 2 to 30 names no way to their photos');
});

test('G · Details gives the address once', () => {
  assert.match(BODY, /venue: pageStage === 'event' && dayVenues\.length > 0 && !venueSceneOnDetails,/);
  assert.match(BODY, /detailsSceneList\.some\(\(w\) => w\.widget_type === 'venue_map' && sceneOwnPage\(w\) === 'home'\)/);
});
