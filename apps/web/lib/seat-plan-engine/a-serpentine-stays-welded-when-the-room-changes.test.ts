/**
 * 🐍 A SERPENTINE STAYS WELDED WHEN THE ROOM CHANGES SIZE (owner, 11 Dec 2026, with a phone picture of a 4-piece
 * serpentine whose pieces no longer met: *"the seat still keeps disconnecting on the serpentine and it still doesn't
 * accurately adjust to the space"*).
 *
 * The cause: a table's spot is saved as a percent of the room, but a serpentine piece is its real size in metres. When
 * the room's walls move (a wall dragged, a size typed in the room panel, a venue's hall laid on the floor), every piece's
 * centre stretched with the room and the pieces did not, so every joint opened by a different amount, and the chairs
 * (which ride their own piece) stood in the gaps. The re-lay that should have joined them read the chain by where its
 * ends touch, which is the very thing a stretch breaks, so it gave up and left the set apart.
 *
 * The rule now: a room change never changes a piece's TURN, so the chain is read from the turns and laid again off its
 * first piece (`relayJoinedSets` → `serpentineChainFromTurns`), and in a room with walls a set laid again that would pass
 * a wall is slid back inside, whole. The editor reads the set as drawn and marks the healed pieces unsaved; the print and
 * the 3D room read the same healed spots.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CHAIR_PX,
  M_PER_PX,
  pieceEnds,
  relayJoinedSets,
  rotatePoint,
  serpentineChainFromTurns,
  serpentineChainPoses,
  serpentineFlipPoses,
  serpentineIsWhole,
  tableGeometry,
  type PiecePose,
  type RelayRow,
  type SerpentineBend,
} from '@/lib/seat-plan-engine';

type Room = { w: number; d: number };
const SAVED_IN: Room = { w: 20, d: 30 }; // the free board every plan starts on
const NEW_ROOMS: Room[] = [
  { w: 15, d: 25 }, // a smaller hall typed in
  { w: 20, d: 24 }, // one wall dragged in
  { w: 30, d: 30 }, // a wider hall laid on the floor
  { w: 18, d: 40 }, // a long hall
];

/** The joint gaps of an ordered chain, metres: the closest pair of ends of each piece and the next. */
const gaps = (ps: ReadonlyArray<PiecePose>) =>
  ps.slice(1).map((p, i) => Math.min(...pieceEnds(p).flatMap((e) => pieceEnds(ps[i]!).map((f) => Math.hypot(e.x - f.x, e.y - f.y)))));

function savedRows(poses: ReadonlyArray<PiecePose>, room: Room, sides: 'one' | 'both' = 'one', id = 'g'): RelayRow[] {
  return poses.map((p, i) => ({
    table_id: `${id}${i}`,
    table_type: 'serpentine',
    capacity: sides === 'both' ? 5 : 5,
    link_group_id: id,
    rotation_deg: p.rot,
    serpentine_sides: sides,
    x_pos: (p.x / room.w) * 100,
    y_pos: (p.y / room.d) * 100,
  }));
}

/** The pieces as a surface draws them in `room`: each row's spot (healed when the re-lay moved it), metres. */
function drawn(rows: ReadonlyArray<RelayRow>, room: Room, walls: boolean): PiecePose[] {
  const healed = relayJoinedSets(rows, room, walls);
  return rows.map((r) => {
    const p = healed[r.table_id] ?? { x: Number(r.x_pos), y: Number(r.y_pos) };
    return { x: (p.x / 100) * room.w, y: (p.y / 100) * room.d, rot: r.rotation_deg ?? 0, scale: M_PER_PX };
  });
}

