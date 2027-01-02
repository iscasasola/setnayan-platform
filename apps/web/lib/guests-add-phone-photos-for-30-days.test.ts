/**
 * guests-add-phone-photos-for-30-days.test.ts — 📲 THE DAY'S PHOTOS GO IN FOR 30 DAYS AFTER IT.
 *
 * Owner, 20 Dec 2026 (the first real wedding was 18 Dec): *"yes give guests 30 days for phone photos"* — and, the same
 * day: *"adding a supplier to be registered for the event. and adding photos will work for 30 days after the event"*.
 *
 * The post-wedding walk (#9140, #9142) found the server took a guest's event-day phone photos for 8 days, while the only
 * door ("Add from your phone") sat inside the guest camera — which closes with the day. Nobody could add yesterday's
 * photos. Held here:
 *
 *   G1  ONE number (30) and ONE gate (`afterTheDayAdds`), counted from the event's LAST day on Manila's calendar
 *   G2  the server takes a phone photo taken on the day for those 30 days (the file's own date, however old), and no longer
 *   G3  the door: the closed guest-camera screen, the personal-QR page, the Event Hub's "Your shots" — all ask the gate
 *   G4  the live camera itself stays closed after the day
 *   G5  a late upload is checked, charged and dated exactly as on the day (held → the couple's check; EXIF date)
 *   G6  a put-away event has no door; after the 30 days the door is gone and the words say so
 *   S1  a supplier's own after-the-day add (the album import on "What you shot") is not shut by the day; the shutter is
 *   S2  adding a supplier the couple found themselves (and their claim link) is not shut by the day
 *
 * SABOTAGE (each seen red): `AFTER_THE_DAY_ADD_DAYS = 8` · drop the `addsStillTaken` refusal from `phoneUploadGate` ·
 * `phoneShotInstant` bounded like a camera shot (no `Number.POSITIVE_INFINITY`) · the phone line dropped from `chapterGate` · the door drawn without asking
 * `adds?.state === 'open'` · `today <= days.last` → `<` (the door on the day itself) · the archived arm removed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import {
  ADD_PHONE_PHOTOS_LABEL,
  ADD_PHONE_PHOTOS_OVER_WORDS,
  AFTER_THE_DAY_ADD_DAYS,
  addPhonePhotosUntilWords,
  addsStillTaken,
  afterTheDayAdds,
  phoneDoorAfterTheDay,
} from './after-the-day-adds';
import { guestCaptureGate } from './papic-guest-window';
import { judgedShotInstant, OLDEST_SHOT_MS } from './papic-upload/shot-time';
import { eventDaysOf, phoneShotOnEventDay } from './papic-phone-uploads';
import { DoorShell } from '../app/_components/door/door-shell';
import { AddPhonePhotosDoor } from '../app/papic/guest/_components/add-phone-photos-door';
import { AddPhonePhotosLink } from '../app/papic/_components/add-phone-photos-link';

/* `YourShotsGallery` draws the Memory-lane switch since 2026-12-24, whose action is server-only — a no-op out of webpack. */
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}
const { YourShotsGallery } = require('../app/[slug]/_components/your-shots-gallery') as typeof import('../app/[slug]/_components/your-shots-gallery');

// tsx compiles the components' JSX with the classic runtime outside Next, which reaches for a global React.
(globalThis as unknown as { React: unknown }).React = React;

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const ms = (iso: string) => Date.parse(iso);

const DAY = '2026-12-18';
const on = (todayISO: string, over: Partial<Parameters<typeof afterTheDayAdds>[0]> = {}) =>
  afterTheDayAdds({ eventDate: DAY, eventDatePrecision: 'day', todayISO, ...over });

