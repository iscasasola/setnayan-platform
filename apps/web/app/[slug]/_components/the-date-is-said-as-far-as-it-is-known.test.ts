/**
 * 📅 A guest reads the date only as far as the hosts chose it: a month, or the day.
 *
 * `events.event_date` holds a stand-in day while `event_date_precision` is 'month'. (A 'year' row is its day until the older
 * rows are marked, lib/event-date-words.ts.) Every place a guest
 * reads, counts to, or saves the date asks `eventDateWords` / `knownEventDay` (lib/event-date-words.ts); this file
 * draws the places with each precision and looks for a day nobody chose.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { eventDateWords, formatEventDate, knownEventDay } from '@/lib/event-date-words';
import { resolveStdFilmContent, defaultInvitationLaunchIso } from '@/lib/save-the-date-content';
import { passCardFileName, passCardsZipFileNameOf } from '@/lib/pass-card';
import { greetingDateLine } from '@/lib/guest-greeting';
import { joinDoorMeta } from '@/lib/join-door-meta';
import { printedDate } from '@/lib/print-pieces';
import { greetingWhen } from '../_lib/day-words';

(globalThis as { React?: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}

const h = React.createElement as (type: unknown, props?: unknown) => React.ReactElement;
/** The words on the page, tags gone. */
const draw = (el: React.ReactElement) => renderToString(el).replace(/<!-- -->/g, '');
const words = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const MONTH = { date: '2027-07-01', precision: 'month', says: 'July 2027' };
const STAND_INS = [MONTH, { date: '2027-01-01', precision: 'month', says: 'January 2027' }];
/** The first of the month, in any of the ways a page writes it. */
const A_DAY = /(?:January|July|Jan|Jul)\s+0?1\b|\b0?1\s+(?:January|July)|first of|0[17]\.01\.27|I · (?:I|VII) ·|2027-0[17]-01/;

test('the shared functions, per precision', () => {
  assert.equal(eventDateWords('2027-07-18', 'day'), 'July 18, 2027');
  assert.equal(eventDateWords('2027-07-01', 'month'), 'July 2027');
  assert.equal(eventDateWords(null, 'year'), '');
  assert.equal(eventDateWords('not a date', 'month'), '');
  assert.equal(knownEventDay('2027-07-18', 'day'), '2027-07-18');
  assert.equal(knownEventDay('2027-07-01', 'month'), null);
  assert.equal(knownEventDay('2027-07-18T00:00:00Z', 'day'), '2027-07-18');
  assert.equal(knownEventDay('', 'day'), null);
  // The first of a month can be the chosen day.
  assert.equal(knownEventDay('2027-01-01', 'day'), '2027-01-01');
  assert.equal(eventDateWords('2027-01-01', 'day'), 'January 1, 2027');
});

test('a precision that was not read keeps the day, and so does an older row that holds a picked day', () => {
  for (const p of [undefined, null]) assert.equal(eventDateWords('2027-07-18', p), 'July 18, 2027');
  for (const day of ['2027-07-18', '2027-01-01']) assert.equal(knownEventDay(day, 'year'), day);
  assert.equal(eventDateWords('2027-07-18', 'year'), formatEventDate('2027-07-18'));
});

test('the cover: the words in every date format, never a day', async () => {
  const { PahinaMasthead } = await import('./pahina-masthead');
  const cover = (date: string, precision: string, elements: unknown = null) =>
    draw(h(PahinaMasthead, { displayName: 'Ana & Ben', eventDate: date, datePrecision: precision, venueName: 'The Hall', elements }));
  for (const s of STAND_INS) {
    for (const format of [undefined, 'long', 'short', 'dots', 'numeric', 'weekday', 'roman']) {
      const html = cover(s.date, s.precision, format ? { date: { format } } : null);
      assert.ok(words(html).includes(s.says), `${s.precision} · ${format ?? 'plain'}`);
      assert.doesNotMatch(html, A_DAY, `${s.precision} · ${format ?? 'plain'}`);
    }
  }
  assert.ok(words(cover('2027-07-18', 'day')).includes('July 18, 2027'));
});

test('the details in every style, and the keepsake', async () => {
  const { DetailsBigDate, DetailsCard } = await import('./event-details-styles');
  const { PahinaKeepsake } = await import('./pahina-keepsake');
  for (const s of STAND_INS) {
    const props = { dateIso: knownEventDay(s.date, s.precision), dateLabel: eventDateWords(s.date, s.precision), places: [] };
    for (const el of [
      h(DetailsBigDate, props),
      h(DetailsCard, props),
      h(PahinaKeepsake, { variant: 'accepted', displayName: 'Ana & Ben', guestId: 'g1', tableLabel: null, venueName: null, eventDate: s.date, datePrecision: s.precision }),
    ]) {
      const html = draw(el);
      assert.ok(words(html).includes(s.says), s.precision);
      assert.doesNotMatch(html, A_DAY, s.precision);
    }
  }
});