const SHAPES: Array<{ name: string; poses: PiecePose[] }> = [];
for (const bend of ['curve', 's'] as SerpentineBend[]) {
  const laid = serpentineChainPoses({ x: 8, y: 12, rot: 40, scale: M_PER_PX }, 4, bend);
  SHAPES.push({ name: `${bend}`, poses: laid });
  // turned as a whole (a rigid turn about its middle), as a set turn or "turn to fit" leaves it
  const mid = { x: laid.reduce((a, p) => a + p.x, 0) / 4, y: laid.reduce((a, p) => a + p.y, 0) / 4 };
  SHAPES.push({
    name: `${bend}, turned 75°`,
    poses: laid.map((p) => {
      const r = rotatePoint({ x: p.x - mid.x, y: p.y - mid.y }, 75);
      return { ...p, x: mid.x + r.x, y: mid.y + r.y, rot: (p.rot + 75) % 360 };
    }),
  });
  SHAPES.push({ name: `${bend}, flipped`, poses: serpentineFlipPoses(laid) });
}

test('1 · the bug: a whole serpentine saved in one room comes apart when the room changes size', () => {
  for (const { name, poses } of SHAPES) {
    assert.ok(serpentineIsWhole(poses), `${name} is not whole to start with`);
    for (const room of NEW_ROOMS) {
      const raw = savedRows(poses, SAVED_IN).map((r) => ({ x: (Number(r.x_pos) / 100) * room.w, y: (Number(r.y_pos) / 100) * room.d, rot: r.rotation_deg ?? 0, scale: M_PER_PX }));
      assert.ok(Math.max(...gaps(raw)) > 0.1, `${name} in ${room.w}×${room.d}: the stretch did not open a joint — the test no longer shows the fault`);
    }
  }
});

test('2 · every room size: the serpentine is drawn welded end to end, its first piece where it stood, no piece turned', () => {
  for (const { name, poses } of SHAPES) {
    for (const room of NEW_ROOMS) {
      for (const walls of [false, true]) {
        const rows = savedRows(poses, SAVED_IN);
        const got = drawn(rows, room, walls);
        const worst = Math.max(...gaps(got));
        assert.ok(worst < 0.002, `${name} in ${room.w}×${room.d} (walls ${walls}): a joint is ${worst.toFixed(3)} m open`);
        assert.ok(serpentineIsWhole(got), `${name} in ${room.w}×${room.d}: not whole`);
        got.forEach((p, i) => assert.equal(p.rot, rows[i]!.rotation_deg, `${name}: piece ${i} was turned`));
        if (!walls) {
          const first = { x: (Number(rows[0]!.x_pos) / 100) * room.w, y: (Number(rows[0]!.y_pos) / 100) * room.d };
          assert.ok(Math.hypot(got[0]!.x - first.x, got[0]!.y - first.y) < 1e-6, `${name}: the first piece moved`);
        }
      }
    }
  }
});

test('3 · every chair sits on its own piece’s curved edge, evenly spaced, never in a gap or off the table', () => {
  const ROUT = 120 + CHAIR_PX / 2 + 4; // the outer chairs' radius, px (tableGeometry's serpentine)
  const RIN = 80 - (CHAIR_PX / 2 + 4);
  for (const sides of ['one', 'both'] as const) {
    for (const { name, poses } of SHAPES) {
      const room = NEW_ROOMS[0]!;
      const rows = savedRows(poses, SAVED_IN, sides);
      const got = drawn(rows, room, false);
      const geo = tableGeometry('serpentine', 5, true, sides); // a linked piece: chairs at one even spacing
      const centreOf = (p: PiecePose) => {
        const r = rotatePoint({ x: geo.curveCentre!.x * p.scale, y: geo.curveCentre!.y * p.scale }, p.rot);
        return { x: p.x + r.x, y: p.y + r.y };
      };
      const chairs = got.flatMap((p, k) =>
        geo.seats.map((s) => {
          const r = rotatePoint({ x: s.x * p.scale, y: s.y * p.scale }, p.rot);
          return { k, x: p.x + r.x, y: p.y + r.y };
        }),
      );
      for (const c of chairs) {
        const own = centreOf(got[c.k]!);
        const r = Math.hypot(c.x - own.x, c.y - own.y) / M_PER_PX;
        assert.ok(Math.abs(r - ROUT) < 1e-6 || Math.abs(r - RIN) < 1e-6, `${name} (${sides}): a chair of piece ${c.k} is ${r.toFixed(1)} px from its curve, not on its edge`);
      }
      // along each piece, its outer chairs stand one even step apart
      for (let k = 0; k < got.length; k++) {
        const outer = chairs.filter((c) => c.k === k).slice(0, sides === 'both' ? 4 : 5);
        const steps = outer.slice(1).map((c, i) => Math.hypot(c.x - outer[i]!.x, c.y - outer[i]!.y));
        for (const st of steps) assert.ok(Math.abs(st - steps[0]!) < 1e-6, `${name} (${sides}): piece ${k}'s chairs are not evenly spaced`);
      }
      // no two chairs of the whole serpentine stand on each other (a chair in a gap lands on its neighbour's)
      const seatW = (CHAIR_PX * M_PER_PX) * 0.6;
      for (let i = 0; i < chairs.length; i++) for (let j = i + 1; j < chairs.length; j++) {
        const d = Math.hypot(chairs[i]!.x - chairs[j]!.x, chairs[i]!.y - chairs[j]!.y);
        assert.ok(d > seatW, `${name} (${sides}): two chairs ${d.toFixed(3)} m apart`);
      }
    }
  }
});

