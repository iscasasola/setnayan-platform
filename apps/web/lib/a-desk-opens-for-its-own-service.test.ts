/**
 * 🎛 A DESK OPENS FOR THE SERVICE THAT IS BOOKED HERE — the song desk, the script and the floor, one rule everywhere.
 *
 * A shop's list holds the category and the service itself ("host_emcee", "band_dj", "planner_coordinator"), a booking
 * holds the category, and a desk is keyed by tile. Both sides go through one translation, so a host, a band and a planner
 * reach the desk they were booked for; the plan check and the Verified check stay what they were.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { bookedForOf, BOOKED_FOR_NOTHING, type BookedFor } from './vendor-event-roles';
import { desksForBooking, resolveVendorSpecializationAccess, VENDOR_SPECIALIZATIONS, type VendorSpecializationSet } from './vendor-specialization-gate';
import { BOOKING_NAMES_NO_SERVICE, DESK_NOT_READ, buildDayOfFrame } from './vendor-dayof-frame';
import { PAID_SPECIALIZED_TOOLS, toolNeedsUnlock } from './specialized-tools-access';

// The build resolves `server-only`; this runner has no such package.
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    return request === 'server-only' ? {} : load.call(this, request, ...rest);
  };
}

const code = (p: string) => stripComments(readFileSync(join(import.meta.dirname, '..', p), 'utf8'));
const booked = (...categories: string[]) => bookedForOf({ categories });
const sets = (services: string[], b: BookedFor) => desksForBooking(services, b).sets;

const SHOPS: Record<string, { services: string[]; category: string; desk: VendorSpecializationSet | null }> = {
  host: { services: ['host_emcee'], category: 'host_emcee', desk: 'stage_script' },
  band: { services: ['band_dj', 'band_live_music'], category: 'band_dj', desk: 'song_desk' },
  quartet: { services: ['choir_string_quartet'], category: 'string_quartet', desk: 'song_desk' },
  planner: { services: ['planner_coordinator', 'day_of_coordinator'], category: 'planner_coordinator', desk: 'floor_command' },
  photographer: { services: ['photographer'], category: 'photographer', desk: null },
  caterer: { services: ['catering'], category: 'catering', desk: null },
};

test('the right kind, booked for it, has its desk; every other kind has none', () => {
  for (const [who, s] of Object.entries(SHOPS)) {
    assert.deepEqual(sets(s.services, booked(s.category)), s.desk ? [s.desk] : [], who);
  }
});

test('booked, but for something else: no desk, and the shop’s own list opens none', () => {
  const both = ['photographer', 'band_dj', 'host_emcee'];
  assert.deepEqual(desksForBooking(both, booked('photographer')), { sets: [], none: null });
  assert.deepEqual(sets(both, booked('band_dj')), ['song_desk']);
  assert.deepEqual(sets(both, booked('host_emcee')), ['stage_script']);
  // Two desks where the event booked both.
  assert.deepEqual(sets(both, booked('band_dj', 'host_emcee')), ['song_desk', 'stage_script']);
  // The service on the booking counts beside its category.
  assert.deepEqual(sets(both, bookedForOf({ categories: ['photographer'], serviceCategories: ['host_emcee'] })), ['stage_script']);
  // The hosts booked a "band" from a shop that doesn't sell one.
  assert.deepEqual(sets(['photographer'], booked('band_dj')), []);
});

test('somebody else’s client opens nothing', () => {
  for (const s of Object.values(SHOPS)) assert.deepEqual(desksForBooking(s.services, BOOKED_FOR_NOTHING), { sets: [], none: null });
});

test('an officiant, security and church fees have no desk; "Other" keeps a shop’s only desk', () => {
  for (const kind of ['officiant', 'security', 'church_fees']) assert.deepEqual(desksForBooking(['band_dj'], booked(kind)), { sets: [], none: null }, kind);
  assert.deepEqual(sets(['band_dj'], booked('misc')), ['song_desk']);
  // One desk in total, whatever else the shop sells.
  assert.deepEqual(sets(['photographer', 'band_dj'], booked('misc')), ['song_desk']);
  // Two desks: none, until the booking names the service.
  assert.deepEqual(desksForBooking(['band_dj', 'host_emcee'], booked('misc')), { sets: [], none: 'booking_names_no_service' });
  assert.deepEqual(sets(['band_dj', 'host_emcee'], bookedForOf({ categories: ['misc'], serviceCategories: ['host_emcee'] })), ['stage_script']);
  // A shop with no desk at all is never told to have the service named.
  assert.deepEqual(desksForBooking(['photographer'], booked('misc')), { sets: [], none: null });
});

test('the floor opens on the one answer its writes get, and only that desk follows it', () => {
  const both = ['photographer', 'band_dj', 'planner_coordinator'];
  const on = (category: string, coordinator: boolean | null, services = both) => {
    const b = booked(category);
    assert.ok(b !== 'unread');
    return desksForBooking(services, { ...b, coordinator });
  };
  assert.deepEqual(on('planner_coordinator', true).sets, ['floor_command']);
  assert.deepEqual(on('planner_coordinator', false), { sets: [], none: null });
  assert.deepEqual(on('band_dj', false).sets, ['song_desk']);
  assert.deepEqual(on('band_dj', true).sets, ['floor_command', 'song_desk'], 'the hosts agreed to the band as their coordinator too');
  assert.deepEqual(on('misc', true).sets, ['floor_command']);
  assert.deepEqual(on('misc', false), { sets: [], none: 'booking_names_no_service' });
  assert.deepEqual(on('misc', false, ['photographer', 'planner_coordinator']), { sets: [], none: 'booking_names_no_service' });
  // Not read: the floor stays shut and says so; the desk the booking names is open all the same.
  assert.deepEqual(on('photographer', null), { sets: [], none: 'booking_unread' });
  assert.deepEqual(on('band_dj', null).sets, ['song_desk']);
  // A shop that doesn't coordinate has no floor, whatever the answer.
  assert.deepEqual(on('band_dj', true, ['band_dj']).sets, ['song_desk']);
});

test('a booking that couldn’t be read: no desk, never the shop’s own list, and it is said', () => {
  assert.equal(bookedForOf({ categories: 'unread' }), 'unread');
  assert.equal(bookedForOf({ categories: ['misc'], serviceCategories: 'unread' }), 'unread');
  assert.deepEqual(bookedForOf({ categories: ['band_dj'], serviceCategories: 'unread' }), { tiles: ['live_band', 'dj'], other: false });
  assert.deepEqual(desksForBooking(['band_dj'], 'unread'), { sets: [], none: 'booking_unread' });
  const line = (b: BookedFor, services = ['band_dj', 'host_emcee']) =>
    buildDayOfFrame({
      access: resolveVendorSpecializationAccess({ subscription: { tier_state: 'enterprise', tier_expires_at: null }, services, booked: b, freeUntilIso: null, verified: true }),
      genericModuleIds: [],
    }).deskNote;
  assert.equal(line('unread'), DESK_NOT_READ);
  assert.equal(line(booked('misc')), BOOKING_NAMES_NO_SERVICE);
  assert.equal(line(booked('band_dj')), null);
  assert.equal(line(booked('photographer')), null);
});

/** What the check did before: the raw names compared with the tiles, untranslated. */
function before(services: string[], tiles: readonly string[]) {
  const mine = services.filter((s) => tiles.length === 0 || tiles.includes(s));
  return VENDOR_SPECIALIZATIONS.filter((d) => mine.some((t) => d.tiles.has(t))).map((d) => d.id);
}

