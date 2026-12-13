/**
 * a-tunnel-moves.test.ts — owner, 8 Dec 2026, about the seat-plan editor: *"the tunnel doesn't move it needs to snap to
 * doors. or free move to a space"*, then, on review, *"the location of the tunnel is correct. the control to move it is
 * wrong"* — "Outside only": a door catches a dragged tunnel and it stands there as tunnels always stand (its own side,
 * untouched); let go away from every door it stays where it was dropped.
 *
 * The case is Cale-Ice's Quezon Ballroom: 42.93 × 14.70 m, the Foyer (43 × 7 m) docked under its front wall, and the
 * tunnel, 3.5 × 4.5 m, standing in the Foyer in front of the Quezon 2 doors.
 *
 *   1 · Near a free Main door (within `TUNNEL_SNAP_M` of where it would stand there) the drag snaps on, keeping the
 *       tunnel's own side (outside, in the Foyer) and size. The nearest spot wins.
 *   2 · Away from every door it stands FREE where it was dropped, walked the way it was walked, at its size.
 *   3 · A free step that pokes through a wall, or stands on another tunnel or a floor piece, is refused WITH its reason.
 *       A door that already has a tunnel, or a Service door, never catches it; neither does a door it does not fit.
 *   4 · Saved and read back: a tunnel on a door is stored exactly as before (old rows load unchanged, side in/out kept);
 *       a free one carries its place; one with neither a door nor a place is dropped. The write side keeps a free tunnel
 *       when the doors are sent (it has no door to lose).
 *   5 · One reader of where it stands (`tunnelPlaceOf`): the no-table zones (Auto arrange), the overlap rule, and the
 *       3D, A3 and supplier readers all draw a free tunnel where the editor does.
 *   6 · The editor: the tunnel drags (no early return), through `tunnelDragTo`, says why a drag stopped short, and
 *       keeps one Undo; the 2D layer and the dock read the one reader.
 *
 * SABOTAGE (each seen RED, then restored): `TUNNEL_SNAP_M` raised to 50 (test 2 snaps) · the room check in
 * `tunnelSizeProblem`'s free branch dropped (test 3 lets it through a wall) · `storedTunnelOf` returning the door shape
 * for a free tunnel (test 4 loses it) · `venuePartObstaclesM` back on `tunnelRect` (test 5 loses the free zone).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  floorTunnelsOf,
  freeTunnelMaxLengthM,
  parseTunnels,
  storedTunnelOf,
  tunnelPlaceOf,
  tunnelRect,
  venuePartObstaclesM,
  venuePartsFrom,
  venuePartsPostFields,
  venuePartsStateOf,
  venueRoomsOf,
  type Tunnel,
  type VenueDoor,
} from './venue-parts';
import { TUNNEL_SNAP_M, tunnelDragTo, newTunnelOverlap } from './tunnels-stand-apart';
import { DEFAULT_FLOOR_PLAN } from '../seating';
import { venueParts3D } from '../venue-parts-3d';

const W = 42.93;
const D = 14.7;
const FOYER_D = 7;
// The Foyer docked under the hall's front (bottom) wall, its whole width: percent of the hall canvas, like every part.
const floor = {
  venue_width_m: W,
  venue_length_m: D,
  cocktail_enabled: true,
  cocktail_x: 50,
  cocktail_y: 100 + (FOYER_D / 2 / D) * 100,
  cocktail_w: (43 / W) * 100,
  cocktail_h: (FOYER_D / D) * 100,
};
const rooms = venueRoomsOf(floor);

/** Twelve doors as at Cale-Ice: three Main doors on the front wall into the Foyer (Quezon 3 · 2 · 1), Main and Service
 *  doors round the rest. */
