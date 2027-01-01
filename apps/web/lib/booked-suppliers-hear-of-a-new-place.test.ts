/**
 * 📍 THE HOSTS CHANGE WHERE THE EVENT IS; EVERY SHOP THEY BOOKED READS IT (31 Dec 2026): the ceremony's place and the
 * event's, typed or booked, exactly as the client's page shows them. A new date was told, a new place was not.
 *
 * Run (from apps/web): npx tsx --test lib/booked-suppliers-hear-of-a-new-place.test.ts
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { placeChange, placeNews, placeNoticeBody, PLACE_NOTICE_WINDOW_MS, PLACE_TITLES, type EventPlace, type EventPlaces, type PlaceNews } from './place-moved';
import { stripComments } from './strip-comments';

type Row = Record<string, unknown>;
let tables: Record<string, Row[]> = {};
let sent: Row[] = [];
let broken = false;
/** What a door left for after its answer (`after`). */
let later: Array<() => Promise<void>> = [];
let gate: { stage: string; access: { reason: string } } = { stage: 'unlocked', access: { reason: 'settled' } };
const db = {
  from(table: string) {
    let rows = tables[table] ?? [];
    let single = false;
    let patch: Row | null = null;
    let gone = false;
    const q: Row = {};
    for (const m of ['select', 'limit', 'not', 'order', 'is']) q[m] = () => q;
    q.like = (k: string, v: string) => ((rows = rows.filter((r) => String(r[k]).includes(v.replaceAll('%', '')))), q);
    q.update = (v: Row) => ((patch = v), q);
    q.delete = () => ((gone = true), q);
    q.eq = (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), q);
    q.in = (k: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[k]))), q);
    q.gte = (k: string, v: string) => ((rows = rows.filter((r) => String(r[k]) >= v)), q);
    q.maybeSingle = () => ((single = true), q);
    q.then = (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => {
      if (broken) return Promise.reject(new Error('down')).then(ok, no);
      if (patch) for (const r of rows) Object.assign(r, patch);
      if (gone) tables[table] = (tables[table] ?? []).filter((r) => !rows.includes(r));
      return Promise.resolve({ data: single ? (rows[0] ?? null) : rows, error: null }).then(ok);
    };
    return q;
  },
};
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request === 'next/server') return { after: (f: () => Promise<void>) => later.push(f) };
    if (request.endsWith('/supabase/admin')) return { createAdminClient: () => db };
    if (request.endsWith('/notification-emit'))
      return {
        emitNotification: async (n: Row) => {
          sent.push(n);
          (tables.notifications ??= []).push({ notification_id: `n${sent.length}`, user_id: n.userId, event_id: n.eventId, type: n.type, title: n.title, body: n.body, related_url: n.relatedUrl, read_at: null, created_at: new Date().toISOString() });
        },
      };
    if (request.endsWith('/shop-notice.server')) return { readClientHolders: async (_: unknown, a: { vendorProfileId: string }) => (a.vendorProfileId === 'food' ? ['am', 'food-owner'] : []) };
    if (request.endsWith('/vendor-event-fee-access.server')) return { resolveEventFeeGate: async () => gate };
    if (request.endsWith('/guest-session')) return { resolveGuestSessionSecret: () => ({ ok: true, material: 'lab-only' }) };
    return load.call(this, request, ...rest);
  };
}
const { tellBookedOfPlace, tellIfThePlacesChange, tellIfThisBookingIsAPlace } = require('./place-moved.server') as typeof import('./place-moved.server');