test('4 · in a room with walls, a serpentine laid again that would pass a wall slides back inside, whole', () => {
  // laid against the right wall of the 20 × 30 board, then the room is narrowed to 14 m
  const poses = serpentineChainPoses({ x: 15.5, y: 10, rot: 90, scale: M_PER_PX }, 4, 'curve');
  const room = { w: 14, d: 30 };
  const got = drawn(savedRows(poses, SAVED_IN), room, true);
  assert.ok(serpentineIsWhole(got));
  const geo = tableGeometry('serpentine', 5, true);
  for (const p of got) {
    for (const q of [...(geo.outline ?? []), ...geo.seats]) {
      const r = rotatePoint({ x: q.x * p.scale, y: q.y * p.scale }, p.rot);
      const x = p.x + r.x;
      const y = p.y + r.y;
      assert.ok(x >= -1e-6 && x <= room.w + 1e-6 && y >= -1e-6 && y <= room.d + 1e-6, `a piece passes the wall at (${x.toFixed(2)}, ${y.toFixed(2)})`);
    }
  }
});

test('5 · a serpentine already whole in the room it is in is never moved; pieces that are no chain are left for "Join them"', () => {
  for (const { poses } of SHAPES) assert.deepEqual(relayJoinedSets(savedRows(poses, SAVED_IN), SAVED_IN, true), {});
  // turns no joint allows (one piece turned 40° on its own): no chain is guessed
  const odd = serpentineChainPoses({ x: 8, y: 12, rot: 40, scale: M_PER_PX }, 3, 'curve').map((p, i) => (i === 1 ? { ...p, rot: p.rot + 40 } : p));
  assert.equal(serpentineChainFromTurns(odd, M_PER_PX), null);
});

test('6 · the editor, the print and the 3D room all draw the healed spots', () => {
  const root = join(__dirname, '..', '..');
  const ed = readFileSync(join(root, 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8');
  // the editor reads the set AS DRAWN, in the room as it is now, with its walls
  assert.match(ed, /const relaid = relayJoinedSets\(drawnRows, roomM, venueScaled\);/, 'the editor no longer re-welds the set as drawn');
  assert.match(ed, /placed\[t\.table_id\] = relaid\[t\.table_id\] \?\? kept \?\?/, 'an unsaved spot wins over the weld again');
  assert.match(ed, /if \(canEdit && relaidIds\.length > 0\) setDirty\(/, 'the healed pieces are not marked unsaved for Save');
  assert.match(ed, /\}, \[tables, venueScaled, roomM\.w, roomM\.d, canvasW, wallSettled, isPending\]\);/, 'a room change no longer re-welds');
  const pdf = readFileSync(join(root, 'lib/seating-pdf.ts'), 'utf8');
  assert.match(pdf, /const relaid = relayJoinedSets\(tables, room, sized\);/, 'the print draws the set as saved, apart');
  const room3d = readFileSync(join(root, 'app/dashboard/[eventId]/seating/lab/_components/seating-room.tsx'), 'utf8');
  assert.match(room3d, /const relaid = relayJoinedSets\(\s*tablesRaw,/, 'the 3D room stands the set as saved, apart');
});
