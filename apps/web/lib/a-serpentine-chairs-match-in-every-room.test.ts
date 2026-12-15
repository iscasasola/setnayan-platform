/**
 * a-serpentine-chairs-match-in-every-room.test.ts — owner, 15 Dec 2026, on serpentines 1A and 1B (four curved pieces
 * snapped into one S): *"why seats did not adjust?"* The 2D plan, the A3 print and the blank sheet now lay each side of a
 * joined serpentine as one even line along the whole curve (`serpentineUnitSeats`). Every other surface that draws the
 * serpentine's chairs must draw them THERE too, or a guest finds their chair somewhere the plan did not put it:
 *
 *   · the 3D room (the couple's Guests › 3D room, the plan3d scene, the guests' /[slug]/venue room): every chair
 *     (`tableChairPlacements`), the guest's own glowing chair and walk-to-seat (`worldSeatPose`), facing the band;
 *   · the guest-facing preview (`seatPlanPreviewSvg`: Welcome's "your table" plan, Prints & Tickets' thumbnail).
 *
 * The S's: 1A's pieces of 4 · 5 · 5 · 6 chairs and 1B's 5 · 5 · 5 · 5, both sides; and 5 · 5 · 5 · 5 on one side.
 * Turned, in a sized room.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_FLOOR_PLAN, M_PER_PX, rotatePoint, tableGeometry, type EventTableRow } from '@/lib/seating';
import { serpentineChainPoses, serpentineUnitSeats, storedPoseM, type SerpentineSides } from '@/lib/seat-plan-engine';
import { pctToWorld, rotateLocal, withSerpentineUnitChairs, worldSeatPose, type Lab3DTable } from '@/lib/seating-3d';
import { tableChairPlacements } from '@/app/_components/plan3d/instanced-chairs';
import { seatPlanPreviewSvg } from '@/lib/seat-plan-preview-svg';

const ROOM = { w: 24, d: 18 };

type Row = EventTableRow & { serpentine_sides: SerpentineSides };

/** A joined S of pieces holding `caps` chairs, stored as the plan stores it (percent of the room, degrees). */
function sRows(caps: number[], sides: SerpentineSides, rot: number): Row[] {
  const poses = serpentineChainPoses({ x: 9, y: 8, rot, scale: M_PER_PX }, caps.length, 's');
  return poses.map(
    (p, i) =>
      ({
        table_id: `p${i}`,
        public_id: `p${i}`,
        event_id: 'e',
        table_label: `1A`,
        table_type: 'serpentine',
        capacity: caps[i]!,
        sort_order: i,
        x_pos: (p.x / ROOM.w) * 100,
        y_pos: (p.y / ROOM.d) * 100,
        rotation_deg: p.rot,
        link_group_id: 'g1',
        link_group_label: '1A',
        removed_seats: [],
        serpentine_sides: sides,
      }) as unknown as Row,
  );
}

/** The 2D plan's chairs (`serpentineUnitSeats`): each piece's local px spot + back (degrees), by piece. */
function plan2d(rows: Row[]) {
  const by = serpentineUnitSeats(rows, (r) => storedPoseM(r, ROOM));
  assert.ok(by, 'the 2D plan lays this S as one curve');
  return by;
}

/** The same chair in the 3D room's world (centred metres, plan y → z), and the way its back points. */
function expectedWorld(r: Row, s: { x: number; y: number }, backDeg: number) {
  const pose = storedPoseM(r, ROOM)!;
  const q = rotatePoint({ x: s.x * M_PER_PX, y: s.y * M_PER_PX }, pose.rot);
  const b = ((backDeg + pose.rot) * Math.PI) / 180;
  return { x: pose.x + q.x - ROOM.w / 2, z: pose.y + q.y - ROOM.d / 2, back: { x: Math.cos(b), z: Math.sin(b) } };
}

