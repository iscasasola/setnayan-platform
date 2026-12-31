/**
 * 📍 THE HOSTS CHANGE THE PLACE; EVERY SHOP THEY BOOKED READS IT (31 Dec 2026). A new date was told, a new place was not.
 *
 * Run (from apps/web): npx tsx --test lib/booked-suppliers-hear-of-a-new-place.test.ts
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { placeChange, placeNoticeBody, placeOf, PLACE_NOTICE_WINDOW_MS } from './place-moved';
import { stripComments } from './strip-comments';

type Row = Record<string, unknown>;
let tables: Record<string, Row[]> = {};
let sent: Row[] = [];
let broken = false;
let gate: { stage: string; access: { reason: string } } = { stage: 'unlocked', access: { reason: 'settled' } };
const db = {
  from(table: string) {
    let rows = tables[table] ?? [];
    let single = false;
    let patch: Row | null = null;
    let gone = false;
    const q: Row = {};
    for (const m of ['select', 'limit', 'not', 'order']) q[m] = () => q;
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
const { tellBookedOfPlace } = require('./place-moved.server') as typeof import('./place-moved.server');

beforeEach(() => {
  sent = [];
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
const none = { name: null, address: null };
const hall = { name: 'Orchid Hall', address: '1 Sampaguita St' };
const lake = { name: 'Lake House', address: '2 Rosal St' };

test('only a real change counts', () => {
  assert.equal(placeChange(hall, hall), null);
  assert.equal(placeChange(hall, { name: ' Orchid  Hall ', address: '1 Sampaguita St\n' }), null);
  assert.equal(placeChange(none, { name: '', address: ' ' }), null);
  assert.deepEqual([placeChange(none, hall), placeChange(hall, lake), placeChange(hall, { ...hall, address: '9 New St' }), placeChange(hall, none)], ['set', 'moved', 'address', 'removed']);
});

test('the words say the place and never the street', () => {
  assert.equal(placeNoticeBody('moved', 'Ana & Ben', lake.name), 'Ana & Ben changed the place of their event to Lake House. Your booking stays as it is.');
  assert.equal(placeNoticeBody('set', 'Ana & Ben', hall.name), 'Ana & Ben set the place of their event: Orchid Hall. Your booking stays as it is.');
  assert.equal(placeNoticeBody('address', 'Ana & Ben', hall.name), 'Ana & Ben changed the address of Orchid Hall. Your booking stays as it is.');
  assert.equal(placeNoticeBody('moved', 'Ana & Ben', null), 'Ana & Ben changed the place of their event. Your booking stays as it is.');
});

test('the owner and the holder of each booked shop, once each, in the app only', async () => {
  await tellBookedOfPlace({ eventId: 'e', before: hall, after: lake });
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
  await tellBookedOfPlace({ eventId: 'e', before: hall, after: { ...hall } });
  tables.events![0]!.event_date = '2020-02-14';
  await tellBookedOfPlace({ eventId: 'e', before: hall, after: lake });
  assert.deepEqual(sent, []);
});

test('a shop that may not read the place yet hears that it changed, not where to', async () => {
  for (const g of [{ stage: 'booked_fee_due', access: { reason: 'fee_due' } }, { stage: 'unlocked', access: { reason: 'fee_unreadable' } }]) {
    sent = [];
    tables.notifications = [];
    gate = g;
    await tellBookedOfPlace({ eventId: 'e', before: hall, after: lake });
    assert.equal(sent.length, 2);
    for (const n of sent) assert.doesNotMatch(String(n.body), /Lake House|Orchid|Rosal/);
  }
});

test('several saves in a short time are one notice with the newest place, unread again', async () => {
  await tellBookedOfPlace({ eventId: 'e', before: none, after: hall });
  for (const r of tables.notifications!) r.read_at = 'read';
  await tellBookedOfPlace({ eventId: 'e', before: hall, after: lake });
  assert.equal(tables.notifications!.length, 2, 'one for each of the two people');
  for (const r of tables.notifications!) {
    assert.match(String(r.body), /Lake House/);
    assert.equal(r.read_at, null);
    r.created_at = new Date(Date.now() - PLACE_NOTICE_WINDOW_MS - 1000).toISOString();
  }
  await tellBookedOfPlace({ eventId: 'e', before: lake, after: hall });
  assert.equal(tables.notifications!.length, 4, 'later it is news again');
});

const notes = () => tables.notifications ?? [];
const save = (before: typeof none | typeof hall, after: typeof none | typeof hall) => tellBookedOfPlace({ eventId: 'e', before, after });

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
    assert.match(String(n.relatedUrl), /\?place_was=[\w-]{16}\.[\w-]{16}$/);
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

test('both doors that save the place tell, after the write landed, with what the row held before', () => {
  const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
  const film = src('app/dashboard/[eventId]/studio/save-the-date/actions.ts');
  assert.ok(film.indexOf("select('std_film_venue_name, venue_address')") < film.indexOf('.update(patch)'), 'read before the write');
  assert.ok(film.indexOf('.update(patch)') < film.indexOf('await tellBookedOfPlace('));
  const apply = src('app/dashboard/[eventId]/website/hub-draft-actions.ts');
  assert.ok(apply.indexOf('.update(eventsPatch)') < apply.indexOf('await tellBookedOfPlace('));
  assert.match(apply, /before: placeOf\(live\.events\), after: placeOf\(now\)/);
  assert.deepEqual(placeOf({ std_film_venue_name: 'Orchid Hall', venue_address: null, other: 1 }), { name: 'Orchid Hall', address: null });
});