test('G1 · one number, one gate: 30 days from the event’s last day, on Manila’s calendar', () => {
  assert.equal(AFTER_THE_DAY_ADD_DAYS, 30);
  assert.equal(on('2026-12-01').state, 'not_yet', 'before the day nothing changes');
  assert.equal(on('2026-12-18').state, 'not_yet', 'on the day the camera is the door');
  assert.equal(on('2026-12-19').state, 'open', 'the day after, the door is there');
  assert.equal(on('2027-01-17').state, 'open', 'day 30 is still in');
  assert.equal(on('2027-01-17').closesDay, '2027-01-17');
  assert.equal(on('2027-01-18').state, 'over', 'day 31 is out');
  // A two-day event counts from its LAST day.
  assert.equal(on('2026-12-19', { eventEndDate: '2026-12-19' }).state, 'not_yet');
  assert.equal(on('2027-01-18', { eventEndDate: '2026-12-19' }).state, 'open');
  assert.equal(on('2027-01-19', { eventEndDate: '2026-12-19' }).state, 'over');
  // No date: nothing is decided here.
  assert.equal(afterTheDayAdds({ eventDate: null, eventDatePrecision: null, todayISO: '2027-01-01' }).state, 'no_date');
  // The number is written once — every caller reads the constant.
  const lib = read('lib/after-the-day-adds.ts');
  assert.equal((lib.match(/\b30\b/g) ?? []).length, 1, 'a second 30 is typed in the gate’s own file');
  assert.match(lib, /import \{ manilaTodayISO \} from '\.\/event-board';/, 'today is no longer Manila’s day');
  assert.doesNotMatch(lib, /new Date\(\)\.toISOString\(\)/, 'a UTC "today" crept in');
});

test('G2 · the server takes the day’s photo for 30 days — judged by the file’s own date, closed by the server’s clock', () => {
  const now = ms('2027-01-10T10:00:00+08:00'); // 23 days after
  const taken = ms('2026-12-18T19:30:00+08:00');
  // A camera shot keeps its 8-day bound; a phone upload's taken-time is its own, however old.
  assert.equal(judgedShotInstant(taken, now), now, 'premise: the camera queue’s bound still holds');
  assert.equal(OLDEST_SHOT_MS, 8 * 24 * 60 * 60 * 1000);
  assert.equal(judgedShotInstant(taken, now, Number.POSITIVE_INFINITY), taken);
  assert.equal(judgedShotInstant(now + 3_600_000, now, Number.POSITIVE_INFINITY), now, 'a phone cannot claim tomorrow');
  assert.equal(phoneShotOnEventDay(judgedShotInstant(taken, now, Number.POSITIVE_INFINITY), eventDaysOf(DAY, null)), true);
  assert.equal(phoneShotOnEventDay(ms('2026-12-25T12:00:00+08:00'), eventDaysOf(DAY, null)), false, 'only the day’s own photos');
  assert.equal(addsStillTaken(on('2027-01-10')), true);
  assert.equal(addsStillTaken(on('2027-01-18')), false);
  assert.equal(addsStillTaken(on('2026-12-18')), true, 'on the day the route takes them as before');

  const lane = read('lib/papic-upload/guest-lane.server.ts');
  const gate = /async function phoneUploadGate[\s\S]*?\n}/.exec(lane)?.[0] ?? '';
  assert.ok(gate, 'the phone-upload gate is gone');
  assert.match(gate, /const adds = afterTheDayAdds\(\{ eventDate: row\.event_date, eventDatePrecision: row\.event_date_precision, eventEndDate: row\.event_end_date, archived: row\.archived \}\);/);
  assert.match(gate, /if \(!addsStillTaken\(adds\)\) \{/, 'the route takes phone photos for good again');
  assert.doesNotMatch(gate, /todayISO|nowMs/, 'the 30 days are asked of something other than the server’s own clock');
  assert.match(gate, /phoneShotOnEventDay\(shotAtMs, eventDaysOf\(knownEventDay\(row\.event_date, row\.event_date_precision\), row\.event_end_date\)\)/, 'the event-day rule is gone');
  assert.match(gate, /row\.papic_uploads_open === false\) return \{ res: json\(\{ error: 'uploads_closed' \}, 403\)/, 'the couple’s switch is gone');
  assert.match(lane, /function phoneShotInstant\(body: Body\): number \{\s*return judgedShotInstant\(body\.captured_at_ms, Date\.now\(\), Number\.POSITIVE_INFINITY\);/);
  assert.equal((lane.match(/phoneUploadGate\(session, admin, phoneShotInstant\(body\)\)/g) ?? []).length, 2, 'sign and record no longer both judge a phone photo by its own date');
  // …and the closed camera's window is asked at that same taken-time, or it refuses what the gate just admitted.
  const chapter = /async function chapterGate[\s\S]*?\n}/.exec(lane)?.[0] ?? '';
  assert.match(chapter, /^[^\n]*\n(?:[^\n]*\n){0,6}?\s*if \(isPhoneUpload\(body\)\) shotAtMs = phoneShotInstant\(body\);\s*const chapterId = readChapterId/, 'the camera’s window judges a phone photo at "now" again');

  const route = read('app/api/papic/phone-uploads/route.ts');
  assert.match(route, /open: row\.papic_uploads_open !== false && days !== null && addsStillTaken\(adds\),/, 'the sheet is told "open" past the 30 days');
  assert.match(route, /closedWords: adds\.state === 'over' \? ADD_PHONE_PHOTOS_OVER_WORDS : null,/);
});