beforeEach(() => {
  sent = [];
  later = [];
  broken = false;
  gate = { stage: 'unlocked', access: { reason: 'settled' } };
  tables = {
    events: [{ event_id: 'e', display_name: 'Ana & Ben', event_date: '2099-02-14', event_date_precision: 'day', event_end_date: null }],
    event_vendors: [
      { event_id: 'e', marketplace_vendor_id: 'food', status: 'contracted' },
      { event_id: 'e', marketplace_vendor_id: 'food', status: 'contracted' },
      { event_id: 'e', marketplace_vendor_id: 'cake', status: 'considering' },
      { event_id: 'other', marketplace_vendor_id: 'lights', status: 'contracted' },
    ],
    vendor_profiles: [
      { vendor_profile_id: 'food', user_id: 'food-owner' },
      { vendor_profile_id: 'cake', user_id: 'cake-owner' },
      { vendor_profile_id: 'lights', user_id: 'lights-owner' },
    ],
  };
});
const notes = () => tables.notifications ?? [];
const nobody = { ceremony: null, event: null };
const save = (before: EventPlace, after: EventPlace) => tellBookedOfPlace({ eventId: 'e', before: { ceremony: null, event: before }, after: { ceremony: null, event: after }, shops: nobody });
const none = { name: null, address: null };
const hall = { name: 'Orchid Hall', address: '1 Sampaguita St' };
const lake = { name: 'Lake House', address: '2 Rosal St' };

test('only a real change counts', () => {
  assert.equal(placeChange(hall, hall), null);
  assert.equal(placeChange(hall, { name: ' Orchid  Hall ', address: '1 Sampaguita St\n' }), null);
  assert.equal(placeChange(none, { name: '', address: ' ' }), null);
  assert.deepEqual([placeChange(none, hall), placeChange(hall, lake), placeChange(hall, { ...hall, address: '9 New St' }), placeChange(hall, none)], ['set', 'moved', 'address', 'removed']);
});

const at = (event: EventPlace | null, ceremony: EventPlace | null = null): EventPlaces => ({ ceremony, event });
const news = (which: PlaceNews['which'], change: PlaceNews['change']): PlaceNews => ({ which, change });
const church = { name: 'San Agustin Church', address: '3 Luna St' };
const chapel = { name: 'Old Chapel', address: '4 Rizal St' };

test('the words say the places that stand now, the ceremony first, and never the street', () => {
  const say = (n: PlaceNews, now: EventPlaces | null) => {
    const body = placeNoticeBody(n, 'Ana & Ben', now);
    assert.doesNotMatch(body, /\bSt\b/);
    assert.ok(body.endsWith(' Your booking stays as it is.'));
    return `${PLACE_TITLES[n.which][n.change]} | ${body.slice(0, -' Your booking stays as it is.'.length)}`;
  };
  assert.equal(say(news('event', 'moved'), at(lake)), 'The place changed | Ana & Ben changed the place of their event to Lake House.');
  assert.equal(say(news('event', 'set'), at(hall)), 'The place is set | Ana & Ben set the place of their event: Orchid Hall.');
  assert.equal(say(news('event', 'address'), at(hall)), 'The address changed | Ana & Ben changed the address of Orchid Hall.');
  assert.equal(say(news('event', 'removed'), at(null)), 'The place was taken off | Ana & Ben took the place off their event for now.');
  assert.equal(say(news('ceremony', 'moved'), at(lake, church)), 'The place of the ceremony changed | Ana & Ben changed the place of the ceremony to San Agustin Church.');
  assert.equal(say(news('ceremony', 'set'), at(lake, church)), 'The place of the ceremony is set | Ana & Ben set the place of the ceremony: San Agustin Church.');
  assert.equal(say(news('ceremony', 'address'), at(lake, church)), 'The address of the ceremony changed | Ana & Ben changed the address of San Agustin Church.');
  assert.equal(say(news('ceremony', 'removed'), at(lake)), 'The place of the ceremony was taken off | Ana & Ben took the place of the ceremony off for now.');
  assert.equal(say(news('both', 'moved'), at(lake, church)), 'The places changed | Ana & Ben changed the places of their event: San Agustin Church · Lake House.');
  assert.equal(say(news('both', 'set'), at(lake, church)), 'The places are set | Ana & Ben set the places of their event: San Agustin Church · Lake House.');
  assert.equal(say(news('both', 'address'), at(lake, church)), 'The addresses changed | Ana & Ben changed the addresses of San Agustin Church · Lake House.');
  assert.equal(say(news('both', 'removed'), at(null)), 'The places were taken off | Ana & Ben took the places off their event for now.');
  assert.equal(say(news('both', 'moved'), at(lake)), 'The places changed | Ana & Ben changed the places of their event: Lake House.', 'only what stands now');
  assert.equal(say(news('event', 'moved'), null), 'The place changed | Ana & Ben changed the place of their event.');
  assert.equal(say(news('ceremony', 'address'), null), 'The address of the ceremony changed | Ana & Ben changed the address of the ceremony.');
  assert.equal(say(news('both', 'set'), null), 'The places are set | Ana & Ben set the places of their event.');
});

