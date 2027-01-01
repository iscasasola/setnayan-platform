/** A booked shop reads the ceremony's place and the reception's as the hosts see them, only where it read the typed place before. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { resolveEventVenues, type VenueBookings } from '@/lib/event-venues';
import { shopPlaceNames, shopPlaces } from '@/lib/shop-places';

let row: Record<string, unknown> | null = null;
let vendors: Record<string, unknown>[] = [];
let asked: string[] = [];
{
  const Mod = createRequire(import.meta.url)('node:module');
  const load = Mod._load;
  const query = (table: string) => {
    asked.push(table);
    const q: Record<string, unknown> = {};
    for (const k of ['select', 'eq', 'is', 'in', 'limit']) q[k] = () => q;
    q.maybeSingle = async () => ({ data: row, error: null });
    q.then = (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve({ data: table === 'event_vendors' ? vendors : [], error: null }).then(ok, no);
    return q;
  };
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request.endsWith('supabase/admin')) return { createAdminClient: () => ({ from: query }) };
    return load.call(this, request, ...rest);
  };
}

const none: VenueBookings = { ceremony: null, reception: null };
const booked = (name: string, address: string | null = null) => ({ name, address, latitude: null, longitude: null, pinFrom: 'manual' as const, vendorId: null, placeKey: null, photos: [] });
const typed = { std_film_ceremony_name: 'San Agustin Church', ceremony_venue_address: 'Intramuros', std_film_venue_name: 'Blue Lake House', venue_name: 'Blue Lake House', venue_address: 'Tagaytay' };

test('two places are two rows, one place is one, and only what is known is said', () => {
  const two = shopPlaces(resolveEventVenues(none, typed));
  assert.deepEqual(two, [
    { label: 'Ceremony', name: 'San Agustin Church', address: 'Intramuros' },
    { label: 'Reception', name: 'Blue Lake House', address: 'Tagaytay' },
  ]);
  assert.equal(shopPlaceNames(two), 'San Agustin Church · Blue Lake House');
  assert.deepEqual(shopPlaces(resolveEventVenues(none, { ...typed, std_film_ceremony_name: ' blue lake house', ceremony_venue_address: null })).map((p) => p.label), ['Venue']);
  assert.deepEqual(shopPlaces(resolveEventVenues(none, { std_film_venue_name: 'Hall' })), [{ label: 'Venue', name: 'Hall', address: null }]);
  assert.deepEqual(shopPlaces(resolveEventVenues({ ceremony: null, reception: booked('Hall') }, {})).map((p) => p.label), ['Venue']);
  assert.deepEqual(shopPlaces(resolveEventVenues(none, { std_film_ceremony_name: 'Church' })).map((p) => p.label), ['Ceremony']);
  assert.deepEqual(shopPlaces(resolveEventVenues(none, { venue_latitude: 14.1, venue_longitude: 121 })), [], 'a pin alone has nothing to read');
  assert.equal(shopPlaceNames([]), null);
});

test('a booked place answers with its own name, unless the hosts chose "Enter your own"', () => {
  assert.equal(shopPlaceNames(shopPlaces(resolveEventVenues({ ceremony: null, reception: booked('Garden Hall') }, typed))), 'San Agustin Church · Garden Hall');
  assert.equal(shopPlaceNames(shopPlaces(resolveEventVenues({ ...none, offered: { ceremony: null, reception: booked('Garden Hall') } }, typed))), 'San Agustin Church · Blue Lake House');
});

test('nothing is read for a shop that may not read the event’s place today', async () => {
  const { readShopPlaces } = await import('@/lib/shop-places.server');
  row = typed;
  vendors = [{ category: 'venue', status: 'contracted', vendor_name: 'Garden Hall', updated_at: '2026-12-01' }];
  const open = { stage: 'unlocked', access: { reason: 'fee_settled' } };
  const may = (over: object) => ({ booked: true, gate: open, brief: { event: {} }, ...over }) as never;
  for (const over of [
    { booked: false },
    { brief: null },
    { gate: { stage: 'booked_fee_due', access: { reason: 'fee_due' } } },
    { gate: { stage: 'unlocked', access: { reason: 'fee_unreadable' } } },
    { brief: { event: {}, withheld: ['venue'] } },
  ]) {
    asked = [];
    assert.equal(await readShopPlaces('e1', may(over)), null, JSON.stringify(over));
    assert.deepEqual(asked, [], 'not even asked');
  }
  assert.equal(shopPlaceNames((await readShopPlaces('e1', may({})))!), 'San Agustin Church · Garden Hall');
  row = null;
  assert.equal(await readShopPlaces('e1', may({})), null, 'not read: the caller keeps the typed place');
});

test('every page that asks hands over the fee gate and the brief, and falls back to the typed place', () => {
  const client = readFileSync('app/vendor-dashboard/clients/[eventId]/page.tsx', 'utf8');
  assert.match(client, /readShopPlaces\(eventId, \{ booked: isBooked, gate: feeGate, brief: rawBrief \}\)\) \?\?\n\s+\(brief\.event\.venue_name/);
  const live = readFileSync('app/vendor-dashboard/on-the-day/live/[eventId]/page.tsx', 'utf8');
  assert.match(live, /readShopPlaces\(eventId, \{ booked: true, gate: feeGate, brief \}\)/);
  const hub = readFileSync('app/vendor-dashboard/on-the-day/page.tsx', 'utf8');
  assert.match(hub, /readShopPlaces\(selected\.eventId, \{ booked: open, gate: placeGate, brief \}\)/);
  // An inquiry's card still says the brief's own place or area.
  assert.match(client, /venue: brief\.event\.venue_name \|\| regionLabel\(brief\.event\.region\),\n\s+budget/);
});

test('the day’s page and the live page say both places in full, never cut to the first', () => {
  const hub = readFileSync(join(process.cwd(), 'app/vendor-dashboard/on-the-day/_components/hub-screen.tsx'), 'utf8');
  const line = hub.slice(0, hub.indexOf("{[day ?? 'Date not set yet', place]")).split('<p ').pop()!;
  assert.doesNotMatch(line, /truncate|line-clamp/);
  const css = readFileSync(join(process.cwd(), 'app/vendor-dashboard/_components/set-two/set-two.module.css'), 'utf8');
  assert.doesNotMatch(css.match(/\.dayClockPlace \{[^}]*\}/)![0], /nowrap|ellipsis|hidden/);
});