const doors: VenueDoor[] = [
  { id: 'q3', kind: 'main', room: 'hall', wall: 'bottom', at: 16.7, widthM: 2 },
  { id: 'q2', kind: 'main', room: 'hall', wall: 'bottom', at: 50, widthM: 2 },
  { id: 'q1', kind: 'main', room: 'hall', wall: 'bottom', at: 83.3, widthM: 2 },
  { id: 'side-l', kind: 'main', room: 'hall', wall: 'left', at: 50, widthM: 2 },
  { id: 'side-r', kind: 'main', room: 'hall', wall: 'right', at: 50, widthM: 2 },
  { id: 'back-1', kind: 'service', room: 'hall', wall: 'top', at: 10, widthM: 1.5 },
  { id: 'back-2', kind: 'service', room: 'hall', wall: 'top', at: 90, widthM: 1.5 },
  { id: 'f-l', kind: 'main', room: 'second', wall: 'left', at: 50, widthM: 2 },
  { id: 'f-r', kind: 'main', room: 'second', wall: 'right', at: 50, widthM: 2 },
  { id: 'f-1', kind: 'main', room: 'second', wall: 'bottom', at: 20, widthM: 3 },
  { id: 'f-2', kind: 'main', room: 'second', wall: 'bottom', at: 50, widthM: 3 },
  { id: 'f-3', kind: 'main', room: 'second', wall: 'bottom', at: 80, widthM: 3 },
];
const tunnel: Tunnel = { id: 't-q2', doorId: 'q2', side: 'out', widthM: 3.5, lengthM: 4.5 };
const parts = { doors, tunnels: [tunnel], standing: [] as Array<{ id: string; x: number; y: number }> };

/** The canvas percent of a metre point. */
const pct = (xm: number, ym: number) => ({ x: (xm / W) * 100, y: (ym / D) * 100 });
const centreOf = (t: Tunnel, ds: readonly VenueDoor[] = doors) => {
  const r = tunnelPlaceOf(rooms, ds, t)!.rect;
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
};

test('0 · Cale-Ice today: the tunnel stands in the Foyer in front of Quezon 2, 3.5 × 4.5 m', () => {
  const r = tunnelPlaceOf(rooms, doors, tunnel)!;
  assert.equal(r.door?.id, 'q2');
  assert.equal(r.along, 'y');
  assert.ok(Math.abs(r.rect.y - D) < 1e-9 && Math.abs(r.rect.h - 4.5) < 1e-9, 'it runs from the front wall into the Foyer');
  assert.ok(Math.abs(r.rect.w - 3.5) < 1e-9);
  assert.deepEqual(r.rect, tunnelRect(rooms, doors[1]!, tunnel), 'the one reader is the door rect for a joined tunnel');
});

test('1 · near a free Main door it snaps on, outside, at its size; the nearest spot wins', () => {
  // Over where it would stand at Quezon 3 (the Foyer, in front of that door), a little off.
  const q3 = { ...tunnel, doorId: 'q3' };
  const c = centreOf(q3);
  const at = pct(c.x + 0.6, c.y + 0.5);
  const step = tunnelDragTo(rooms, parts, tunnel, at.x, at.y);
  assert.equal(step.refused, undefined);
  assert.equal(step.next?.doorId, 'q3', 'Quezon 3 catches it');
  assert.equal(step.next?.side, 'out', 'its side is untouched: still outside, in the Foyer');
  assert.equal(step.next?.widthM, 3.5);
  assert.equal(step.next?.lengthM, 4.5);
  assert.equal(step.next?.free, undefined, 'on a door it is not free');
  // Within a metre of its outline is still caught; the snap distance is the one documented.
  const r = tunnelPlaceOf(rooms, doors, q3)!.rect;
  const edge = pct(r.x + r.w + TUNNEL_SNAP_M - 0.05, r.y + r.h / 2);
  assert.equal(tunnelDragTo(rooms, parts, tunnel, edge.x, edge.y).next?.doorId, 'q3');
  // Its own door holds it while it is nudged over its own spot.
  const own = centreOf(tunnel);
  const nudge = pct(own.x + 0.4, own.y - 0.3);
  assert.equal(tunnelDragTo(rooms, parts, tunnel, nudge.x, nudge.y).next?.doorId, 'q2');
});

test('2 · away from every door it stands free where it was dropped, walked the same way', () => {
  // The hall's middle-left, clear of every door's spot.
  const at = pct(12, 6);
  const step = tunnelDragTo(rooms, parts, tunnel, at.x, at.y);
  const t = step.next!;
  assert.ok(t, step.refused);
  assert.equal(t.doorId, null);
  assert.deepEqual(t.free, { x: at.x, y: at.y, along: 'y' });
  assert.equal(t.side, 'out', 'a free tunnel keeps its side for the next door');
  const r = tunnelPlaceOf(rooms, doors, t)!.rect;
  assert.ok(Math.abs(r.x + r.w / 2 - 12) < 1e-9 && Math.abs(r.y + r.h / 2 - 6) < 1e-9, 'its middle is where it was let go');
  assert.ok(Math.abs(r.w - 3.5) < 1e-9 && Math.abs(r.h - 4.5) < 1e-9, 'it keeps its size');
  // And it can stand free in the Foyer too.
  const foyer = pct(30, D + 3.5);
  assert.equal(tunnelDragTo(rooms, parts, tunnel, foyer.x, foyer.y).next?.doorId, null);
  // A free tunnel dragged back over a door's spot snaps on again.
  const back = centreOf({ ...tunnel, doorId: 'q1' });
  const b = pct(back.x, back.y);
  assert.equal(tunnelDragTo(rooms, { ...parts, tunnels: [t] }, t, b.x, b.y).next?.doorId, 'q1');
});