test('one save is one piece of news, and only when the page reads differently', () => {
  const cases: Array<[EventPlaces, EventPlaces, PlaceNews | null]> = [
    [at(lake, church), at(lake, church), null],
    [at(lake, church), at(hall, church), news('event', 'moved')],
    [at(lake, church), at(lake, chapel), news('ceremony', 'moved')],
    [at(lake), at(lake, church), news('ceremony', 'set')],
    [at(lake, church), at(lake), news('ceremony', 'removed')],
    [at(lake, church), at(hall, chapel), news('both', 'moved')],
    [at(null), at(lake, church), news('both', 'set')],
    [at(lake, church), at(null), news('both', 'removed')],
    [at(lake), at(null, church), news('both', 'moved')],
    // One place for both is one line on the page, said as the event's.
    [at(lake, church), at(lake, lake), news('event', 'moved')],
    [at(lake, church), at(church, church), news('event', 'moved')],
    [at(null), at(lake, lake), news('event', 'set')],
    [at(lake, lake), at(hall, hall), news('event', 'moved')],
    [at(lake, lake), at(null), news('event', 'removed')],
    [at(lake, lake), at(hall), news('event', 'moved')],
    [at(lake), at(lake, lake), null],
    [at(lake, lake), at(lake), null],
    [at(lake, lake), at(lake, church), news('ceremony', 'moved')],
    [at(lake, lake), at(hall, lake), news('event', 'moved')],
  ];
  for (const [was, now, said] of cases) assert.deepEqual(placeNews(was, now), said, JSON.stringify([was, now]));
});

test('the owner and the holder of each booked shop, once each, in the app only', async () => {
  await save(hall, lake);
  assert.deepEqual(sent.map((n) => n.userId).sort(), ['am', 'food-owner']);
  for (const n of sent) {
    assert.equal(n.type, 'supplier_where_changed');
    assert.equal(n.inAppOnly, true);
    assert.equal(n.silent, true);
    assert.match(String(n.body), /Lake House/);
    assert.doesNotMatch(`${n.title} ${n.body}`, /Rosal/);
  }
});

test('nothing is sent for the same place, or once the event is over', async () => {
  await save(hall, { ...hall });
  tables.events![0]!.event_date = '2020-02-14';
  await save(hall, lake);
  assert.deepEqual(sent, []);
});

test('a shop that may not read the place yet hears that it changed, not where to', async () => {
  for (const g of [{ stage: 'booked_fee_due', access: { reason: 'fee_due' } }, { stage: 'unlocked', access: { reason: 'fee_unreadable' } }]) {
    sent = [];
    tables.notifications = [];
    gate = g;
    await save(hall, lake);
    assert.equal(sent.length, 2);
    for (const n of sent) assert.doesNotMatch(String(n.body), /Lake House|Orchid|Rosal/);
  }
});

test('several saves in a short time are one notice with the newest place, unread again', async () => {
  await save(none, hall);
  for (const r of tables.notifications!) r.read_at = 'read';
  await save(hall, lake);
  assert.equal(tables.notifications!.length, 2, 'one for each of the two people');
  for (const r of tables.notifications!) {
    assert.match(String(r.body), /Lake House/);
    assert.equal(r.read_at, null);
    r.created_at = new Date(Date.now() - PLACE_NOTICE_WINDOW_MS - 1000).toISOString();
  }
  await save(lake, hall);
  assert.equal(tables.notifications!.length, 4, 'later it is news again');
});



