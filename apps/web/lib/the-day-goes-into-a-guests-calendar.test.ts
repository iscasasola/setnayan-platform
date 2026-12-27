/** A guest who said yes can put the day in their calendar: the film's own entry, with no more about the place than it says. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { resolveStdFilmContent } from './save-the-date-content';
import { guestCalendarFile } from './guest-calendar';

(globalThis as unknown as { React: unknown }).React = React;
const YES = {
  displayName: 'Isabel & Andres',
  dateIso: '2027-03-13',
  datePrecision: 'day',
  venueName: 'Casa Real',
  publicId: 'S89E-TEST',
  rsvpStatus: 'attending',
  dayOver: false,
};
const text = (href: string) => decodeURIComponent(href.split(',').slice(1).join(','));

test('it is the entry the Save the Date film gives, so it is not added twice', () => {
  const mine = text(guestCalendarFile(YES)!.href);
  const film = resolveStdFilmContent({ displayName: YES.displayName, dateIso: YES.dateIso, receptionVenue: YES.venueName, publicId: YES.publicId } as never);
  const uid = (s: string) => /UID:(\S+)/.exec(s)?.[1];
  assert.ok(uid(mine));
  assert.equal(uid(mine), uid(text(film.icsHref!)));
  assert.match(mine, /DTSTART;VALUE=DATE:20270313/);
  assert.match(mine, /LOCATION:Casa Real\r\n/);
});

test('only after a yes, only for an exact day, only while it is ahead', () => {
  for (const rsvpStatus of ['declined', 'maybe', 'pending', null]) assert.equal(guestCalendarFile({ ...YES, rsvpStatus }), null, String(rsvpStatus));
  for (const datePrecision of ['month', 'year', null, undefined]) assert.equal(guestCalendarFile({ ...YES, datePrecision }), null, String(datePrecision));
  assert.equal(guestCalendarFile({ ...YES, dateIso: null }), null);
  assert.equal(guestCalendarFile({ ...YES, dayOver: true }), null);
});

test('it takes the venue’s name and nothing else about the place', () => {
  assert.doesNotMatch(text(guestCalendarFile({ ...YES, venueName: null })!.href), /LOCATION/);
  for (const rel of ['app/[slug]/page.tsx', 'app/[slug]/invite/enter/page.tsx']) {
    const call = /guestCalendarFile\(\{([\s\S]*?)\}\)/.exec(readFileSync(join(process.cwd(), rel), 'utf8'))?.[1] ?? '';
    assert.match(call, /venueName: event\.venue_name/, rel);
    assert.doesNotMatch(call, /address|latitude|longitude|city/, rel);
  }
});

test('on Me it stands with the real ticket only', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { GuestTicket } = await import('@/app/[slug]/_components/guest-ticket');
  const ticket = (state: string) =>
    renderToStaticMarkup(React.createElement(GuestTicket as never, { state, name: 'Tita', invitationUrl: 'https://x.test', calendar: guestCalendarFile(YES) } as never));
  assert.match(ticket('pass'), /data-guest-calendar/);
  assert.doesNotMatch(ticket('awaiting'), /data-guest-calendar/);
  assert.doesNotMatch(ticket('cannotCome'), /data-guest-calendar/);
});
