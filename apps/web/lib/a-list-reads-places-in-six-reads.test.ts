/**
 * A LIST'S PLACES: THE SAME AS THE PAGE'S, IN A FIXED NUMBER OF READS (coordinator, 1 Jan 2027). `placesOfEvents` reads for a whole
 * list what `loadVenueBookings` reads for one page. Both get the same rows here and must say the same.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

type Row = Record<string, unknown>;
let tables: Record<string, Row[]> = {};
let reads: string[] = [];
let down = '';
/** PostgREST as far as these two readers use it: eq, in, is, limit, and one `name:config_json->key`. */
const db = {
  from(table: string) {
    let rows = tables[table] ?? [];
    let single = false;
    let cols = '';
    const q: Row = {};
    q.select = (c: string) => ((cols = c), q);
    q.eq = (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), q);
    q.is = (k: string, v: unknown) => ((rows = rows.filter((r) => (r[k] ?? null) === v)), q);
    q.in = (k: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[k]))), q);
    q.limit = (n: number) => ((rows = rows.slice(0, n)), q);
    q.maybeSingle = () => ((single = true), q);
    q.then = (ok: (v: unknown) => unknown) => {
      reads.push(table);
      if (down === table) return Promise.resolve({ data: null, error: { message: 'down' } }).then(ok);
      const json = /(\w+):config_json->(\w+)/.exec(cols);
      const data = json ? rows.map((r) => ({ event_id: r.event_id, [json[1]!]: (r.config_json as Row | null)?.[json[2]!] ?? null })) : rows;
      return Promise.resolve({ data: single ? (data[0] ?? null) : data, error: null }).then(ok);
    };
    return q;
  },
};
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request.endsWith('/supabase/admin')) return { createAdminClient: () => db };
    if (request.endsWith('/vendor-event-fee-access.server')) return { resolveEventFeeGates: async () => new Map() };
    return load.call(this, request, ...rest);
  };
}
const { placesOfEvents, readShopPlaces } = require('./shop-places.server') as typeof import('./shop-places.server');

const event = (id: string, over: Row = {}): Row => ({
  event_id: id,
  venue_name: 'Typed Hall',
  venue_address: '1 Typed St',
  std_film_ceremony_name: 'Typed Church',
  ceremony_venue_address: '2 Typed St',
  ...over,
});
const booking = (eventId: string, category: string, name: string, over: Row = {}): Row => ({ event_id: eventId, vendor_id: `${eventId}-${category}-${name}`, category, status: 'contracted', vendor_name: name, updated_at: '2026-12-01', archived_at: null, ...over });
const own = (id: string) => ({ event_id: id, widget_type: 'venue_map', config_json: { venue: { reception: { source: 'own' } } } });

/** Added by hand, still being considered, a payment logged; its contact card says where it is, or nothing. */
const paid = (category: string, name: string, address: string | null, over: Row = {}) => {
  const e = tables.events!.at(-1)!.event_id as string;
  tables.event_vendors!.push(booking(e, category, name, { status: 'considering', manual_vendor_id: `paid-${e}`, vendor_payments: [{ payment_refused_at: null }], ...over }));
  tables.event_manual_vendors!.push({ manual_vendor_id: `paid-${e}`, event_id: e, address, address_latitude: null, address_longitude: null });
};