test('per plan and per kind of shop: the only thing that changes is a right-kind shop whose plan opened it already', () => {
  const plans = ['free', 'verified', 'solo', 'pro', 'enterprise'] as const;
  for (const plan of plans) {
    for (const verified of [true, false]) {
      const base = { subscription: { tier_state: plan, tier_expires_at: null }, freeUntilIso: null, verified };
      // What this plan opens, told by a shop whose list already held the tile's own name.
      const opens = (tile: string) => resolveVendorSpecializationAccess({ ...base, services: [tile] }).unlockedSets.length > 0;
      for (const [who, s] of Object.entries(SHOPS)) {
        const b = booked(s.category);
        assert.ok(b !== 'unread');
        const now = resolveVendorSpecializationAccess({ ...base, services: s.services, booked: b }).unlockedSets;
        const tileOf = { floor_command: 'coordinator', song_desk: 'live_band', stage_script: 'host_mc' } as const;
        const expected = s.desk && opens(tileOf[s.desk]) ? [s.desk] : [];
        assert.deepEqual([...now], expected, `${plan} verified=${verified} ${who}`);
        for (const had of before(s.services, b.tiles)) assert.equal(had, s.desk, `${who} lost a desk`);
      }
      // A shop whose list held the tile's own name keeps exactly what it had.
      for (const tile of ['coordinator', 'live_band', 'dj', 'host_mc']) {
        const category = { coordinator: 'planner_coordinator', live_band: 'band_dj', dj: 'band_dj', host_mc: 'host_emcee' }[tile]!;
        assert.deepEqual(
          resolveVendorSpecializationAccess({ ...base, services: [tile], booked: booked(category) }).unlockedSets,
          resolveVendorSpecializationAccess({ ...base, services: [tile] }).unlockedSets, `${plan} ${tile}`);
      }
    }
  }
  // The paid tools ask their own unlock and nothing here.
  for (const t of PAID_SPECIALIZED_TOOLS) assert.equal(toolNeedsUnlock(t), true, t);
  for (const f of ['lib/specialized-tools-access.ts', 'lib/entitlements.ts']) assert.doesNotMatch(code(f), /vendor-specialization-gate|desksForBooking/, f);
});

