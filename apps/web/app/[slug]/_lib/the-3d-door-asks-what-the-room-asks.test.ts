/**
 * 🏛 "WALK THE ROOM IN 3D" IS OFFERED ONLY WHEN THE ROOM WILL OPEN (walkthrough #9046, row C4, 13 Dec 2026).
 *
 * The bug: a couple who only added tables (no `event_floor_plan` row) had the door on the guest hub, and `/venue`
 * answered "No 3D room for this event". `public_venue_scene` reads the seat rule THROUGH that row
 * (`SELECT guests_may_see_seats(…) FROM event_floor_plan …`): no row, `{published:false}`, even on the day. The doors
 * asked the seat rule alone.
 *
 * The fix: `loadDoorwayFacts` asks the room's second question once (`venueRoomPosted`), and BOTH places that draw the
 * 3D door — the Welcome's line (`resolveGuestDoorways`) and the rooms menu / find-seat's link (`resolveRoomLinks`) —
 * need it. The seat finder (`public_seat_lookup`, the seat rule alone) is untouched: it still opens without a plan row.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolveRoomLinks, type RoomLinksInput } from './room-links';
import { resolveGuestDoorways, type DoorwayInput } from './site-nav';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../../..');

const doorway = (over: Partial<DoorwayInput> = {}): DoorwayInput => ({
  slug: 'cale-ice',
  guestToken: null,
  seatingSurfaceEnabled: true,
  seatingPublished: true,
  venueRoomPosted: true,
  pabuyaRouteEnabled: false,
  enabledEgiftCount: 0,
  pabuyaViewerAllowed: false,
  ...over,
});

const rooms = (over: Partial<RoomLinksInput> = {}): RoomLinksInput => ({
  slug: 'cale-ice',
  current: null,
  guestToken: null,
  seatingSurfaceEnabled: true,
  seatingPublished: true, dayOver: false,
  venueRoomPosted: true,
  pabuyaRouteEnabled: false,
  enabledEgiftCount: 0,
  pabuyaViewerAllowed: false,
  recapPublished: false,
  liveHubOpen: false,
  ...over,
});

test('the day, seats open, but NO room plan: no "Walk the room in 3D" on the Welcome', () => {
  assert.equal(resolveGuestDoorways(doorway({ venueRoomPosted: false })).venueWalk, null);
  assert.equal(resolveGuestDoorways(doorway({ venueRoomPosted: false, guestToken: 'tok' })).venueWalk, null);
});

test('…and none in the rooms menu or on find-seat, while "Find your seat" still opens', () => {
  const keys = resolveRoomLinks(rooms({ venueRoomPosted: false })).map((l) => l.key);
  assert.ok(!keys.includes('venue'), 'the 3D room is offered without a room plan');
  assert.ok(keys.includes('seat'), 'the seat finder needs no room plan — it must stay');
});

test('a room plan posted and seats open: the door is there, with the guest\'s own token', () => {
  assert.equal(resolveGuestDoorways(doorway()).venueWalk, '/cale-ice/venue');
  assert.equal(resolveGuestDoorways(doorway({ guestToken: 'a b' })).venueWalk, '/cale-ice/venue?t=a%20b');
  assert.equal(resolveRoomLinks(rooms()).find((l) => l.key === 'venue')?.href, '/cale-ice/venue');
});

test('a room plan alone never opens the door before the seat rule does', () => {
  assert.equal(resolveGuestDoorways(doorway({ seatingPublished: false })).venueWalk, null);
  assert.ok(!resolveRoomLinks(rooms({ seatingPublished: false })).some((l) => l.key === 'venue'));
});

test('the loader asks the RPC\'s own question through the seat rule\'s own read (no extra request), failing closed', () => {
  const src = readFileSync(join(HERE, 'loaders.ts'), 'utf8');
  const at = src.indexOf('export const loadDoorwayFacts');
  const body = src.slice(at, src.indexOf('\n);', at));
  // No read of its own: the seat rule's read already fetches the row (`seatRuleAndRoomFor`).
  assert.doesNotMatch(body, /\.from\('event_floor_plan'\)/, 'the room plan must ride the seat rule\'s read, not add one');
  assert.match(body, /seatingSurfaceEnabled \? seatRuleAndRoomFor\(admin, eventId\)/);
  assert.match(body, /const venueRoomPosted = seatRule\.seats && seatRule\.room;/, 'the door needs the seat rule AND the plan row');
  const rule = readFileSync(join(ROOT, 'apps/web/lib/guests-may-see-seats.ts'), 'utf8');
  assert.match(rule, /const room = !plan\.error && plan\.data !== null;/, 'a failed read must offer no door');
  // The rooms menu carries the same fact the Welcome does.
  const server = readFileSync(join(HERE, 'room-links.server.ts'), 'utf8');
  assert.match(server, /venueRoomPosted: facts\.venueRoomPosted,/);
});

test('the RPC still reads its seat rule through event_floor_plan (if that changes, this door may relax)', () => {
  const dir = join(ROOT, 'supabase', 'migrations');
  const last = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) => readFileSync(join(dir, f), 'utf8').includes('FUNCTION public.public_venue_scene'))
    .pop()!;
  const sql = readFileSync(join(dir, last), 'utf8');
  assert.match(sql, /SELECT public\.guests_may_see_seats\(v_event_id\)[\s\S]{0,160}FROM public\.event_floor_plan fp WHERE fp\.event_id = v_event_id;/);
});