test('3 · refused with its reason: through a wall, on a tunnel, on a floor piece; a taken, Service or too-small door never catches it', () => {
  // Astride the hall's front wall, between two doors' spots (no door catches it there).
  const wall = pct(32, D);
  const through = tunnelDragTo(rooms, parts, tunnel, wall.x, wall.y);
  assert.equal(through.next, undefined);
  assert.match(through.refused ?? '', /wall/);
  // Past the hall's left wall where no room is.
  const out = pct(0.5, 3);
  assert.match(tunnelDragTo(rooms, parts, tunnel, out.x, out.y).refused ?? '', /wall/);

  // Another tunnel's floor: a free one in the hall's middle.
  const other: Tunnel = { id: 't-other', doorId: null, side: 'in', widthM: 3, lengthM: 6, free: { ...pct(20, 7), along: 'y' } };
  const on = pct(20.5, 7.5);
  const withOther = { ...parts, tunnels: [tunnel, other] };
  assert.match(tunnelDragTo(rooms, withOther, tunnel, on.x, on.y).refused ?? '', /one tunnel on another/);
  // A standing table.
  const st = { id: 's1', ...pct(10, 6) };
  assert.match(tunnelDragTo(rooms, { ...parts, standing: [st] }, tunnel, st.x, st.y).refused ?? '', /standing table/);

  // A door that already holds a tunnel does not catch this one: over Quezon 1's spot with Quezon 1 taken it stands free.
  const q1Taken: Tunnel = { id: 't-q1', doorId: 'q1', side: 'in', widthM: 3, lengthM: 4 };
  const q1Spot = centreOf({ ...tunnel, doorId: 'q1' });
  const s = pct(q1Spot.x, q1Spot.y);
  assert.notEqual(tunnelDragTo(rooms, { ...parts, tunnels: [tunnel, q1Taken] }, tunnel, s.x, s.y).next?.doorId, 'q1');
  // A Service door never catches it.
  for (const id of ['back-1', 'back-2']) {
    const d = doors.find((x) => x.id === id)!;
    const c = centreOf({ ...tunnel, doorId: id, side: 'in' }, [{ ...d, kind: 'main' }]);
    const p = pct(c.x, c.y);
    assert.notEqual(tunnelDragTo(rooms, parts, { ...tunnel, side: 'in' }, p.x, p.y).next?.doorId, id);
  }
  // A tunnel longer than the Foyer is deep (7 m less half a metre) is never caught outside a Foyer door.
  const long: Tunnel = { ...tunnel, doorId: null, lengthM: 8, free: { ...pct(10, 6), along: 'y' } };
  const q3Spot = centreOf({ ...tunnel, doorId: 'q3' });
  const q = pct(q3Spot.x, q3Spot.y);
  assert.notEqual(tunnelDragTo(rooms, { ...parts, tunnels: [long] }, long, q.x, q.y).next?.doorId, 'q3');
});