const lab3d = (rows: Row[]): Lab3DTable[] =>
  rows.map((r) => ({
    id: r.table_id,
    label: r.table_label,
    type: 'serpentine',
    shape: 'serpentine',
    capacity: r.capacity,
    removedSeats: [],
    xPct: Number(r.x_pos),
    yPct: Number(r.y_pos),
    rotationDeg: r.rotation_deg ?? 0,
    linkGroupId: r.link_group_id ?? null,
    serpentineSides: r.serpentine_sides,
  }));

const CASES: Array<[string, number[], SerpentineSides, number]> = [
  ['1A · 4·5·5·6, both sides', [4, 5, 5, 6], 'both', 31],
  ['1B · 5·5·5·5, both sides', [5, 5, 5, 5], 'both', -112],
  ['5·5·5·5, one side', [5, 5, 5, 5], 'one', 200],
];

for (const [name, caps, sides, rot] of CASES) {
  test(`3D room: every chair of the ${name} S stands where the 2D plan draws it, facing the band`, () => {
    const rows = sRows(caps, sides, rot);
    const want = plan2d(rows);
    const tables = withSerpentineUnitChairs(lab3d(rows), ROOM);
    let n = 0;
    tables.forEach((t, k) => {
      const r = rows[k]!;
      const { seats, backs } = want.get(r.table_id)!;
      const chairs = tableChairPlacements(t);
      assert.equal(chairs.length, seats.length, `${t.id}: same chair count`);
      const home = pctToWorld(t.xPct, t.yPct, ROOM);
      seats.forEach((s, i) => {
        const e = expectedWorld(r, s, backs[i]!);
        // The drawn chair (InstancedChairs / Carmina / crowd): table-local, turned by the table group.
        const c = chairs[i]!;
        const w = rotateLocal(c, t.rotationDeg);
        assert.ok(Math.hypot(home.x + w.x - e.x, home.z + w.z - e.z) < 1e-3, `${t.id} chair ${i}: drawn ${JSON.stringify({ x: home.x + w.x, z: home.z + w.z })}, plan ${JSON.stringify(e)}`);
        // Its back (chair yaw = heading of the back, turned by the group's −rotation): the plan's back.
        const yaw = c.faceY - (t.rotationDeg * Math.PI) / 180;
        assert.ok(Math.hypot(Math.sin(yaw) - e.back.x, Math.cos(yaw) - e.back.z) < 1e-3, `${t.id} chair ${i}: back turned away from the plan's`);
        // The seat a guest walks to and sits in (glow chair, "+1 reserved", the sit clip): same spot, gaze onto the band.
        const pose = worldSeatPose(t, i, ROOM);
        assert.ok(Math.hypot(pose.x - e.x, pose.z - e.z) < 1e-3, `${t.id} seat ${i}: the guest walks to a different chair`);
        assert.ok(Math.hypot(Math.sin(pose.faceY) + e.back.x, Math.cos(pose.faceY) + e.back.z) < 1e-3, `${t.id} seat ${i}: the guest faces away from the band`);
        n++;
      });
    });
    assert.equal(n, caps.reduce((a, b) => a + b, 0));
  });

  test(`preview SVG: the ${name} S is drawn welded, every chair where the 2D plan draws it`, () => {
    const rows = sRows(caps, sides, rot);
    const want = plan2d(rows);
    const svg = seatPlanPreviewSvg({
      tables: rows,
      floorPlan: { ...DEFAULT_FLOOR_PLAN, venue_width_m: ROOM.w, venue_length_m: ROOM.d, entrance_enabled: false, dance_enabled: false },
      seatedByTable: new Map(),
      mode: 'blueprint',
      palette: [],
    });
    // Each piece: its ribbon (path), then its chairs (circles). Read each chair back into the piece's own frame through
    // its ribbon (the outline's mean point and farthest reach), so the thumbnail's own scale cancels.
    const els = [...svg.matchAll(/<(path|circle) ([^>]*)\/>/g)].map((m) => ({ tag: m[1]!, attrs: m[2]! }));
    const num = (a: string, k: string) => Number(new RegExp(`${k}="([-\\d.]+)"`).exec(a)![1]);
    let piece = -1;
    let seat = 0;
    let frame: { cx: number; cy: number; k: number } | null = null;
    const frames: Array<{ cx: number; cy: number; k: number }> = [];
    let n = 0;
    for (const el of els) {
      if (el.tag === 'path') {
        piece++;
        seat = 0;
        const pts = [...el.attrs.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
        // Ribbon outline: outer arc then inner arc; its centre is the mean of the drawn pieces' symmetric outline.
        const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
        const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
        const far = Math.max(...pts.map((p) => Math.hypot(p.x - cx, p.y - cy)));
        frame = { cx, cy, k: far };
        frames.push(frame);
        continue;
      }
      if (piece < 0 || !frame) continue;
      const r = rows[piece]!;
      const { seats } = want.get(r.table_id)!;
      if (seat >= seats.length) continue;
      // The same reading applied to the plan's own outline + this chair: local spot → thumbnail.
      const s = seats[seat]!;
      const turned = rotatePoint(s, r.rotation_deg ?? 0);
      const ref = outlineFrame(r);
      const ex = frame.cx + ((turned.x - ref.cx) / ref.far) * frame.k;
      const ey = frame.cy + ((turned.y - ref.cy) / ref.far) * frame.k;
      const got = { x: num(el.attrs, 'cx'), y: num(el.attrs, 'cy') };
      assert.ok(Math.hypot(got.x - ex, got.y - ey) < 0.35, `${r.table_id} chair ${seat}: preview (${got.x}, ${got.y}), plan (${ex.toFixed(2)}, ${ey.toFixed(2)})`);
      seat++;
      n++;
    }
    assert.equal(n, caps.reduce((a, b) => a + b, 0), 'every chair drawn');
    // Welded: neighbouring pieces stand apart in the thumbnail exactly as far as in the room (at the drawing's scale), so
    // a chair laid on the next piece's arc stands on that piece, never in a gap.
    assert.equal(frames.length, rows.length);
    const realMid = (k: number) => {
      const pose = storedPoseM(rows[k]!, ROOM)!;
      const ref = outlineFrame(rows[k]!);
      return { x: pose.x / M_PER_PX + ref.cx, y: pose.y / M_PER_PX + ref.cy };
    };
    for (let k = 1; k < rows.length; k++) {
      const scale = frames[k]!.k / outlineFrame(rows[k]!).far;
      const drawn = Math.hypot(frames[k]!.cx - frames[k - 1]!.cx, frames[k]!.cy - frames[k - 1]!.cy);
      const real = Math.hypot(realMid(k).x - realMid(k - 1).x, realMid(k).y - realMid(k - 1).y) * scale;
      assert.ok(Math.abs(drawn - real) < 0.02 * real + 0.3, `pieces ${k - 1}–${k}: drawn ${drawn.toFixed(2)} apart, welded ${real.toFixed(2)}`);
    }
  });
}

/** The plan's own ribbon outline for a piece, turned: its mean point and farthest reach (what the preview test reads). */
function outlineFrame(r: Row) {
  const pts = tableGeometry('serpentine', r.capacity, true, r.serpentine_sides).outline!.map((p) => rotatePoint(p, r.rotation_deg ?? 0));
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return { cx, cy, far: Math.max(...pts.map((p) => Math.hypot(p.x - cx, p.y - cy))) };
}

test('every 3D surface reads its tables through the whole-curve chairs, and draws them from it', () => {
  const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
  for (const p of ['app/[slug]/venue/_components/guest-venue-3d.tsx', 'app/_components/plan3d/plan3d-scene.tsx', 'app/dashboard/[eventId]/seating/lab/_components/seating-lab-3d.tsx']) {
    const s = src(p);
    assert.match(s, /withSerpentineUnitChairs\(/, `${p}: tables pass through withSerpentineUnitChairs`);
    assert.doesNotMatch(s, /chairPlacements\(\s*t(able)?\.shape/, `${p}: draws a piece's own chairs, not the curve's`);
  }
  assert.match(src('app/_components/plan3d/kit/carmina-room.tsx'), /tableChairPlacements\(/);
  assert.match(src('app/dashboard/[eventId]/seating/lab/_components/seating-lab-3d.tsx'), /unitChairs: t\.unitChairs/);
});
