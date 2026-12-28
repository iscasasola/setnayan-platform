/**
 * 🌅 AFTER THE DAY THE PAGE SAYS WHERE THINGS ARE (guest walk, 27 Dec 2026). The day after, a guest's photos are on the page
 * and move to Me; from then on "See your photos" stays, also once nothing can be added; the link is no ticket at the door.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';

(globalThis as { React?: unknown }).React = React;
const need = createRequire(import.meta.url);
{
  const Mod = need('node:module') as { _load: (request: string, ...rest: unknown[]) => unknown };
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    return load.call(this, request, ...rest);
  };
}
const { PhotosOfYouGallery } = need('./photos-of-you-gallery') as typeof import('./photos-of-you-gallery');
const copy = need('./copy-my-link') as typeof import('./copy-my-link');
const src = (f: string) => stripComments(readFileSync(join(process.cwd(), 'app/[slug]', f), 'utf8'));
const text = (h: string) => h.replace(/<!--.*?-->|<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const photo = { id: 'p1', sourceTable: 'papic_photos', url: 'u', capturedAt: null, capturedBy: null, wall: 'off' };
const gallery = (over: object = {}) =>
  text(
    renderToStaticMarkup(
      createElement(PhotosOfYouGallery, {
        gallery: { photos: [photo], total: 1 }, eventId: 'ev', isLive: false, isPost: true, showClaimAccountCta: true, occasion: 'wedding', eventWord: 'wedding', ...over,
      } as never),
    ),
  );

test('the day after: where the photos go, and the real date of the full size', () => {
  assert.match(gallery({ keptUntil: 'Mar 8, 2027' }), /About a day after the wedding these move to Me, under Memories of you\. Full size is kept until Mar 8, 2027, then the smaller copies stay\./);
  const undated = gallery();
  assert.match(undated, /these move to Me, under Memories of you\. They stay there\./);
  assert.doesNotMatch(undated, /Full size/, 'no date is promised without one');
  assert.doesNotMatch(gallery({ keptUntil: 'x', gallery: { photos: [], total: 0 } }), /move to Me/);
  const body = src('_components/site-body.tsx');
  assert.match(body, /keptUntil=\{isPost \? \(fullSizeKeptUntil\(knownEventDay\(event\.event_date, event\.event_date_precision\), event\.event_end_date, Date\.now\(\)\)/, 'the date is the drop’s own clock');
  assert.match(body, /photosHere=\{isLive \|\| isPost\}/, 'Me draws its door once the photos have left the page');
});

test('the box that points to Me is not drawn while the photos, or the one door to them, are on the page', () => {
  assert.match(src('_components/site-body.tsx'), /widget=\{widget\}\s+photosHere=\{\(isPost && !partsOff\.has\('photosofyou'\)\) \|\| seesOwnPhotosLater\}/);
  assert.match(src('_components/hideable-widget-render.tsx'), /case 'your_photos':\s+if \(guestView && photosHere\) return null;/);
});

test('"See your photos" stays after the last day to add; only the add button leaves', () => {
  const body = src('_components/site-body.tsx');
  assert.match(body, /const seesOwnPhotosLater =\s+Boolean\(laterPhoneDoor\) \|\| \(!isLive && !isPost && eventIsBehind && Boolean\(papicGuest && guest\.qr_token\)/);
  assert.match(body, /\) : seesOwnPhotosLater \? \([\s\S]{0,900}See your photos[\s\S]{0,200}\{laterPhoneDoor \? <AddPhonePhotosLink/);
});

test('the link is called a ticket at the door only while there is a door', () => {
  const line = (dayOver: boolean) => renderToStaticMarkup(createElement(copy.CopyMyLink, { link: 'https://x.test/a', dayOver }));
  assert.match(line(false), /ticket at the door/);
  assert.match(line(true), /it’s just for you\./);
  assert.doesNotMatch(line(true), /ticket|door/);
  assert.match(src('_components/save-to-account.tsx'), /<CopyMyLink link=\{personalLink\} dayOver=\{dayOver\} \/>/);
  assert.match(src('page.tsx'), /<MeKeepInvitation[\s\S]{0,500}dayOver=\{eventIsPast\}/);
});