test('G3 · every door asks the one gate', () => {
  const page = read('app/papic/guest/page.tsx');
  assert.match(page, /gate\.state === 'closed'\s*\? afterTheDayAdds\(\{/, 'the closed camera screen does not ask the gate');
  assert.match(page, /adds\?\.state === 'open' && \(ev as \{ papic_uploads_open\?: boolean \| null \} \| null\)\?\.papic_uploads_open !== false\s*\? await phonePhotosDoor\(/);
  assert.match(page, /if \(guestErr \|\| blockErr \|\| blockRow \|\| !uploadOwner\) return null;/, 'a blocked guest is handed the door');
  const me = read('app/papic/me/[token]/page.tsx');
  assert.match(me, /gate\.state === 'closed'\s*\? afterTheDayAdds\(\{ eventDate: guest\.gate\.eventDate, eventDatePrecision: guest\.gate\.eventDatePrecision, eventEndDate: guest\.adds\.eventEndDate, archived: guest\.adds\.archived \}\)/);
  assert.match(me, /adds\?\.state === 'open' && guest\.adds\.uploadsOpen \? \(\s*<AddPhonePhotosLink/);
  const hub = read('app/[slug]/_components/site-body.tsx');
  assert.match(hub, /addFromPhone=\{isPost && papicGuest && guest\.qr_token && guestCameraHref \? phoneDoorAfterTheDay\(event, guestCameraHref\) : null\}/);
  for (const [file, src] of [['guest page', page], ['QR page', me], ['hub', hub]] as const) {
    assert.doesNotMatch(src, /AFTER_THE_DAY_ADD_DAYS|\b30 \* 24\b|86_?400_?000 \* 30/, `${file} counts the days itself`);
  }
  // The hub's link: there only while the 30 days run.
  assert.equal(phoneDoorAfterTheDay({ event_date: DAY }, '/x', '2026-12-18'), null);
  assert.deepEqual(phoneDoorAfterTheDay({ event_date: DAY }, '/x', '2026-12-19'), {
    href: '/x',
    untilWords: addPhonePhotosUntilWords(on('2026-12-19')),
  });
  assert.equal(phoneDoorAfterTheDay({ event_date: DAY }, '/x', '2027-01-18'), null);
  assert.equal(phoneDoorAfterTheDay({ event_date: DAY, archived: true }, '/x', '2026-12-19'), null);
});

const door = (termsAccepted = true) =>
  renderToStaticMarkup(
    React.createElement(
      DoorShell,
      { tone: 'dead_end', eyebrow: 'Guest camera', title: 'Guest cameras have closed', sub: 'Thanks for shooting — the cameras are closed now.' } as React.ComponentProps<typeof DoorShell>,
      React.createElement(AddPhonePhotosDoor, {
        eventId: 'EVT1',
        eventName: 'Ana & Miguel',
        uploadOwner: 'tag',
        mark: null,
        termsAccepted,
        untilWords: addPhonePhotosUntilWords(on('2026-12-19'), ms('2026-12-19T09:00:00+08:00')),
        creditsLeft: null,
        poolEmpty: false,
      }),
    ),
  );

test('G3 · the closed guest-camera screen at a phone’s width (390 × 844): the door, its day, nothing wider than the card', () => {
  const html = door();
  assert.match(html, /Guest cameras have closed/);
  assert.match(html, /data-add-phone-photos-door=""/);
  assert.ok(html.includes(ADD_PHONE_PHOTOS_LABEL), 'the door has no words');
  assert.equal(ADD_PHONE_PHOTOS_LABEL, 'Add photos from your phone');
  assert.match(html, /You can add photos you took on the day until Sunday, 17 January 2027\./);
  const block = /<div data-add-phone-photos-door=""[^>]*>[\s\S]*?<\/div>/.exec(html)?.[0] ?? '';
  assert.match(block, /class="w-full space-y-2"/, 'the door is not the card’s width');
  assert.match(block, /<button[^>]*class="[^"]*\bw-full\b/, 'the button is not full width on a phone');
  // Nothing in the door carries a fixed width a 390 px phone cannot hold.
  for (const m of block.matchAll(/(?:min-w|w)-\[(\d+)px\]/g)) assert.ok(Number(m[1]) <= 390 - 48, `a ${m[1]}px box overflows a 390 px phone`);
  assert.doesNotMatch(block, /whitespace-nowrap/, 'the line cannot wrap on a phone');
  // The sheet (and the upload queue) are not drawn until the door is pressed; the terms are not asked until then.
  assert.doesNotMatch(html, /data-add-from-phone|data-add-phone-photos-terms/);
  assert.doesNotMatch(door(false), /data-add-phone-photos-terms/, 'the terms are asked before the press');
  const src = read('app/papic/guest/_components/add-phone-photos-door.tsx');
  assert.match(src, /if \(accepted\) openSheet\(\);\s*else setAsking\(true\);/, 'a guest who never agreed is handed the picker');
  assert.match(src, /onClick=\{press\}/);
  assert.match(src, /fetch\('\/api\/papic\/accept-terms', \{ method: 'POST' \}\)/);
  assert.match(src, /u\.register\(\{ lane: 'guest', eventId, ownerTag: uploadOwner, camera: false \}\)/, 'nothing on the closed screen sends what the sheet queued');
});

test('G3 · the hub’s "Your shots" and the QR page draw the link only when handed one', () => {
  const link = renderToStaticMarkup(React.createElement(AddPhonePhotosLink, { href: '/papic/me/t/session?next=guest', untilWords: 'until then.' }));
  assert.match(link, /<a href="\/papic\/me\/t\/session\?next=guest&amp;add=phone" class="[^"]*\bmin-h-11\b[^"]*\bw-full\b/);
  assert.ok(link.includes(ADD_PHONE_PHOTOS_LABEL));
  const shots = { shots: [], total: 0 } as unknown as React.ComponentProps<typeof YourShotsGallery>['shots'];
  const base = { shots, qrToken: 't', cameraOn: true, everyoneHref: null };
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(YourShotsGallery, base)), /data-add-phone-photos-link/, 'the door is drawn with no gate behind it');
  assert.match(
    renderToStaticMarkup(React.createElement(YourShotsGallery, { ...base, addFromPhone: { href: '/go', untilWords: 'until then.' } })),
    /data-add-phone-photos-link=""[\s\S]*href="\/go\?add=phone"/,
  );
});

test('G4 · the live camera stays closed after the day', () => {
  const NOW_ON = { earlyAllowed: true, eventDate: DAY, eventDatePrecision: 'day', eventEndDate: null, windowStart: null, windowEnd: null } as const;
  assert.equal(guestCaptureGate({ ...NOW_ON, nowMs: ms('2026-12-20T09:00:00+08:00') }).state, 'closed');
  assert.equal(guestCaptureGate({ ...NOW_ON, earlyAllowed: false, nowMs: ms('2027-01-05T09:00:00+08:00') }).state, 'closed');
  assert.doesNotMatch(read('lib/papic-guest-window.ts'), /afterTheDayAdds|AFTER_THE_DAY_ADD_DAYS/, 'the 30 days reached the camera’s own gate');
  // The door is a child of the closed screen — the camera component is not what the page returns there.
  const page = read('app/papic/guest/page.tsx');
  const closed = page.slice(page.indexOf("if (gate.state !== 'open' && !chapter) {"), page.indexOf('const [\n    { data: g, error: guestReadError },'));
  assert.ok(closed.length > 200, 'the closed branch moved');
  assert.match(closed, /\{phoneDoor\}/);
  assert.doesNotMatch(closed, /<PapicGuestCapture/);
});

test('G5 · a late upload is checked, charged and dated exactly as on the day', () => {
  const lane = read('lib/papic-upload/guest-lane.server.ts');
  assert.match(lane, /patch\.phone_upload = held \? 'waiting' : 'live';/, 'the couple’s check is bypassed');
  assert.match(lane, /if \(held\) patch\.hidden_at = new Date\(\)\.toISOString\(\);/);
  assert.match(lane, /patch\.taken_at_source = 'exif';/, 'a hand-add lost its own taken date (#9065)');
  assert.match(lane, /papicCaptureCost\(mediaType, durationMs, isPhoneUpload\(body\) \? 'upload' : 'camera'\)/, 'the price moved');
  assert.match(
    lane,
    /\(isPhoneUpload\(body\)\s*\? \(await phoneUploadGate\(session, admin, phoneShotInstant\(body\)\)\)\.res\s*: null\) \?\?\s*\(await chapterGate\(session, admin, body, judgedShotInstant\(body\.captured_at_ms, Date\.now\(\)\)\)\)\.res \?\?\s*\(await moderationRefusal\(session, admin\)\) \?\?\s*\(await creditRefusal\(/,
    'a gate left the chain: window · terms and block · credits',
  );
  assert.match(lane, /if \(prior\.phone_upload !== 'waiting'\) await afterVisible\(session, captureId\);/, 'a held upload reaches the wall unchecked');
  // The sheet is the camera's own — the same queue, marked a phone upload.
  const doorSrc = read('app/papic/guest/_components/add-phone-photos-door.tsx');
  assert.match(doorSrc, /import\('\.\/add-from-phone-sheet'\)\.then\(\(m\) => m\.AddFromPhoneSheet\)/, 'the door grew an upload path of its own');
  assert.match(read('app/papic/guest/_components/add-from-phone-sheet.tsx'), /source: PHONE_UPLOAD_SOURCE/);
});

test('G6 · put away → no door; after the 30 days → no door, and the words say photos can no longer be added', () => {
  assert.equal(on('2026-12-19', { archived: true }).state, 'put_away');
  assert.equal(addsStillTaken(on('2026-12-19', { archived: true })), false);
  assert.equal(on('2026-12-10', { archived: true }).state, 'not_yet', 'before the day the gate decides nothing');
  assert.equal(ADD_PHONE_PHOTOS_OVER_WORDS, 'Photos can no longer be added.');
  for (const file of ['app/papic/guest/page.tsx', 'app/papic/me/[token]/page.tsx']) {
    assert.match(read(file), /adds\?\.state === 'over' \? `\$\{\w+\.sub\} \$\{ADD_PHONE_PHOTOS_OVER_WORDS\}` : \w+\.sub/, `${file} says nothing once the 30 days have passed`);
  }
  const gate = /async function phoneUploadGate[\s\S]*?\n}/.exec(read('lib/papic-upload/guest-lane.server.ts'))?.[0] ?? '';
  assert.match(gate, /adds\.state === 'put_away' \? \{ status: 'event_put_away' \} : \{ error: 'uploads_closed' \}/);
  assert.match(read('app/papic/guest/_components/add-from-phone-sheet.tsx'), /config\?\.closedWords \?\? `\$\{openingASentence\(hosts\)\} aren’t taking photos from phones for this event\.`/);
});

test('S1 · a supplier: the album import on "What you shot" is not shut by the day — only the shutter is', () => {
  const route = read('app/api/vendor/papic-portfolio-import/route.ts');
  assert.doesNotMatch(route, /eventClockOf|clockPartOpen|menu === 'after'|manilaTodayISO|event_date/, 'the supplier’s own add now closes with the day');
  assert.match(route, /fetchVendorRoomEvents\(supabase, vendorProfileId\)\)\.some\(\(b\) => b\.eventId === eventId\)/, 'premise: only an event the shop is booked on');
  const desk = read('app/vendor-dashboard/on-the-day/live/[eventId]/_components/papic-desk-body.tsx');
  assert.match(desk, /title=\{isEventDay \? 'Papic capture' : 'What you shot'\}/);
  assert.match(desk, /\{isEventDay && capture \? \(\s*<PapicCaptureController/, 'the shutter shows after the day');
  assert.match(desk, /\{album\}/, 'the album (and its import) left the desk');
  assert.match(read('lib/papic-upload/vendor-lane.server.ts'), /return eventClockOf\(ev, \{ nowMs: shotAtMs \}\)\.menu === 'after';/, 'premise: the supplier’s live camera closes with the day');
});

test('S2 · a supplier the couple adds themselves (and their claim link) is not shut by the day', () => {
  const actions = read('app/dashboard/[eventId]/vendors/actions.ts');
  const body = (head: string) => {
    const at = actions.indexOf(head);
    assert.ok(at >= 0, `${head} is gone`);
    const end = actions.indexOf('\n}\n', at);
    return actions.slice(at, end);
  };
  for (const head of [
    'export async function addManualSupplier(',
    'async function createManualVendor(',
    'async function attachManualVendorToCategory(',
    'export async function createManualVendorInvite(',
  ]) {
    assert.doesNotMatch(body(head), /event_date|event_end_date|manilaTodayISO|phTodayIso|isFinishedEvent|eventClockOf/, `${head} now asks what day it is`);
  }
});