test('every surface that opens a desk asks what the booking says', () => {
  const live = code('app/vendor-dashboard/on-the-day/live/[eventId]/page.tsx');
  assert.match(live, /const bookedFor = bookedForOf\(\{ categories: brief\?\.booked_categories \?\? 'unread', serviceCategories: bookedSvcCatsError \? 'unread' : bookedServiceCategories \}\)/);
  assert.match(live, /booked: bookedFor === 'unread' \? bookedFor : \{ \.\.\.bookedFor, coordinator \}/);
  assert.match(live, /frame\.deskNote \?/);
  assert.match(code('app/vendor-dashboard/clients/[eventId]/page.tsx'), /booked: bookedForOf\(\{ categories: brief\.booked_categories, serviceCategories: bookedServicesError \? 'unread'/);
  assert.match(code('lib/song-desk-gate.ts'), /known \?\? \(await readBookedFor\(supabase, eventId\)\)/);
  const floor = code('app/vendor-dashboard/on-the-day/live/[eventId]/_components/floor-command/actions.ts');
  const gate = floor.slice(floor.indexOf('async function requireCoordinator('));
  assert.match(gate, /shopCoordinatesEvent\(createAdminClient\(\), \{ eventId, vendorProfileId: profile\.vendor_profile_id \}\)/);
  assert.match(gate, /desksForBooking\(profile\.services, booked === 'unread' \? booked : \{ \.\.\.booked, coordinator \}\)/);
  assert.ok(gate.indexOf('desksForBooking(') < gate.indexOf('return { supabase, user, profile }'));
});

test('each refusal stands by itself: not booked, booked for something else, no service named, not read', async () => {
  const { resolveSongDeskAccess, BOOKING_NOT_READ } = require('./song-desk-gate') as typeof import('./song-desk-gate');
  /** A verified shop on the top plan, so nothing but the booking can say no. Counts what it was asked. */
  const shop = () => {
    let asked = 0;
    const row = { data: { tier_state: 'enterprise', tier_expires_at: null, verification_state: 'verified' }, error: null };
    const q: Record<string, unknown> = { maybeSingle: () => Promise.resolve(row), single: () => Promise.resolve(row) };
    for (const step of ['select', 'eq', 'is', 'order', 'limit']) q[step] = () => q;
    return {
      asked: () => asked,
      client: { from: () => (asked++, q), rpc: () => (asked++, Promise.resolve({ data: null, error: { message: 'down' } })) } as never,
    };
  };
  const ask = async (services: string[], b: BookedFor | undefined, events = ['e1']) => {
    const s = shop();
    const answer = await resolveSongDeskAccess(s.client, 'shop', services, 'e1', events, b);
    return { said: answer.ok ? 'in' : answer.error, asked: s.asked() };
  };
  assert.equal((await ask(['band_dj'], booked('band_dj'))).said, 'in');
  // The right kind, not booked on this event: refused before anything else is asked.
  assert.deepEqual(await ask(['band_dj'], booked('band_dj'), ['e2']), { said: 'You are not booked on this event.', asked: 0 });
  assert.equal((await ask(['photographer', 'band_dj'], booked('photographer'))).said, 'You aren’t booked for music on this event.');
  assert.equal((await ask(['photographer'], booked('band_dj'))).said, 'You aren’t booked for music on this event.');
  assert.equal((await ask(['band_dj', 'host_emcee'], booked('misc'))).said, BOOKING_NAMES_NO_SERVICE);
  assert.equal((await ask(['band_dj'], undefined)).said, BOOKING_NOT_READ);
});

test('who works the day and whether the day is on are asked on their own, before any desk', () => {
  // Marketing and a Helper: the role's answer itself is held by a-helper-reads-the-day.test.ts.
  const actions = code('app/vendor-dashboard/on-the-day/actions.ts');
  const act = actions.slice(actions.indexOf('async function requireSongDeskAct('));
  assert.ok(act.indexOf('dayReach(') > 0 && act.indexOf('dayReach(') < act.indexOf('resolveSongDeskAccess('));
  const live = code('app/vendor-dashboard/on-the-day/live/[eventId]/page.tsx');
  const desk = live.indexOf('await resolveVendorSpecializationAccessForVendor(');
  for (const lock of ['shopDaysAreClosed(', "clockPartOpen(eventClockOf(clockRow), 'supplier_today')) redirect(notYet)", 'resolveEventFeeGate(']) {
    const at = live.indexOf(lock, live.indexOf('export default'));
    assert.ok(at > 0 && at < desk, lock);
  }
});