test('the kind of news follows from the start of the half hour, not from the last save', async () => {
  await save(none, hall);
  await save(hall, lake);
  assert.deepEqual(notes().map((r) => r.title), ['The place is set', 'The place is set'], 'a first place that was corrected');
  assert.match(String(notes()[0]!.body), /set the place of their event: Lake House/);
  tables.notifications = [];
  await save(hall, { ...hall, address: '9 New St' });
  await save({ ...hall, address: '9 New St' }, lake);
  assert.equal(notes()[0]!.title, 'The place changed');
});

test('back where it started is no news: an unread notice goes away', async () => {
  for (const [a, b] of [[none, hall], [hall, lake], [hall, none]] as const) {
    await save(a, b);
    assert.equal(notes().length, 2);
    await save(b, a);
    assert.deepEqual(notes(), []);
  }
});

test('one that was read says what is true now, also after a change in between that was not read', async () => {
  await save(hall, lake);
  for (const r of notes()) r.read_at = 'read';
  const third = { name: 'Garden', address: null as unknown as string };
  await save(lake, third);
  assert.match(String(notes()[0]!.body), /to Garden\./);
  await save(third, hall);
  assert.deepEqual(notes().map((r) => [r.title, r.body, r.read_at]), Array(2).fill(['The place changed', 'Ana & Ben changed the place of their event to Orchid Hall. Your booking stays as it is.', null]));
  tables.notifications = [];
  await save(none, hall);
  for (const r of notes()) r.read_at = 'read';
  await save(hall, none);
  assert.equal(notes()[0]!.title, 'The place was taken off');
});

test('a merged notice says what this reader may see at that moment', async () => {
  await save(none, hall);
  gate = { stage: 'booked_fee_due', access: { reason: 'fee_due' } };
  await save(hall, lake);
  assert.equal(notes().length, 2);
  for (const r of notes()) assert.equal(r.body, 'Ana & Ben set the place of their event. Your booking stays as it is.');
  gate = { stage: 'unlocked', access: { reason: 'settled' } };
  await save(lake, { ...lake, address: '3 Ilang St' });
  for (const r of notes()) assert.match(String(r.body), /Lake House/);
});

test('the link carries no place in it', async () => {
  await save(hall, lake);
  for (const n of sent) {
    assert.match(String(n.relatedUrl), /\?place_was=\.\.[\w-]{16}\.[\w-]{16}$/);
    assert.doesNotMatch(String(n.relatedUrl), /Orchid|Sampaguita|Lake|Rosal/);
  }
});

test('a notice that fails never undoes or stops the save', async () => {
  broken = true;
  const said = console.error;
  console.error = () => {};
  try {
    await save(hall, lake);
  } finally {
    console.error = said;
  }
  assert.deepEqual(sent, []);
});

const saveBoth = (before: EventPlaces, after: EventPlaces, shops: { ceremony: string | null; event: string | null } = nobody) => tellBookedOfPlace({ eventId: 'e', before, after, shops });

test('the half hour covers both places in one notice', async () => {
  await saveBoth(at(lake), at(hall));
  await saveBoth(at(hall), at(hall, church));
  assert.equal(notes().length, 2, 'one for each of the two people');
  for (const r of notes()) assert.deepEqual([r.title, r.body], ['The places changed', 'Ana & Ben changed the places of their event: San Agustin Church · Orchid Hall. Your booking stays as it is.']);
  await saveBoth(at(hall, church), at(lake, church));
  for (const r of notes()) assert.equal(r.title, 'The place of the ceremony is set', 'the event is back where it started');
  await saveBoth(at(lake, church), at(lake));
  assert.deepEqual(notes(), []);
});

test('a shop that is the booked place is not told about itself, only about the other place', async () => {
  tables.event_vendors!.push({ event_id: 'e', marketplace_vendor_id: 'garden', status: 'contracted' });
  tables.vendor_profiles!.push({ vendor_profile_id: 'garden', user_id: 'garden-owner' });
  const garden = { name: 'Garden', address: null };
  await saveBoth(at(lake, church), at(garden, church), { ceremony: null, event: 'garden' });
  assert.deepEqual(sent.map((n) => n.userId).sort(), ['am', 'food-owner']);
  await saveBoth(at(garden, church), at(garden, chapel), { ceremony: null, event: 'garden' });
  const own = notes().filter((r) => r.user_id === 'garden-owner');
  assert.deepEqual(own.map((r) => r.title), ['The place of the ceremony changed']);
  assert.doesNotMatch(String(own[0]!.body), /Garden/);
  assert.deepEqual(notes().filter((r) => r.user_id === 'am').map((r) => r.title), ['The places changed']);
});

