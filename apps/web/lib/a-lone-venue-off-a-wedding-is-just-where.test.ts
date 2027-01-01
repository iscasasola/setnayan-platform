/**
 * 🎂 A DEBUT WALKED AS A GUEST (30 Dec 2026). Held in one hotel, it told guests "Ceremony & Reception", and its Everyone
 * page said "The entourage hasn't been shared yet. Check back closer to the day." — for a list no debut can have.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { ENTOURAGE_ROLES } from './entourage';
import { resolveEventVenues, venueLabelOf, type VenueBooking } from './event-venues';
import { guestGreetingOf } from './guest-greeting';
import { resolveRoleSet } from './role-sets';

const none = { ceremony: null, reception: null };
const booking = (name: string): VenueBooking => ({ name, address: null, latitude: null, longitude: null, placeKey: name });
const labels = (type: string | null, bookings = none as Parameters<typeof resolveEventVenues>[0]) =>
  resolveEventVenues(bookings, { event_type: type, venue_name: 'Manila Hotel' }).map(venueLabelOf);

test('one venue: a wedding and a christening keep their words, every other type reads "Where"', () => {
  for (const type of ['wedding', 'christening', null]) assert.deepEqual(labels(type), ['Ceremony & Reception'], String(type));
  for (const type of ['debut', 'birthday', 'corporate', 'wake', 'reunion']) assert.deepEqual(labels(type), ['Where'], type);
});

test('a booked venue is no "Reception" either; two venues keep their own words', () => {
  assert.deepEqual(labels('debut', { ceremony: null, reception: booking('Manila Hotel') }), ['Where']);
  assert.deepEqual(labels('wedding', { ceremony: null, reception: booking('Manila Hotel') }), ['Reception']);
  assert.deepEqual(labels('debut', { ceremony: booking('San Agustin'), reception: booking('Manila Hotel') }), ['Ceremony', 'Reception']);
});

test('the greeting says the same word', () => {
  const venues = resolveEventVenues(none, { event_type: 'debut', venue_name: 'Manila Hotel' });
  const g = guestGreetingOf({ name: 'Ana', roleCode: null, roleWord: null, sideLabel: null, date: null, venues, venueName: null });
  assert.deepEqual(g.venues, [{ label: 'Where', name: 'Manila Hotel' }]);
});

test('no guest page prints the role word past `venueLabelOf`, and the page loader says the event type', () => {
  const read = (f: string) => readFileSync(join(__dirname, '..', 'app/[slug]', f), 'utf8');
  for (const f of ['venue-widget', 'venue-styles', 'hideable-widget-render', 'empty-states', 'event-details-styles', 'day-directions']) {
    assert.doesNotMatch(read(`_components/${f}.tsx`), /VENUE_ROLE_LABEL/, f);
    assert.match(read(`_components/${f}.tsx`), /venueLabelOf\(/, f);
  }
  assert.match(read('_lib/loaders.ts'), /const venueColumns = \{\s*event_type:/);
  assert.match(read('_lib/loaders.ts'), /resolveEventVenues\(venueBookings, venueColumns\)/);
});

test('only a wedding’s roles can fill the entourage, so only a wedding is told to check back', () => {
  const offers = (key: string | null) => resolveRoleSet(key).offeredRoles.some((r) => (ENTOURAGE_ROLES as readonly string[]).includes(r));
  assert.equal(offers('wedding'), true);
  assert.equal(offers('wedding_muslim'), true);
  for (const key of ['generic', 'birthday', 'simple', 'hangout']) assert.equal(offers(key), false, key);
  const page = readFileSync(join(__dirname, '..', 'app/[slug]/everyone/page.tsx'), 'utf8');
  assert.match(page, /: !hasEntourage \? null : \(/);
});