test('4 · stored and read back: old rows unchanged, a free tunnel keeps its place, nonsense is dropped', () => {
  // An old row (door, side in/out) reads exactly as before.
  const old = [
    { id: 'a', door_id: 'q2', side: 'out', width_m: 3.5, length_m: 4.5 },
    { id: 'b', door_id: 'side-l', side: 'in', width_m: 3, length_m: 6 },
  ];
  const read = parseTunnels(old)!;
  assert.deepEqual(read, [
    { id: 'a', doorId: 'q2', side: 'out', widthM: 3.5, lengthM: 4.5 },
    { id: 'b', doorId: 'side-l', side: 'in', widthM: 3, lengthM: 6 },
  ]);
  assert.deepEqual(read.map(storedTunnelOf), old, 'a tunnel on a door is stored exactly as it always was');

  // A free tunnel round-trips through the editor's post and the write side.
  const free: Tunnel = { id: 'c', doorId: null, side: 'out', widthM: 3.5, lengthM: 4.5, free: { x: 27.95, y: 40.82, along: 'x' } };
  const stored = storedTunnelOf(free);
  assert.deepEqual(stored, { id: 'c', door_id: null, side: 'out', width_m: 3.5, length_m: 4.5, x: 27.95, y: 40.82, along: 'x' });
  assert.deepEqual(parseTunnels([stored]), [free]);
  assert.deepEqual(parseTunnels(JSON.stringify([stored])), [free], 'as the form posts it (JSON text)');
  // Neither a door nor a place: dropped, never drawn at a guess.
  assert.deepEqual(parseTunnels([{ id: 'x', side: 'in', width_m: 3, length_m: 4 }]), []);

  // The write side: doors sent with the tunnels keep the free one (no door to lose) and drop one whose door is gone.
  const state = venuePartsStateOf({ ...DEFAULT_FLOOR_PLAN, ...floor, doors, tunnels: [storedTunnelOf(tunnel), stored, { id: 'gone', door_id: 'nope', side: 'in', width_m: 3, length_m: 4 }] });
  const post = venuePartsPostFields(state);
  const written = venuePartsFrom((k) => post[k]);
  assert.deepEqual((written.tunnels as Array<{ id: string }>).map((t) => t.id), ['t-q2', 'c']);
  // The legacy Entrance columns are untouched by a free tunnel.
  assert.equal(written.entrance_kind, 'door');

  // A plan read through the one reader of a plan's tunnels.
  assert.deepEqual(floorTunnelsOf({ tunnels: [stored], entrance_enabled: false, entrance_kind: 'door', entrance_depth_m: 3 }), [free]);
});

test('5 · one reader: Auto arrange, the overlap rule and the 3D keep to a free tunnel where the editor draws it', () => {
  const at = pct(12, 6);
  const t = tunnelDragTo(rooms, parts, tunnel, at.x, at.y).next!;
  const r = tunnelPlaceOf(rooms, doors, t)!.rect;
  const zones = venuePartObstaclesM(rooms, { doors, tunnels: [t], standing: [] }).filter((o) => o.kind === 'tunnel');
  assert.equal(zones.length, 1, 'Auto arrange keeps tables clear of a free tunnel');
  assert.deepEqual(zones[0]!.shape, { kind: 'rect', ...r });
  // Two free tunnels dropped on each other are a new overlap.
  const twin: Tunnel = { ...t, id: 'twin' };
  assert.ok(newTunnelOverlap(rooms, { doors, tunnels: [t] }, { doors, tunnels: [t, twin] }));
  // The 3D stands it at the same middle, the same way round.
  const p3 = venueParts3D({ parts: { ...venuePartsStateOf({ ...DEFAULT_FLOOR_PLAN, ...floor, doors, tunnels: [] }), tunnels: [t] }, rooms }, { w: W, d: D });
  assert.equal(p3.tunnels.length, 1);
  assert.equal(p3.tunnels[0]!.along, 'z');
  // The longest it may be where it stands: to the nearer wall, both ways (6 m from the back wall → 12 m).
  assert.equal(freeTunnelMaxLengthM(rooms, t), 12);
});

test('6 · the editor drags the tunnel through the rule, says why it stopped, keeps one Undo; every surface reads the one reader', () => {
  const root = join(__dirname, '..', '..');
  const ed = readFileSync(join(root, 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8');
  assert.doesNotMatch(ed, /sel\.kind === 'tunnel'\) return;/, 'the tunnel is never shut out of the drag again');
  assert.match(ed, /const step = tunnelDragTo\(rooms, cur, t, x - g\.dx, y - g\.dy\);/);
  assert.match(ed, /if \(!moved && stopped\) \{\s*setVparts\(start\);\s*return sayRefused\(stopped\);/, 'a drag that went nowhere says why');
  assert.match(ed, /setFloorNote\(\{ text: stopped \? `\$\{where\} It stopped short: \$\{stopped\}` : where, undo: \(\) => commitVparts\(start\) \}\)/);
  for (const f of [
    'app/dashboard/[eventId]/seating/_components/venue-parts-layer.tsx',
    'lib/venue-parts-3d.ts',
    'lib/supplier-seat-plan.ts',
    'lib/seating-pdf.ts',
    'lib/seat-plan-engine/hall-to-event.ts',
  ]) {
    const src = readFileSync(join(root, f), 'utf8');
    assert.match(src, /tunnelPlaceOf\(/, `${f} reads where a tunnel stands from the one reader`);
    assert.doesNotMatch(src, /tunnelRect\(rooms, door/, `${f} draws a joined tunnel only, losing a free one`);
  }
});
