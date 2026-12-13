/**
 * a-tunnel-finds-a-door.test.ts — owner, 6 Dec 2026: *"on the door they can tap to link a tunnel or if there are no doors
 * add a tunnel on an open space"*.
 *
 *   1 · `freeDoorSpots` lists every free hall-wall spot for a new door; none clashes; the first is `addVenueDoor`'s.
 *   2 · A wall already holding doors still offers the spots between them, never on them.
 *   3 · The editor: Add › Tunnel goes through `addTunnelAt(null)` (a free Main door, else a new door on open wall); a
 *       door's bar offers "Add tunnel" (or "Tunnel" when it has one) through `addTunnelAt(door.id)`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { addVenueDoor, doorsClash, freeDoorSpots, venueRoomsOf, type VenueDoor } from './venue-parts';

const rooms = venueRoomsOf({ venue_width_m: 42.93, venue_length_m: 14.7 });

test('1 · every free spot, none clashing, the first is addVenueDoor’s', () => {
  const spots = freeDoorSpots(rooms, [], 'n');
  assert.ok(spots.length > 100, `a 42.9 × 14.7 m hall has many free spots (${spots.length})`);
  for (const s of spots) assert.equal(doorsClash(rooms, [], s), null);
  assert.deepEqual(spots[0], addVenueDoor(rooms, [], 'n'));
});

test('2 · a door already there is stepped round, never stood on', () => {
  const there: VenueDoor = { id: 'd1', kind: 'main', room: 'hall', wall: 'bottom', at: 50, widthM: 2 };
  const spots = freeDoorSpots(rooms, [there], 'n');
  for (const s of spots) assert.equal(doorsClash(rooms, [there], s), null);
  assert.ok(spots.some((s) => s.wall === 'bottom'), 'the rest of that wall is still offered');
});

test('3 · the editor and the door bar both go through addTunnelAt', () => {
  const ed = readFileSync(join(__dirname, '..', '..', 'app', 'dashboard', '[eventId]', 'seating', '_components', 'seating-editor.tsx'), 'utf8');
  const dock = readFileSync(join(__dirname, '..', '..', 'app', 'dashboard', '[eventId]', 'seating', '_components', 'venue-parts-dock.tsx'), 'utf8');
  assert.match(ed, /if \(k === 'tunnel'\) return addTunnelAt\(null\);/);
  const fn = ed.slice(ed.indexOf('const addTunnelAt = ('), ed.indexOf('const addVpart = ('));
  assert.match(fn, /for \(const spot of freeDoorSpots\(rooms, cur\.doors, newVpId\('door'\)\)\)/, 'no new door on open wall');
  assert.match(fn, /commitTunnel\(\[\.\.\.cur\.doors, pick\.door\], pick\.t,/, 'the door and the tunnel are not one change');
  assert.match(fn, /const main: VenueDoor = d\.kind === 'main' \? d : \{ \.\.\.d, kind: 'main' \};/, 'a service door keeps a tunnel');
  assert.match(ed, /onAddTunnel=\{addTunnelAt\}/);
  assert.match(dock, /label=\{tunnel \? 'Tunnel' : 'Add tunnel'\}/);
  assert.match(dock, /onClick=\{\(\) => onAddTunnel\(d\.id\)\}/);
});