/** A door's whole press: what stood, the write, then what `after` runs. */
async function press(write: () => void, watch: () => Promise<void> = () => tellIfThePlacesChange('e')) {
  await watch();
  write();
  for (const f of later.splice(0)) await f();
}
const venue = (over: Row = {}): Row => ({ vendor_id: 'v', event_id: 'e', category: 'venue', status: 'contracted', vendor_name: 'Garden Hall', updated_at: '2026-12-01', marketplace_vendor_id: null, manual_vendor_id: null, archived_at: null, ...over });

test('a door tells what the page shows, once its own work is done', async () => {
  const e = tables.events![0]!;
  Object.assign(e, { std_film_venue_name: 'Lake House', venue_name: 'Lake House', venue_address: '2 Rosal St' });
  await press(() => Object.assign(e, { std_film_ceremony_name: 'San Agustin Church', std_film_venue_name: 'Orchid Hall', venue_name: 'Orchid Hall' }));
  assert.equal(notes().length, 2, 'both places in one save, one notice each');
  assert.match(String(notes()[0]!.body), /changed the places of their event: San Agustin Church · Orchid Hall\./);

  tables.notifications = [];
  tables.event_vendors!.push(venue({ status: 'considering' }));
  const row = tables.event_vendors!.at(-1)!;
  await press(() => (row.status = 'contracted'), () => tellIfThisBookingIsAPlace('v'));
  assert.match(String(notes()[0]!.body), /changed the place of their event to Garden Hall\./, 'a booked place answers with its own name');

  tables.notifications = [];
  await press(() => Object.assign(e, { std_film_venue_name: 'Third', venue_name: 'Third' }));
  assert.deepEqual(notes(), [], 'typed behind a booked place: the page did not change');

  await press(() => (tables.event_vendors = tables.event_vendors!.filter((r) => r !== row)), () => tellIfThisBookingIsAPlace('v'));
  assert.match(String(notes()[0]!.body), /to Third\./, 'the booking of the place was cancelled');
});

test('a booking that is no place, or a read that failed, tells nobody', async () => {
  tables.event_vendors!.push(venue({ vendor_id: 'p', category: 'photography', status: 'considering' }));
  await press(() => (tables.event_vendors!.at(-1)!.status = 'contracted'), () => tellIfThisBookingIsAPlace('p'));
  await tellIfThePlacesChange('e', 'photography');
  assert.deepEqual([later.length, notes().length], [0, 0]);
  const said = console.error;
  console.error = () => {};
  try {
    tables.event_vendors!.push(venue());
    await tellIfThePlacesChange('e');
    broken = true;
    for (const f of later.splice(0)) await f();
    broken = false;
  } finally {
    console.error = said;
  }
  assert.deepEqual(notes(), [], 'not read is never "taken off"');
});

test('a payment logged for a hand-added venue makes it the place, and taken back the typed one stands again', async () => {
  tables.events![0]!.std_film_venue_name = tables.events![0]!.venue_name = 'Typed Hall';
  const row: Row = venue({ status: 'considering', vendor_payments: [] });
  tables.event_vendors!.push(row);
  await press(() => (row.vendor_payments = [{ payment_refused_at: null }]), () => tellIfThisBookingIsAPlace('v'));
  assert.match(String(notes()[0]!.body), /to Garden Hall\./);
  tables.notifications = [];
  await press(() => (row.vendor_payments = []), () => tellIfThisBookingIsAPlace('v'));
  assert.match(String(notes()[0]!.body), /to Typed Hall\./);
});