const CASES: Record<string, () => void> = {
  'typed only': () => {},
  'nothing typed, nothing booked': () => Object.assign(tables.events!.at(-1)!, { venue_name: null, venue_address: null, std_film_ceremony_name: null, ceremony_venue_address: null }),
  booked: () => {
    const e = tables.events!.at(-1)!.event_id as string;
    tables.event_vendors!.push(booking(e, 'venue', 'Lake House', { manual_vendor_id: `card-${e}` }), booking(e, 'religious_venue', 'San Agustin', { source_venue_directory_id: 'dir' }));
    tables.event_manual_vendors!.push({ manual_vendor_id: `card-${e}`, event_id: e, address: '3 Lake St', address_latitude: '14.1', address_longitude: '121.1' });
  },
  'a shop of ours, with its own address': () => {
    const e = tables.events!.at(-1)!.event_id as string;
    tables.event_vendors!.push(booking(e, 'venue', 'Shop Hall', { marketplace_vendor_id: 'shop' }), booking(e, 'church_fees', 'Chapel Office', { linked_vendor_profile_id: 'shop2' }));
  },
  'Enter your own': () => {
    const e = tables.events!.at(-1)!.event_id as string;
    tables.event_vendors!.push(booking(e, 'venue', 'Lake House'));
    tables.invitation_widgets!.push(own(e), { event_id: e, widget_type: 'intro', config_json: { venue: { ceremony: { source: 'own' } } } });
  },
  'both the same place': () => {
    const e = tables.events!.at(-1)!.event_id as string;
    tables.event_vendors!.push(booking(e, 'venue', 'Garden Chapel', { marketplace_vendor_id: 'shop' }), booking(e, 'religious_venue', 'Garden  chapel', { marketplace_vendor_id: 'shop' }));
  },
  'an archived row, a considered one and another category': () => {
    const e = tables.events!.at(-1)!.event_id as string;
    tables.event_vendors!.push(booking(e, 'venue', 'Old House', { archived_at: '2026-12-02' }), booking(e, 'venue', 'Maybe House', { status: 'considering' }), booking(e, 'catering', 'Lab Kitchen'));
  },
  'a hand-added venue with a logged payment': () => paid('venue', 'Paid House', '7 Paid St'),
  'a hand-added church with a logged payment': () => paid('religious_venue', 'Paid Church', '8 Paid St'),
  'a payment the supplier says never arrived': () => paid('venue', 'Paid House', '7 Paid St', { vendor_payments: [{ payment_refused_at: '2026-12-03' }] }),
  'a venue that joined, whose booking ended with its payment on record': () => paid('venue', 'Ended House', '7 Ended St', { marketplace_vendor_id: 'shop', booking_ends: [{ state: 'agreed' }] }),
  'a venue that joined, released by a new date with its payment on record': () => paid('venue', 'Released House', '8 Ended St', { marketplace_vendor_id: 'shop', date_answers: [{ answer: 'unlocked' }] }),
  'a paid venue, but Enter your own': () => {
    paid('venue', 'Paid House', '7 Paid St');
    tables.invitation_widgets!.push(own(tables.events!.at(-1)!.event_id as string));
  },
  'a paid venue with no address, over a typed one that has': () => paid('venue', 'Paid House', null),
  'a paid venue with no address, and nothing typed to find': () => {
    Object.assign(tables.events!.at(-1)!, { venue_address: null });
    paid('venue', 'Paid House', null);
  },
  'a paid venue beside a confirmed one': () => {
    paid('venue', 'Paid House', '7 Paid St', { updated_at: '2026-12-20' });
    tables.event_vendors!.push(booking(tables.events!.at(-1)!.event_id as string, 'venue', 'Confirmed House'));
  },
  'a shop found on Setnayan is booked by its yes, not by a payment': () => {
    const e = tables.events!.at(-1)!.event_id as string;
    tables.event_vendors!.push(booking(e, 'venue', 'Shop Hall', { status: 'considering', marketplace_vendor_id: 'shop', vendor_payments: [{ payment_refused_at: null }] }));
  },
  'two booked: the one touched last': () => {
    const e = tables.events!.at(-1)!.event_id as string;
    tables.event_vendors!.push(booking(e, 'venue', 'First House'), booking(e, 'venue', 'Second House', { updated_at: '2026-12-09' }));
  },
  'a contact card of another event': () => {
    const e = tables.events!.at(-1)!.event_id as string;
    tables.event_vendors!.push(booking(e, 'venue', 'Lake House', { manual_vendor_id: 'card-elsewhere' }));
    tables.event_manual_vendors!.push({ manual_vendor_id: 'card-elsewhere', event_id: 'elsewhere', address: '9 Other St', address_latitude: null, address_longitude: null });
  },
};
const fill = (times = 1) => {
  tables = {
    events: [],
    event_vendors: [],
    invitation_widgets: [],
    event_manual_vendors: [],
    venue_directory: [{ venue_directory_id: 'dir', hq_address: '5 Luna St', hq_latitude: 14.5, hq_longitude: 120.9 }],
    vendor_profiles: [
      { vendor_profile_id: 'shop', hq_address: '6 Shop St', hq_latitude: 14.6, hq_longitude: 121, portfolio_r2_keys: [], public_visibility: 'verified' },
      { vendor_profile_id: 'shop2', hq_address: null, hq_latitude: null, hq_longitude: null, portfolio_r2_keys: [], public_visibility: 'verified' },
    ],
  };
  const ids: string[] = [];
  for (let n = 0; n < times; n++)
    for (const [name, build] of Object.entries(CASES)) {
      ids.push(`${name} ${n}`);
      tables.events!.push(event(ids.at(-1)!));
      build();
    }
  reads = [];
  down = '';
  return ids;
};
const unlocked = { booked: true, gate: { stage: 'unlocked', access: { reason: 'settled' } }, brief: {} } as unknown as Parameters<typeof readShopPlaces>[1];

