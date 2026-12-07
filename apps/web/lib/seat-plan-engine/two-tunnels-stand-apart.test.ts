/**
 * two-tunnels-stand-apart.test.ts — review of #8829 (7 Dec 2026): with no free Main door, Add › Tunnel stood a new door at
 * the first open wall spot and ran its tunnel over the existing one (0.98 m on a Cale-Ice-sized hall), because "clear
 * floor" was tested against the tables only.
 *
 *   1 · The reviewer's hall: the first free spot's tunnel stands on the existing tunnel, and the rule says so; Add ›
 *       Tunnel's own search (the editor's loop, replayed here) now passes that spot and picks floor no tunnel holds.
 *   2 · Two tunnels side by side, sharing only an edge, are not an overlap.
 *   3 · A change (a door slid along its wall) that makes two tunnels overlap is caught; two that already overlapped in an
 *       older plan are not blamed on the change.
 *   4 · The editor: every way a tunnel is placed or its door moves goes through the rule — Add › Tunnel and a door's
 *       "Add tunnel" (`tunnelFor`), the dock (`changeVparts`), a door dragged along its wall (`moveVpart`) and its drop
 *       (`releaseVpart`). A door's "Add tunnel" refused only by a neighbour's tunnel says so (`TUNNEL_ON_TUNNEL`), not
 *       "clear the floor" — there are no tables to clear.
 *       NOT COVERED: resizing the hall (the wall grip, or a typed Room size) moves every door, because a door's `at` is a
 *       percent of its wall, so two tunnels can be brought together that way. Same pre-existing class as doors on a
 *       resize; left for its own change.
 *
 * SABOTAGE (each seen RED, then restored): `tunnelOnTunnel` dropped from `tunnelFor` · `rectsOverlapM` made to always
 * answer false · the door's refusal back to the floor words only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { freeDoorSpots, TUNNEL_M, tunnelMaxLengthM, tunnelRect, venueRoomsOf, type Tunnel, type VenueDoor } from './venue-parts';
import { newTunnelOverlap, rectsOverlapM, tunnelOnTunnel } from './tunnels-stand-apart';

const rooms = venueRoomsOf({ venue_width_m: 42.93, venue_length_m: 14.7 });
const mid: VenueDoor = { id: 'mid', kind: 'main', room: 'hall', wall: 'bottom', at: 50, widthM: 2 };
const midTunnel: Tunnel = { id: 't-mid', doorId: 'mid', side: 'in', widthM: TUNNEL_M.standardWidth, lengthM: TUNNEL_M.standardLength };

/** Add › Tunnel's search with no free Main door, as `addTunnelAt(null)` runs it (tables left out: an empty floor). */
function pickSpot(doors: VenueDoor[], tunnels: Tunnel[], apart: boolean) {
  for (const spot of freeDoorSpots(rooms, doors, 'new-door')) {
    const all = [...doors, spot];
    const t: Tunnel = { id: 'new-tunnel', doorId: spot.id, side: 'in', widthM: TUNNEL_M.standardWidth, lengthM: Math.min(TUNNEL_M.standardLength, tunnelMaxLengthM(rooms, spot, { side: 'in' })) };
    while (t.lengthM >= TUNNEL_M.minLength && apart && tunnelOnTunnel(rooms, all, tunnels, t)) t.lengthM -= 0.5;
    if (t.lengthM >= TUNNEL_M.standardLength) return { spot, t, doors: all };
  }
  return null;
}

test('1 · the first free spot’s tunnel stood on the existing one; now Add › Tunnel moves on', () => {
  const was = pickSpot([mid], [midTunnel], false)!;
  assert.equal(was.spot.wall, 'bottom');
  assert.equal(was.spot.at, 45.3, 'the reviewer’s spot');
  const a = tunnelRect(rooms, mid, midTunnel)!;
  const b = tunnelRect(rooms, was.spot, was.t)!;
  assert.ok(Math.abs(a.x - 19.965) < 0.01 && Math.abs(b.x - 17.95) < 0.02, `x ${a.x} / ${b.x}`);
  assert.ok(Math.abs(b.x + b.w - a.x - 0.98) < 0.02, `they overlap by ${(b.x + b.w - a.x).toFixed(2)} m`);
  assert.equal(tunnelOnTunnel(rooms, was.doors, [midTunnel], was.t)?.id, 't-mid', 'the overlap is not seen');

  const now = pickSpot([mid], [midTunnel], true)!;
  assert.ok(now, 'no spot at all');
  assert.notEqual(now.spot.at, 45.3);
  assert.equal(tunnelOnTunnel(rooms, now.doors, [midTunnel], now.t), null, 'the picked tunnel still stands on the other');
  assert.ok(!rectsOverlapM(tunnelRect(rooms, mid, midTunnel)!, tunnelRect(rooms, now.spot, now.t)!));
});