test('two watches of one press start together and are still one notice, with the newest names', async () => {
  const row = venue({ vendor_name: 'Old House' });
  tables.event_vendors!.push(row);
  await tellIfThisBookingIsAPlace('v');
  await tellIfThePlacesChange('e');
  await tellIfThePlacesChange('e');
  row.vendor_name = 'Garden Hall';
  // As `after` runs them: all at once, and the first one fails.
  const [first, ...rest] = later.splice(0);
  assert.equal(rest.length, 2);
  const said = console.error;
  const from = db.from;
  let asked = 0;
  console.error = () => {};
  db.from = (table: string) => {
    if (asked++ === 0) throw new Error('down');
    return from(table);
  };
  try {
    await Promise.all([first!(), ...rest.map((f) => f())]);
  } finally {
    console.error = said;
    db.from = from;
  }
  assert.deepEqual(notes().map((n) => n.user_id).sort(), ['am', 'food-owner'], 'one each');
  for (const n of notes()) assert.match(String(n.body), /Garden Hall/);
});

test('every door that can change a place asks before its own write', () => {
  const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
  const V = 'app/dashboard/[eventId]/vendors/actions.ts';
  const doors: Array<[file: string, fn: string, write: string]> = [
    ['app/dashboard/[eventId]/studio/save-the-date/actions.ts', 'export async function saveAllStdContent(', '.update(patch)'],
    ['app/dashboard/[eventId]/website/hub-draft-actions.ts', 'export async function hubDraftAction(', '.update(eventsPatch)'],
    [V, 'async function updateVendorStatus(', '.update({ status, updated_at'],
    [V, 'export async function finalizeVendor(', "status: 'considering', updated_at"],
    [V, 'export async function deleteVendor(', '.delete()'],
    [V, 'export async function revertVendorToConsidering(', "status: 'considering'"],
    [V, 'async function deleteManualVendor(', '.delete()'],
    [V, 'export async function cancelBookingAsHost(', '.delete()'],
    [V, 'export async function recordDeposit(', 'deposit_recorded_at: ev.deposit_recorded_at ??'],
    [V, 'export async function updateSelfAddedSupplier(', '.update({ vendor_name:'],
    ['app/dashboard/[eventId]/vendors/packages/actions.ts', 'export async function lockPackage(', "rpc('book_package'"],
    ['app/dashboard/[eventId]/vendors/packages/actions.ts', 'export async function releasePackage(', "rpc('release_package'"],
    ['app/dashboard/[eventId]/access-requests/actions.ts', 'async function answerClaimAccess(', "rpc('answer_claim_access_request'"],
    ['app/dashboard/[eventId]/budget/cost-actions.ts', 'async function recordWithSupplier(', '.insert({'],
    ['app/dashboard/[eventId]/wizard-actions.ts', 'async function completeVendorPickFromMarketplace(', '.insert({'],
    ['app/dashboard/[eventId]/wizard-actions.ts', 'async function completeVendorPickFromCustom(', '.insert(insertPayload)'],
    ['lib/chat-lock-booking.server.ts', 'export async function bookVendorAtChatLock(', '.update('],
    ['app/dashboard/[eventId]/budget/actions.ts', 'export async function logPayment(', '.insert('],
    ['app/vendor-dashboard/clients/[eventId]/actions.ts', 'export async function vendorAgreeToLock(', "rpc('vendor_agree_to_lock'"],
    ['lib/booking-end.server.ts', 'export async function runBookingEnd(', 'const sent = call();'],
    ['lib/booking-end.server.ts', 'export async function decideBookingEnd(', "rpc('booking_end_decide'"],
  ];
  for (const [file, fn, write] of doors) {
    const code = src(file);
    const start = code.indexOf(fn);
    assert.ok(start >= 0, `${fn} moved`);
    const body = code.slice(start, code.indexOf('\n}\n', start));
    const ask = body.search(/await (?:tellIfTh(?:ePlacesChange|isBookingIsAPlace)\(|placesRead;)/);
    assert.ok(ask >= 0 && ask < body.indexOf(write), `${file} ${fn}: the places must be read before the write`);
  }
});