test('a list says the same places as the page, case by case', async () => {
  const ids = fill();
  const list = await placesOfEvents(ids);
  assert.equal(list.size, ids.length);
  for (const id of ids) assert.deepEqual(list.get(id), await readShopPlaces(id, unlocked), id);
  const names = (id: string) => list.get(`${id} 0`)!.map((p) => [p.name, p.address]);
  // The page's own rules, said once in plain values, so both readers cannot be wrong in the same way.
  assert.deepEqual(names('typed only'), [['Typed Church', '2 Typed St'], ['Typed Hall', '1 Typed St']]);
  assert.deepEqual(names('booked'), [['San Agustin', '5 Luna St'], ['Lake House', '3 Lake St']]);
  assert.deepEqual(names('Enter your own'), [['Typed Church', '2 Typed St'], ['Typed Hall', '1 Typed St']]);
  assert.equal(names('both the same place').length, 1);
  assert.deepEqual(names('a contact card of another event')[1], ['Lake House', null]);
  const TYPED = [['Typed Church', '2 Typed St'], ['Typed Hall', '1 Typed St']];
  assert.deepEqual(names('a hand-added venue with a logged payment'), [TYPED[0], ['Paid House', '7 Paid St']]);
  assert.deepEqual(names('a hand-added church with a logged payment'), [['Paid Church', '8 Paid St'], TYPED[1]]);
  for (const same of ['a payment the supplier says never arrived', 'a paid venue, but Enter your own', 'a paid venue with no address, over a typed one that has', 'a shop found on Setnayan is booked by its yes, not by a payment', 'a venue that joined, whose booking ended with its payment on record', 'a venue that joined, released by a new date with its payment on record'])
    assert.deepEqual(names(same), TYPED, same);
  assert.deepEqual(names('a paid venue with no address, and nothing typed to find')[1], ['Paid House', null]);
  assert.deepEqual(names('a paid venue beside a confirmed one')[1], ['Confirmed House', null]);
  assert.deepEqual(names('an archived row, a considered one and another category')[1], ['Typed Hall', '1 Typed St']);
});

test('sixty events are as many reads as a few', async () => {
  await placesOfEvents(fill());
  const few = reads.length;
  assert.equal(few, 6);
  const many = fill(4).slice(0, 60);
  await placesOfEvents(many);
  assert.deepEqual([many.length, reads.length], [60, few]);
  fill();
  await placesOfEvents(['typed only 0']);
  assert.equal(reads.length, 2, 'nothing booked: nothing more is read');
});

test('a list that could not be read names no place; an address that could not be read leaves the name', async () => {
  const said = console.error;
  console.error = () => {};
  try {
    for (const table of ['events', 'event_vendors']) {
      const ids = fill();
      down = table;
      assert.equal((await placesOfEvents(ids)).size, 0, table);
    }
    fill();
    down = 'event_manual_vendors';
    assert.deepEqual((await placesOfEvents(['booked 0'])).get('booked 0')!.map((p) => p.name), ['San Agustin', 'Lake House']);
  } finally {
    console.error = said;
  }
});

test('the hosts read which place their guests see while a paid one has no address', () => {
  const { bookedPlaceLine } = require('./venue-pin-door') as typeof import('./venue-pin-door');
  assert.equal(bookedPlaceLine('Typed Hall', false), 'Your Event Hub shows “Typed Hall” until this place has an address');
  assert.equal(bookedPlaceLine('Typed Hall', false, 'Lake House'), bookedPlaceLine('Typed Hall', false), 'the guests read the typed one: that is said');
  assert.equal(bookedPlaceLine(null, false, 'Lake House'), 'Guests see “Lake House” without an address. Add it here.');
  assert.equal(bookedPlaceLine(null, true), 'Booked · follows the booking · pinned on the map');
});

/* ⚡ The guest page opens hundreds of times at once (`guest-page-reads.test.ts`). It remembers the bookings under the event's stamp; a
   payment doesn't move that stamp, so payments are asked for each time, and only where one could make a venue the place. */
test('a page asks for payments only where one could decide', async () => {
  const sent = async (id: string) => {
    fill();
    await readShopPlaces(`${id} 0`, unlocked);
    return reads.filter((t) => t === 'event_vendors').length;
  };
  for (const id of ['typed only', 'booked', 'a shop of ours, with its own address', 'Enter your own', 'a shop found on Setnayan is booked by its yes, not by a payment', 'a paid venue beside a confirmed one'])
    assert.equal(await sent(id), 1, id);
  for (const id of ['a hand-added venue with a logged payment', 'a payment the supplier says never arrived', 'an archived row, a considered one and another category']) assert.equal(await sent(id), 2, id);
});

test('the bookings are remembered until they change; the payments never are', async () => {
  const { readFileSync } = require('node:fs') as typeof import('node:fs');
  const { sharedReadFor } = require('./event-shared-reads') as typeof import('./event-shared-reads');
  const { BOOKED_BY_PAYMENT_EMBED } = require('./booked-by-payment') as typeof import('./booked-by-payment');
  const id = '11111111-1111-4111-8111-111111111111';
  const remembered = (select: string) => sharedReadFor({ method: 'GET', url: `https://x/rest/v1/event_vendors?${new URLSearchParams({ select, event_id: `eq.${id}` })}`, headers: new Headers() }, id, 1) !== null;
  const page = readFileSync(`${__dirname}/event-venues.ts`, 'utf8');
  const first = /\.from\('event_vendors'\)\s*\.select\(\s*'([^']+)'/.exec(page);
  assert.ok(first, 'the first read is a plain list of columns');
  assert.equal(remembered(first[1]!), true);
  assert.match(page, /\.select\(`vendor_id, \$\{BOOKED_BY_PAYMENT_EMBED\}`\)/);
  assert.equal(remembered(`vendor_id, ${BOOKED_BY_PAYMENT_EMBED}`), false, 'a remembered payment would show an old place');
});