test('2 · side by side is not an overlap', () => {
  assert.equal(rectsOverlapM({ x: 0, y: 0, w: 3, h: 6 }, { x: 3, y: 0, w: 3, h: 6 }), false);
  assert.equal(rectsOverlapM({ x: 0, y: 0, w: 3, h: 6 }, { x: 2.9, y: 0, w: 3, h: 6 }), true);
  assert.equal(rectsOverlapM({ x: 0, y: 0, w: 3, h: 6 }, { x: 0, y: 6, w: 3, h: 6 }), false, 'end to end');
});

test('3 · a door slid into another tunnel is caught; an older overlap is not blamed on the change', () => {
  const far: VenueDoor = { id: 'far', kind: 'main', room: 'hall', wall: 'bottom', at: 30, widthM: 2 };
  const farTunnel: Tunnel = { id: 't-far', doorId: 'far', side: 'in', widthM: 3, lengthM: 6 };
  const was = { doors: [mid, far], tunnels: [midTunnel, farTunnel] };
  assert.equal(newTunnelOverlap(rooms, was, was), null, 'apart, unchanged');
  const slid = { doors: [mid, { ...far, at: 45.3 }], tunnels: was.tunnels };
  assert.deepEqual(newTunnelOverlap(rooms, was, slid)?.map((t) => t.id).sort(), ['t-far', 't-mid']);
  // An older plan that already overlapped: widening some other part (here: nothing) never blames these two.
  assert.equal(newTunnelOverlap(rooms, slid, slid), null);
  // …but a brand-new tunnel on top of one is a new overlap.
  const fresh: Tunnel = { id: 't-new', doorId: 'far', side: 'in', widthM: 3, lengthM: 6 };
  assert.ok(newTunnelOverlap(rooms, { doors: slid.doors, tunnels: [midTunnel] }, { doors: slid.doors, tunnels: [midTunnel, fresh] }));
});

test('4 · every way a tunnel is placed or its door moves goes through the rule', () => {
  const ed = readFileSync(join(__dirname, '..', '..', 'app', 'dashboard', '[eventId]', 'seating', '_components', 'seating-editor.tsx'), 'utf8');
  const add = ed.slice(ed.indexOf('const addTunnelAt = ('), ed.indexOf('const addVpart = ('));
  assert.match(add, /vpartsCoverTable\(\{ \.\.\.cur, doors, tunnels: \[\.\.\.cur\.tunnels, t\] \}\) \|\| tunnelOnTunnel\(rooms, doors, cur\.tunnels, t\)/, 'Add › Tunnel counts the tables only');
  assert.match(
    add,
    /const onTunnel = sides\.some\(\(side\) =>\s*tunnelOnTunnel\(rooms, doors, cur\.tunnels, \{[^}]*lengthM: TUNNEL_M\.minLength \}\),?\s*\);\s*return sayRefused\(onTunnel \? TUNNEL_ON_TUNNEL : 'No clear floor/,
    'a door refused by a neighbour’s tunnel is told to clear the floor',
  );
  const change = ed.slice(ed.indexOf('const changeVparts = ('), ed.indexOf('const addTunnelAt = ('));
  assert.match(change, /if \(newTunnelOverlap\(vroomsNow\(\), vpartsRef\.current, next\)\) return sayRefused\(TUNNEL_ON_TUNNEL\);/, 'the dock can stand a tunnel on a tunnel');
  const move = ed.slice(ed.indexOf('const moveVpart = ('), ed.indexOf('const releaseVpart = ('));
  assert.match(move, /if \(newTunnelOverlap\(rooms, cur, \{ doors, tunnels: cur\.tunnels \}\)\) return;/, 'a door drags its tunnel onto another');
  const release = ed.slice(ed.indexOf('const releaseVpart = ('), ed.indexOf('const addSpeakers = ('));
  assert.match(release, /if \(newTunnelOverlap\(vroomsNow\(\), start, now\)\) \{\s*setVparts\(start\);\s*return sayRefused\(TUNNEL_ON_TUNNEL\);/, 'a dropped door keeps a tunnel on a tunnel');
});
