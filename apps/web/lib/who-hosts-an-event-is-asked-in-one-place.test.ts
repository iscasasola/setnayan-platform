/**
 * WHO HOSTS AN EVENT (`userHostsEvent` · `resolvePrimaryHostEvent`, lib/events.ts), seat by seat, and the doors that ask
 * it called directly. A planner's seat hosts when the database's own two answers say so; every other host never waits
 * on them.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Module from 'node:module';

const EVENT = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const SHOP = '33333333-3333-4333-8333-333333333333';
const ME = '44444444-4444-4444-8444-444444444444';

type Row = Record<string, unknown>;
type Seat = { event_id?: string; role: string; supplier?: boolean | null; off?: boolean | null; primary?: boolean; suppliers?: 'view' | 'edit' };
type World = { member: { type: string; event_id?: string } | null; seats: Seat[]; broken?: boolean; booked?: boolean; noAnswer?: string };

let world: World = { member: null, seats: [] };
let writes: string[] = [];
let asked = 0;

const eventOf = (id: string, primary = false) => ({ event_id: id, is_primary: primary, archived: false, display_name: 'Lab event' });

function rowsOf(table: string, where: Row): Row[] {
  if (table === 'event_members') {
    const m = world.member;
    return m && (!where.member_type || where.member_type === m.type) ? [{ event_id: m.event_id ?? EVENT, member_type: m.type, events: eventOf(m.event_id ?? EVENT) }] : [];
  }
  if (table === 'event_moderators') {
    return world.seats
      .filter((s) => !where.event_id || where.event_id === (s.event_id ?? EVENT))
      .filter((s) => !Array.isArray(where.role_subtype) || (where.role_subtype as string[]).includes(s.role))
      .map((s) => ({ event_id: s.event_id ?? EVENT, role_subtype: s.role, events: eventOf(s.event_id ?? EVENT, s.primary) }));
  }
  if (table === 'events') return [{ ...eventOf(EVENT), landing_page_visibility: 'private' }];
  if (table === 'event_egift_methods') return [{ event_id: EVENT, qr_r2_key: 'r2://lab', is_enabled: false, label: null }];
  if (table === 'vendor_profiles') return [{ vendor_profile_id: SHOP, business_name: 'Lab Florist', services: ['florist'], hq_latitude: null, hq_longitude: null }];
  return [];
}

function from(table: string) {
  const where: Row = {};
  const done = (one: boolean) => {
    const rows = rowsOf(table, where);
    return Promise.resolve({ data: one ? (rows[0] ?? null) : rows, error: null });
  };
  const q: Record<string, unknown> = {};
  for (const op of ['select', 'is', 'not', 'neq', 'lt', 'order', 'limit', 'or']) q[op] = () => q;
  for (const op of ['eq', 'in']) q[op] = (col: string, v: unknown) => ((where[col] = v), q);
  for (const op of ['insert', 'update', 'upsert', 'delete']) q[op] = () => (writes.push(`${table}.${op}`), q);
  q.maybeSingle = () => done(true);
  q.single = () => (table === 'event_vendors' ? Promise.resolve({ data: { vendor_id: 'new' }, error: null }) : done(true));
  q.then = (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => done(false).then(ok, no);
  return q;
}

// What the database answers about the caller's own seat (`is_limited_helper`, `moderator_area_level`, `supplier_proposes_only`).
const rpc = async (fn: string) => {
  if (world.noAnswer === fn) return { data: null, error: { message: 'no answer' } };
  const seat = world.seats[0];
  if (fn === 'is_limited_helper') return { data: Boolean(seat && (seat.role === 'viewer' || seat.supplier || seat.off)), error: null };
  if (fn === 'supplier_proposes_only') return { data: world.booked === true, error: null };
  if (fn === 'moderator_area_level') return { data: seat && !seat.off ? (world.booked && seat.suppliers === 'edit' ? 'view' : (seat.suppliers ?? null)) : null, error: null };
  return { data: null, error: null };
};

const client = {
  from,
  rpc,
  auth: { getUser: async () => ({ data: { user: { id: ME } } }) },
};

// The two answers come over the service client's own request.
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://lab.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'lab';
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  asked += 1;
  const url = input instanceof Request ? input.url : String(input);
  const fn = /rpc\/(seat_is_a_suppliers|seat_is_switched_off)$/.exec(url)?.[1];
  assert.ok(fn, `an unexpected request: ${url}`);
  if (world.broken) throw new TypeError('fetch failed');
  const id = (JSON.parse(String(init?.body)) as { p_event_id: string }).p_event_id;
  const seat = world.seats.find((s) => (s.event_id ?? EVENT) === id);
  return new Response(JSON.stringify((fn === 'seat_is_a_suppliers' ? seat?.supplier : seat?.off) ?? false), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}) as typeof fetch;

const stubs: Record<string, unknown> = {
  '@/lib/supabase/admin': { createAdminClient: () => client },
  '@/lib/supabase/server': { createClient: async () => client },
  '@/lib/slug-access': { canViewSlugEvent: async () => false },
  '@/lib/pabuya-recognition': { viewerIsRecognisedForEvent: async () => false },
  '@/lib/pabuya-qr-ref': { resolvePabuyaQrRef: () => ({ bucket: 'lab', key: 'lab' }) },
  '@/lib/r2': { r2GetBytes: async () => ({ bytes: new Uint8Array([1]), contentType: 'image/png' }) },
  '@/lib/taxonomy-db': { getTaxonomy: async () => ({}) },
  '@/lib/vendor-counts': { getCanonicalBuckets: async () => ({}), servicesInTile: () => [] },
  '@/lib/event-types-db': { getEventTypeVocab: async () => [] },
  '@/lib/demo-scope': { demoBookingRefusal: async () => null, demoRefusalFromDbError: () => null },
  '@/lib/vendor-branch-category': { vendorLocalCategoryFallback: () => 'florist', coarseCategoryOf: () => 'florist' },
  '@/lib/cancelled-quote.server': { retireQuoteOfCancelledBooking: async () => (writes.push('old quote retired'), 'retired') },
  'next/cache': { revalidatePath: () => undefined, unstable_cache: (f: unknown) => f, revalidateTag: () => undefined },
  'server-only': {},
};
const Mod = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const load = Mod._load;
Mod._load = (request, ...rest) => (request in stubs ? stubs[request] : load(request, ...rest));

const { userHostsEvent, resolvePrimaryHostEvent } = require('./events') as typeof import('./events');
const { saveVendorToPicks } = require('../app/(shell)/explore/actions') as typeof import('../app/(shell)/explore/actions');
const { GET } = require('../app/api/pabuya/qr/[publicId]/route') as typeof import('../app/api/pabuya/qr/[publicId]/route');

const PLANNER = 'wedding_planner_external';
const HOSTS: Array<[string, World]> = [
  ['the creator', { member: { type: 'couple' }, seats: [] }],
  ['a co-host', { member: { type: 'couple' }, seats: [{ role: 'co_host' }] }],
  ['a parent', { member: { type: 'coordinator' }, seats: [{ role: 'parent_of_bride' }] }],
  ['the hosts’ coordinator', { member: { type: 'coordinator' }, seats: [{ role: PLANNER }] }],
];
const NOT_HOSTS: Array<[string, World]> = [
  ['a supplier with a part', { member: { type: 'coordinator' }, seats: [{ role: PLANNER, supplier: true }] }],
  ['a switched-off coordinator', { member: { type: 'coordinator' }, seats: [{ role: PLANNER, off: true }] }],
  ['a helper', { member: { type: 'coordinator' }, seats: [{ role: 'viewer' }] }],
  ['a guest', { member: { type: 'guest' }, seats: [] }],
  ['a stranger', { member: null, seats: [] }],
];

const hosts = () => userHostsEvent(client as never, ME, EVENT);
const primary = () => resolvePrimaryHostEvent(client as never, ME);
const save = (withEvent: boolean) => {
  const fd = new FormData();
  fd.set('vendor_profile_id', SHOP);
  if (withEvent) fd.set('event_id', EVENT);
  writes = [];
  return saveVendorToPicks(fd);
};
const picture = () => GET(new Request('https://lab.test/x') as never, { params: Promise.resolve({ publicId: 'lab' }) });

for (const [who, w] of HOSTS) {
  test(`${who} hosts the event, at every door`, async () => {
    world = w;
    assert.equal(await hosts(), true);
    assert.equal((await primary())?.event_id, EVENT);
    assert.equal((await picture()).status, 200);
    for (const withEvent of [true, false]) {
      assert.equal((await save(withEvent)).status, 'ok');
      assert.ok(writes.includes('event_vendors.insert'));
    }
  });
}

for (const [who, w] of NOT_HOSTS) {
  test(`${who} does not host it, at any door, and nothing is written`, async () => {
    world = w;
    assert.equal(await hosts(), false);
    assert.equal(await primary(), null);
    assert.equal((await picture()).status, 404);
    // Somebody with a seat here reads why; “not one of your events” is for nobody else.
    const refused = await save(true);
    assert.equal(refused.status, who === 'a guest' || who === 'a stranger' ? 'not_your_event' : 'error');
    assert.deepEqual(writes, []);
    assert.equal((await save(false)).status, 'no_primary_event');
    assert.deepEqual(writes, []);
  });
}

test('no answer from the database is a no for the planner’s seat, and nobody else waits on it', async () => {
  for (const [who, w] of HOSTS) {
    world = { ...w, broken: true };
    asked = 0;
    const planner = w.seats[0]?.role === PLANNER;
    assert.equal(await hosts(), !planner, who);
    assert.equal(Boolean(await primary()), !planner, who);
    assert.equal(asked > 0, planner, who);
  }
});

test('the event they host is found behind one they only serve', async () => {
  world = { member: null, seats: [{ role: PLANNER, supplier: true, primary: true, event_id: OTHER }, { role: PLANNER }] };
  assert.equal((await primary())?.event_id, EVENT);
  world = { member: { type: 'couple' }, seats: [{ role: PLANNER, supplier: true, primary: true, event_id: OTHER }] };
  assert.equal((await primary())?.event_id, EVENT);
});

const VIEW = 'You can view the suppliers but not change them.';
const helper = (suppliers?: 'view' | 'edit'): World => ({ member: { type: 'coordinator' }, seats: [{ role: 'viewer', suppliers }] });
const said = async (w: World) => {
  world = w;
  const res = await save(true);
  return res.status === 'error' ? res.message : res.status;
};

test('a helper with Edit on the suppliers puts a shop on the list of the event the page names, and nowhere else', async () => {
  world = helper('edit');
  assert.equal((await save(true)).status, 'ok');
  assert.ok(writes.includes('event_vendors.insert'));
  assert.equal((await save(false)).status, 'no_primary_event');
  assert.deepEqual(writes, []);
});

test('a venue a helper adds leaves the point distances are counted from where the hosts put it', () => {
  assert.match(readFileSync('app/(shell)/explore/actions.ts', 'utf8'), /if \(category === 'venue' && !addedByHelper\) \{\s*await recomputeReceptionAnchor\(/);
});

test('a helper with View, and a switched-off coordinator, read why and nothing is written', async () => {
  for (const w of [helper('view'), helper(), { member: { type: 'coordinator' }, seats: [{ role: PLANNER, off: true, suppliers: 'edit' as const }] }]) {
    assert.equal(await said(w), VIEW);
    assert.deepEqual(writes, []);
  }
});

test('a supplier never puts a shop on the list, whatever their seat says', async () => {
  const seat = { member: { type: 'coordinator' }, seats: [{ role: PLANNER, supplier: true, suppliers: 'edit' as const }] };
  for (const w of [seat, { ...seat, booked: true }, { member: null, seats: [], booked: true }]) {
    assert.match(await said(w), /propose it from your client page/);
    assert.deepEqual(writes, []);
  }
});

test('a check that did not answer is a no', async () => {
  for (const noAnswer of ['is_limited_helper', 'moderator_area_level']) {
    assert.match(await said({ ...helper('edit'), noAnswer }), /could not confirm your access/);
    assert.deepEqual(writes, []);
  }
  assert.match(await said({ ...helper('edit'), broken: true }), /could not confirm your access/);
  assert.deepEqual(writes, []);
});

test('the booked coordinator saves a shop from Find to the picks of the event they were booked for', async () => {
  // A coordinator's shop that is booked: their seat is not a supplier's, and nothing about them only proposes.
  world = { member: { type: 'coordinator' }, seats: [{ role: PLANNER, supplier: false, off: false, suppliers: 'edit' }] };
  assert.equal((await save(true)).status, 'ok');
  assert.ok(writes.includes('event_vendors.insert'));
});

test('the first message to a supplier is the hosts’: closed before the press, and said in the same words after one', () => {
  const page = (f: string) => readFileSync(`app/dashboard/[eventId]/${f}`, 'utf8');
  assert.match(page('vendors/_components/contact-shortlist-vendor-button.tsx'), /const notYours = openOnly \? null : closed;[\s\S]*disabled=\{pending \|\| notYours != null\}/);
  assert.match(page('messages/_components/start-thread-picker.tsx'), /disabled=\{pending \|\| closed != null\}/);
  assert.match(page('vendors/_components/my-list.tsx'), /view\.askTargets\.length > 0 && mayAsk \?/);
  assert.match(page('vendors/_actions/contact-shortlist-vendor.ts'), /sent\.status === 'no_event' \? \{ status: 'error', message: ONLY_HOSTS_WRITE_FIRST \} : sent/);
});