test('the Save the Date: the month in words, no countdown and nothing for a calendar', async () => {
  for (const s of STAND_INS) {
    const film = resolveStdFilmContent({
      displayName: 'Ana & Ben',
      dateIso: s.date,
      datePrecision: s.precision,
      launchDateIso: defaultInvitationLaunchIso(s.date, s.precision),
      publicId: 'S89E-7H2K9MNP3Q',
    });
    assert.equal(film.dateLabel, s.says);
    assert.equal(film.dateBig, null);
    assert.equal(film.gcalUrl, null);
    assert.equal(film.icsHref, null);
    assert.equal(film.launchLabel, null, 'no opening day is promised from a stand-in');
  }
  const known = resolveStdFilmContent({ displayName: 'Ana & Ben', dateIso: '2027-07-18', datePrecision: 'day', publicId: 'S89E-7H2K9MNP3Q' });
  assert.equal(known.dateLabel, 'July 18, 2027');
  assert.equal(known.dateBig, '07.18.27');
  assert.ok(known.gcalUrl && known.icsHref);
  assert.equal(defaultInvitationLaunchIso('2027-07-18', 'day'), defaultInvitationLaunchIso('2027-07-18'));

  const { SaveTheDateView } = await import('./save-the-date');
  const plain = (date: string, precision: string) =>
    draw(h(SaveTheDateView, { showTextHero: true, venueAddress: null, displayName: 'Ana & Ben', dateIso: date, datePrecision: precision, venueName: 'The Hall', publicId: 'S89E-7H2K9MNP3Q' }));
  for (const s of STAND_INS) {
    const html = plain(s.date, s.precision);
    assert.ok(words(html).includes(s.says), s.precision);
    assert.doesNotMatch(html, A_DAY, s.precision);
    assert.doesNotMatch(html, /calendar\.google|text\/calendar|days to go/i, s.precision);
  }
  assert.match(plain('2027-07-18', 'day'), /calendar\.google/);
});

test('the greeting on the canvas says the month, with its own words', async () => {
  const { MakerGuestScenes } = await import('./maker-guest-scenes');
  const says = (date: string, precision: string) =>
    words(draw(h(MakerGuestScenes, { show: { greeting: true, pass: false, rsvp: false }, when: greetingWhen(date, precision), solemn: false, mark: () => null })));
  assert.match(says(MONTH.date, 'month'), /celebrate with you in July 2027/);
  assert.match(says('2027-07-18', 'day'), /celebrate with you on July 18, 2027/);
});

test('one page, one answer: for every kind of row the cover, the greeting, its date line, the door and the prints agree', () => {
  for (const [date, precision] of [['2027-12-12', 'day'], ['2027-12-12', 'year'], ['2027-01-01', 'year'], ['2027-12-01', 'month']] as const) {
    const cover = eventDateWords(date, precision);
    const when = greetingWhen(date, precision);
    assert.equal(when?.day ?? when?.loosely?.replace(/^in /, ''), cover, `the greeting, ${precision}`);
    assert.equal(greetingDateLine(date, precision), cover, `its date line, ${precision}`);
    assert.ok(joinDoorMeta({ event_date: date, event_date_precision: precision, venue_name: null })?.includes(cover), `the door, ${precision}`);
    assert.ok(printedDate(date, precision)?.includes(cover), `the prints, ${precision}`);
  }
});

test('a saved file is named by the day only when there is one', () => {
  for (const s of STAND_INS) {
    assert.equal(passCardsZipFileNameOf({ display_name: 'Ana & Ben', event_date: s.date, event_date_precision: s.precision }), 'Ana-Ben-tickets.zip');
    assert.doesNotMatch(passCardFileName({ guestName: 'A Guest', eventName: 'Ana & Ben', eventDate: knownEventDay(s.date, s.precision) }), /2027/);
  }
  assert.equal(passCardsZipFileNameOf({ display_name: 'Ana & Ben', event_date: '2027-07-18', event_date_precision: 'day' }), 'Ana-Ben-2027-07-18-tickets.zip');
});

const ROOT = join(__dirname, '..', '..', '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

test('no page of the Event Hub prints the stored day by itself', () => {
  const pages = (readdirSync(join(ROOT, 'app/[slug]'), { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx'));
  assert.ok(pages.length > 50, 'the scan reads the pages');
  const bare = pages.filter((f) => /(?:formatEventDate|formatHubDate|shortDate|daysToGo|postmarkDate)\(\s*(?:event|ev|row)\w*\??\.event_date\b/.test(read(`app/[slug]/${f}`)));
  assert.deepEqual(bare, []);
  // Whoever hands the cover, the keepsake or the film a date hands its precision with it.
  const without = pages.flatMap((f) =>
    [...read(`app/[slug]/${f}`).matchAll(/<(PahinaMasthead|PahinaKeepsake|SaveTheDateView|InvitationSkeleton)\b[\s\S]*?\/>/g)]
      .filter((m) => /(?:eventDate|dateIso)=\{event\.event_date/.test(m[0]) && !/datePrecision=/.test(m[0]))
      .map((m) => `${f}: ${m[1]}`),
  );
  assert.deepEqual(without, []);
});

test('the reminder letters and the screen on the wall read the precision', () => {
  const letters = read('lib/guest-reminder-emails.ts');
  assert.match(letters, /\$\{EVENT_CLOCK_COLUMNS\}/, 'the clock’s columns carry the precision');
  assert.match(read('lib/event-clock.ts'), /EVENT_CLOCK_COLUMNS =[^;]*event_date_precision/);
  const one = letters.slice(letters.indexOf('async function remindOneEvent('));
  const stop = one.indexOf('if (!knownEventDay(ev.event_date, ev.event_date_precision)) return null;');
  assert.ok(stop > 0 && stop < one.indexOf('dueMilestone('), 'asked before a milestone is counted');
  assert.match(read('app/live/_lib/load-screen.ts'), /eventDateWords\(event\.event_date, event\.event_date_precision, 'en-PH'\)/);
});
