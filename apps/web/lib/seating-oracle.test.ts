/**
 * Unit suite for THE PLACEMENT ORACLE (council verdict 2026-07-16). Every
 * mutation path in the editor validates through these pure helpers, so this
 * suite pins the geometry: rotation-aware OBB/SAT collision, the serpentine
 * 3-OBB decomposition, `legalJoinPose` as the single source of truth for
 * snapping + join validation, `checkPlacement`/`layoutViolations`, and the
 * verified metric `solveAutoLayout`. Covers the verdict § 8 test list.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  obbOf,
  footprintsOverlap,
  checkPlacement,
  penetrationDepth,
  layoutViolations,
  legalJoinPose,
  isLegalJoint,
  solveAutoLayout,
  stageZone,
  serpentineChainSnap,
  boxesOverlap,
  tableGeometry,
  shapeHintFor,
  M_PER_PX,
  DEFAULT_FLOOR_PLAN,
  JOIN_TOL_M,
  PART_TABLE_GAP_M,
  type EventTableRow,
  type TableType,
  type WorldPose,
  type OracleZone,
} from './seating';

// --- fixtures --------------------------------------------------------------

// A world pose at scale=1 (local geometry px == world px) for shape tests.
function pose(
  shape: WorldPose['shape'],
  capacity: number,
  x: number,
  y: number,
  rot = 0,
  id = 't',
  linkGroupId: string | null = null,
  scale = 1,
): WorldPose {
  return { tableId: id, shape, capacity, x, y, rot, scale, linkGroupId };
}

// Realistic to-scale world footprint, mirroring the editor's footprintPx: a
// table's box at the one scale (`M_PER_PX`, owner 5 Dec 2026) × pxPerMeter.
function footprintPx(t: EventTableRow, ppm: number): { w: number; h: number } {
  const geo = tableGeometry(shapeHintFor(t.table_type), t.capacity);
  const s = M_PER_PX * ppm;
  return { w: geo.box.w * s, h: geo.box.h * s };
}

let rowSeq = 0;
function row(
  table_type: TableType,
  capacity: number,
  opts: Partial<EventTableRow> = {},
): EventTableRow {
  rowSeq += 1;
  return {
    table_id: opts.table_id ?? `tbl_${rowSeq}`,
    public_id: `S89T-${rowSeq}`,
    event_id: 'evt',
    table_label: opts.table_label ?? `Table ${rowSeq}`,
    table_type,
    capacity,
    sort_order: opts.sort_order ?? rowSeq,
    x_pos: opts.x_pos ?? null,
    y_pos: opts.y_pos ?? null,
    rotation_deg: opts.rotation_deg ?? 0,
    link_group_id: opts.link_group_id ?? null,
    link_group_label: opts.link_group_label ?? null,
  };
}

// ===========================================================================
// SAT / rotation-aware OBB (verdict § 1 root cause 3 + § 8 test list)
// ===========================================================================

test('SAT: a 90°-rotated banquet is TALL — a neighbour above it (that the old unrotated AABB missed) now collides', () => {
  const box = tableGeometry('long_banquet', 10).box; // wide (w) × short (h)
  // Place the moving banquet BELOW the neighbour at a distance that clears the
  // unrotated box height (2×h/2 = box.h) but not the rotated tall footprint
  // (box.w/2 + box.h/2). box.h ≈ 168, box.w/2+box.h/2 ≈ 218 → y=190 sits between.
  const y = box.h + 22;
  const moving = pose('long_banquet', 10, 0, y, 90, 'mv');
  const neighbour = pose('long_banquet', 10, 0, 0, 0, 'nb');
  // Old, rotation-agnostic AABB used the UNROTATED box → sees a short table and
  // misses the vertical overlap.
  assert.equal(boxesOverlap(0, y, box, 0, 0, box), false, 'old AABB false-negative');
  // The oracle rotates the footprint → real overlap detected.
  assert.ok(
    footprintsOverlap(obbOf(moving), obbOf(neighbour), 0) > 0,
    'SAT catches the overlap the unrotated AABB missed',
  );
});

test('SAT: a 90°-rotated banquet is NARROW — a neighbour beside it no longer phantom-blocks', () => {
  const box = tableGeometry('long_banquet', 10).box;
  // Place a same-family neighbour just beyond the rotated (narrow) width but
  // within the old unrotated (wide) width.
  const gapX = box.h / 2 + box.w / 2 + 6; // rotated x-half (box.h/2) + neighbour x-half
  const moving = pose('long_banquet', 10, gapX, 0, 90, 'mv');
  const neighbour = pose('long_banquet', 10, 0, 0, 0, 'nb');
  assert.equal(boxesOverlap(gapX, 0, box, 0, 0, box), true, 'old AABB phantom-blocks');
  assert.equal(footprintsOverlap(obbOf(moving), obbOf(neighbour), 0), 0, 'SAT sees the real clearance');
});

test('SAT: two round tables whose chair rings interpenetrate collide; a box-width apart they clear', () => {
  const geo = tableGeometry('round', 10).box;
  const a = pose('round', 10, 0, 0, 0, 'a');
  const b = pose('round', 10, geo.w * 0.6, 0, 0, 'b');
  assert.ok(footprintsOverlap(obbOf(a), obbOf(b), 0) > 0);
  const far = pose('round', 10, geo.w + 4, 0, 0, 'b');
  assert.equal(footprintsOverlap(obbOf(a), obbOf(far), 0), 0);
});

test('footprintsOverlap: the gap widens the collision band (tight clearance)', () => {
  const geo = tableGeometry('round', 10).box;
  const a = pose('round', 10, 0, 0, 0, 'a');
  const b = pose('round', 10, geo.w + 6, 0, 0, 'b'); // 6px clear bodies
  assert.equal(footprintsOverlap(obbOf(a), obbOf(b), 0), 0, 'bodies clear');
  assert.ok(footprintsOverlap(obbOf(a), obbOf(b), 40) > 0, 'a 40px aisle is not satisfied');
});

// ===========================================================================
// Serpentine 3-OBB + legalJoinPose (verdict § 1 root cause 1 + § 8)
// ===========================================================================

test('serpentine 3-OBB: a lone wedge occupies its band but leaves the concave interior empty', () => {
  const w = pose('serpentine', 5, 500, 500, 0, 'w');
  const fp = obbOf(w);
  assert.equal(fp.parts.length, 3, 'three sub-OBBs decompose the arc');
  // A point deep in the concave interior (below the arc, toward the arc centre)
  // is NOT inside any sub-OBB — the win over a bounding box / convex hull.
  const interior = pose('round', 8, 500, 560, 0, 'probe', null, 0.02); // a tiny probe
  // The probe is a small circle placed in the concave pocket; assert it does not
  // hit the wedge body (would if we used the full AABB).
  const pocket = obbOf(interior);
  assert.equal(footprintsOverlap(fp, pocket, 0), 0, 'concave pocket is free');
});

test('legalJoinPose: a serpentine continuation is EXACT — snapped tips coincide, rotation on a legal angle', () => {
  const anchor = { shape: 'serpentine' as const, capacity: 5, x: 500, y: 500, rot: 0, scale: 1 };
  // Drop a wedge roughly one wedge to the right of the anchor.
  const mover = { shape: 'serpentine' as const, capacity: 5, x: 690, y: 500, rot: 0, scale: 1 };
  const cand = legalJoinPose(anchor, mover, 200);
  assert.ok(cand, 'a near-tip drop returns a legal join pose');
  const legalAngles = [104, -104, 256, 180].map((d) => ((d % 360) + 360) % 360);
  assert.ok(legalAngles.includes(((cand!.rot % 360) + 360) % 360), `rot ${cand!.rot} is a legal joint angle`);
});

test('legalJoinPose survives a save/load round-trip: a committed join re-validates within tolerance after float drift', () => {
  const anchor = { shape: 'serpentine' as const, capacity: 5, x: 400, y: 400, rot: 0, scale: 1 };
  const mover0 = { shape: 'serpentine' as const, capacity: 5, x: 580, y: 400, rot: 0, scale: 1 };
  const cand = legalJoinPose(anchor, mover0, 200)!;
  // Persist rounded (float drift), reload, and confirm still a legal joint.
  const saved = { ...mover0, x: Math.round(cand.x), y: Math.round(cand.y), rot: Math.round(cand.rot) };
  assert.ok(isLegalJoint(anchor, saved, /* pxPerMeter */ 40), 'round-tripped join still legal');
});

test('isLegalJoint: X-crossed tips (right distance, WRONG rotation) FAIL — the screenshot bug', () => {
  const anchor = { shape: 'serpentine' as const, capacity: 5, x: 400, y: 400, rot: 0, scale: 1 };
  const cand = legalJoinPose(anchor, { shape: 'serpentine' as const, capacity: 5, x: 580, y: 400, rot: 0, scale: 1 }, 200)!;
  // Sit at the legal join POSITION but crossed by 25° — tips near, angle wrong.
  const crossed = { shape: 'serpentine' as const, capacity: 5, x: cand.x, y: cand.y, rot: cand.rot + 25, scale: 1 };
  assert.equal(isLegalJoint(anchor, crossed, 40), false, 'wrong rotation is not a sanctioned join');
  // And a legal continuation at the exact candidate passes.
  const legal = { shape: 'serpentine' as const, capacity: 5, x: cand.x, y: cand.y, rot: cand.rot, scale: 1 };
  assert.equal(isLegalJoint(anchor, legal, 40), true);
});

test('isLegalJoint: a 180° S-bend is a legal join', () => {
  const anchor = { shape: 'serpentine' as const, capacity: 5, x: 400, y: 400, rot: 0, scale: 1 };
  // Probe positions all around the anchor; collect the rotations offered.
  const rots = new Set<number>();
  for (let deg = 0; deg < 360; deg += 15) {
    const probe = {
      shape: 'serpentine' as const,
      capacity: 5,
      x: anchor.x + 190 * Math.cos((deg * Math.PI) / 180),
      y: anchor.y + 190 * Math.sin((deg * Math.PI) / 180),
      rot: 0,
      scale: 1,
    };
    const cand = legalJoinPose(anchor, probe, 160);
    if (!cand) continue;
    rots.add(Math.round(((cand.rot % 360) + 360) % 360));
    const at = { ...probe, x: cand.x, y: cand.y, rot: cand.rot };
    assert.equal(isLegalJoint(anchor, at, 40), true);
  }
  assert.ok(rots.has(180), 'an S-bend (180°) join is offered');
});

test('checkPlacement: two serpentines at a legal joint are valid ADJACENCY — by geometry, no link needed', () => {
  const anchor = pose('serpentine', 5, 400, 400, 0, 'a'); // NO link group
  const cand = legalJoinPose(
    { shape: 'serpentine', capacity: 5, x: 400, y: 400, rot: 0, scale: 1 },
    { shape: 'serpentine', capacity: 5, x: 580, y: 400, rot: 0, scale: 1 },
    200,
  )!;
  const connected = pose('serpentine', 5, cand.x, cand.y, cand.rot, 'b'); // NO link group
  // Connection is positional, not a link: two independent serpentines snapped to
  // a legal joint pass the oracle with zero violations — pure geometry.
  const res = checkPlacement(connected, { others: [anchor], zones: [] }, { gapPx: 0 });
  assert.equal(res.valid, true, 'ends-touching at a legal joint = valid adjacency (no link_group_id)');
  // A serpentine merely SHOVED into the anchor mid-curve (not at a joint) collides.
  const shoved = pose('serpentine', 5, 470, 400, 0, 'b');
  assert.equal(
    checkPlacement(shoved, { others: [anchor], zones: [] }, { gapPx: 0 }).valid,
    false,
    'a non-joint overlap is a real collision',
  );
});

// ===========================================================================
// Round is standalone — non-connectable (owner 2026-07-16, supersedes the
// verdict's "round kiss"). Two rounds never form a joint; overlap always fails.
// ===========================================================================

test('round: NEVER offered a joint (no kiss); two overlapping rounds always collide', () => {
  const anchor = { shape: 'round' as const, capacity: 10, x: 500, y: 500, rot: 0, scale: 1 };
  for (const deg of [0, 37, 90, 210, 315]) {
    const rad = (deg * Math.PI) / 180;
    const mover = {
      shape: 'round' as const,
      capacity: 10,
      x: 500 + 300 * Math.cos(rad),
      y: 500 + 300 * Math.sin(rad),
      rot: 0,
      scale: 1,
    };
    assert.equal(legalJoinPose(anchor, mover, 400), null, `round is non-connectable at ${deg}°`);
  }
  // Two rounds shoved together → overlap violation, no exemption path.
  const stacked = pose('round', 10, 560, 500, 0, 'b');
  const res = checkPlacement(stacked, { others: [pose('round', 10, 500, 500, 0, 'a')], zones: [] }, { gapPx: 0 });
  assert.equal(res.valid, false);
  assert.equal(res.violations[0]!.kind, 'overlap');
});

// ===========================================================================
// checkPlacement grading + weld-ghost third-party refusal (verdict § 2/§ 3)
// ===========================================================================

test('checkPlacement grades violations: body overlap = "overlap", gap shortfall = "tight"', () => {
  const geo = tableGeometry('round', 10).box;
  const a = pose('round', 10, 0, 0, 0, 'a');
  // Bodies overlapping.
  const over = pose('round', 10, geo.w * 0.5, 0, 0, 'b');
  assert.equal(checkPlacement(over, { others: [a], zones: [] }, { gapPx: 20 }).violations[0]!.kind, 'overlap');
  // Bodies clear by 6px but a 40px aisle is asked → tight.
  const tight = pose('round', 10, geo.w + 6, 0, 0, 'b');
  const res = checkPlacement(tight, { others: [a], zones: [] }, { gapPx: 40 });
  assert.equal(res.violations[0]!.kind, 'tight');
  assert.equal(res.valid, false);
});

test('weld ghost is refused when the welded pose collides with a THIRD table', () => {
  const anchor = { shape: 'serpentine' as const, capacity: 5, x: 400, y: 400, rot: 0, scale: 1 };
  const cand = legalJoinPose(anchor, { shape: 'serpentine' as const, capacity: 5, x: 580, y: 400, rot: 0, scale: 1 }, 200)!;
  const weldPose = pose('serpentine', 5, cand.x, cand.y, cand.rot, 'mover', 'grp');
  const anchorPose = pose('serpentine', 5, 400, 400, 0, 'anchor', 'grp');
  // A third table sitting right where the weld would land.
  const third = pose('round', 12, cand.x, cand.y, 0, 'third');
  const res = checkPlacement(weldPose, { others: [anchorPose, third], zones: [] }, { gapPx: 20 });
  assert.equal(res.valid, false, 'no room at the weld → ghost refused');
});

test('checkPlacement: a table dropped on a dance-floor zone is an overlap violation', () => {
  const t = pose('round', 8, 500, 500, 0, 't');
  const zone: OracleZone = { id: 'dance', x: 500, y: 500, w: 200, h: 160 };
  const res = checkPlacement(t, { others: [], zones: [zone] }, { gapPx: 20 });
  assert.equal(res.valid, false);
  assert.equal(res.violations[0]!.zoneId, 'dance');
});

// ===========================================================================
// Monotone escape primitive (verdict § 4)
// ===========================================================================

test('penetrationDepth: an overlapping table can move OUT (depth decreases) but not DEEPER', () => {
  const geo = tableGeometry('round', 10).box;
  const world = { others: [pose('round', 10, 0, 0, 0, 'a')], zones: [] };
  const at = (dx: number) => penetrationDepth(pose('round', 10, dx, 0, 0, 'm'), world);
  const start = at(geo.w * 0.4); // overlapping
  assert.ok(start > 0, 'starts penetrating');
  assert.ok(at(geo.w * 0.5) < start, 'moving OUT reduces penetration (allowed)');
  assert.ok(at(geo.w * 0.3) > start, 'moving IN increases penetration (forbidden)');
  assert.equal(at(geo.w + 4), 0, 'fully clear → zero');
});

// ===========================================================================
// layoutViolations (verdict § 6 mount audit)
// ===========================================================================

test('layoutViolations: overlaps flagged; a GEOMETRIC joint is exempt (no link); rounds always collide', () => {
  const geo = tableGeometry('round', 10).box;
  const clean: WorldPose[] = [
    pose('round', 10, 0, 0, 0, 'a'),
    pose('round', 10, geo.w + 20, 0, 0, 'b'),
  ];
  assert.equal(layoutViolations(clean, [], 0).length, 0);
  const overlapping: WorldPose[] = [
    pose('round', 10, 0, 0, 0, 'a'),
    pose('round', 10, geo.w * 0.4, 0, 0, 'b'),
  ];
  assert.equal(layoutViolations(overlapping, [], 0).length, 2, 'both tables flagged');
  // Two overlapping rounds even sharing a legacy link_group_id STILL collide —
  // round is non-connectable, no exemption path.
  const bogusRounds: WorldPose[] = [
    pose('round', 10, 0, 0, 0, 'a', 'g'),
    pose('round', 10, geo.w * 0.4, 0, 0, 'b', 'g'),
  ];
  assert.equal(layoutViolations(bogusRounds, [], 0).length, 2, 'rounds never exempt, link or not');
  // Two INDEPENDENT serpentines snapped to a legal joint → exempt by GEOMETRY,
  // with NO link_group_id on either.
  const cand = legalJoinPose(
    { shape: 'serpentine', capacity: 5, x: 0, y: 0, rot: 0, scale: 1 },
    { shape: 'serpentine', capacity: 5, x: 180, y: 0, rot: 0, scale: 1 },
    260,
  )!;
  const connected: WorldPose[] = [
    pose('serpentine', 5, 0, 0, 0, 'a'),
    pose('serpentine', 5, cand.x, cand.y, cand.rot, 'b'),
  ];
  assert.equal(layoutViolations(connected, [], 0).length, 0, 'a clean geometric joint is exempt (no link)');
});

// ===========================================================================
// solveAutoLayout — verified metric solver (verdict § 5 + § 8 property test)
// ===========================================================================

const FLOOR = {
  ...DEFAULT_FLOOR_PLAN,
  stage_x: 50,
  stage_y: 6,
};

function solverFootprint(ppm: number) {
  return (t: EventTableRow) => footprintPx(t, ppm);
}

test('solveAutoLayout: the placed set is ALWAYS fully legal (no violations) and never double-books a coordinate', () => {
  const ppm = 16; // 50 m room / 800 px
  const rect = { width: 800, height: 600 };
  const tables: EventTableRow[] = [
    row('sweetheart_2', 2),
    ...Array.from({ length: 8 }, () => row('round_10', 10)),
    row('long_banquet_10', 10),
    row('family_head_14', 14),
  ];
  const res = solveAutoLayout({ tables, floorPlan: FLOOR, rect, footprintOf: solverFootprint(ppm), aisleM: 0.9, pxPerMeter: ppm });
  // Build poses from the placed set and assert zero violations.
  const poses: WorldPose[] = tables
    .filter((t) => res.placed[t.table_id])
    .map((t) => {
      const p = res.placed[t.table_id]!;
      const geo = tableGeometry(shapeHintFor(t.table_type), t.capacity);
      const f = footprintPx(t, ppm);
      return {
        tableId: t.table_id,
        shape: shapeHintFor(t.table_type),
        capacity: t.capacity,
        x: (p.x / 100) * rect.width,
        y: (p.y / 100) * rect.height,
        rot: t.rotation_deg ?? 0,
        scale: f.w / geo.box.w,
        linkGroupId: t.link_group_id ?? null,
      };
    });
  const gapPx = 0.9 * ppm;
  assert.equal(layoutViolations(poses, [], gapPx).length, 0, 'solver output is fully legal');
  // No two placed tables at identical coordinates (the deleted keep-stacking fallback).
  const coords = new Set<string>();
  for (const t of tables) {
    const p = res.placed[t.table_id];
    if (!p) continue;
    const key = `${p.x.toFixed(3)},${p.y.toFixed(3)}`;
    assert.equal(coords.has(key), false, 'no coordinate double-book');
    coords.add(key);
  }
  // Every table is either placed or in the unplaced tray — nothing vanishes.
  const accounted = new Set([...Object.keys(res.placed), ...res.unplaced]);
  for (const t of tables) assert.ok(accounted.has(t.table_id), `${t.table_id} accounted for`);
});

// 🪑 ONE solve (U14, 7 Dec): an overflow used to run the whole solver a second time at a 0.6 m "floor" for an
// `altPlacedAtFloor` count nothing read — and since the walkway opens at 0.1 m that floor was the WIDER gap.
test('solveAutoLayout: an impossible room returns the honest Unplaced tray — and only placed + unplaced', () => {
  const ppm = 40;
  const rect = { width: 400, height: 300 }; // tiny room
  const tables = Array.from({ length: 20 }, () => row('family_head_16', 16));
  const res = solveAutoLayout({ tables, floorPlan: FLOOR, rect, footprintOf: solverFootprint(ppm), aisleM: 1.5, pxPerMeter: ppm });
  assert.ok(res.unplaced.length > 0, 'overflow → Unplaced tray, not silent stacking');
  assert.equal(Object.keys(res.placed).length + res.unplaced.length, tables.length, 'every table placed or in the tray');
  assert.deepEqual(Object.keys(res).sort(), ['placed', 'unplaced'], 'the unread second-solve count came back');
});

test('solveAutoLayout: a link group is placed as ONE rigid unit — members keep their relative offsets', () => {
  const ppm = 16;
  const rect = { width: 800, height: 600 };
  const a = row('long_banquet_8', 8, { link_group_id: 'chain', x_pos: 40, y_pos: 50, table_id: 'A' });
  const b = row('long_banquet_8', 8, { link_group_id: 'chain', x_pos: 48, y_pos: 50, table_id: 'B' });
  const singles = Array.from({ length: 4 }, () => row('round_10', 10));
  const res = solveAutoLayout({ tables: [a, b, ...singles], floorPlan: FLOOR, rect, footprintOf: solverFootprint(ppm), aisleM: 0.9, pxPerMeter: ppm });
  if (res.placed['A'] && res.placed['B']) {
    // Relative x-offset preserved (rigid translate) within a small tolerance.
    const rel = res.placed['B']!.x - res.placed['A']!.x;
    assert.ok(Math.abs(rel - 8) < 0.5, `chain kept rigid (rel ${rel})`);
  } else {
    // If the unit didn't fit, BOTH members are unplaced (never split).
    const aUn = res.unplaced.includes('A');
    const bUn = res.unplaced.includes('B');
    assert.equal(aUn, bUn, 'a link group is never split across placed/unplaced');
  }
});

test('solveAutoLayout property: random rooms + table sets are always violation-free', () => {
  let seed = 1337;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const TYPES: TableType[] = ['round_8', 'round_10', 'round_12', 'long_banquet_8', 'family_head_12', 'sweetheart_2'];
  for (let iter = 0; iter < 12; iter++) {
    const ppm = 12 + Math.floor(rnd() * 30);
    const rect = { width: 600 + Math.floor(rnd() * 400), height: 400 + Math.floor(rnd() * 300) };
    const n = 4 + Math.floor(rnd() * 14);
    const tables = Array.from({ length: n }, () => row(TYPES[Math.floor(rnd() * TYPES.length)]!, 8 + Math.floor(rnd() * 6)));
    const aisleM = 0.6 + rnd() * 0.9;
    const res = solveAutoLayout({ tables, floorPlan: FLOOR, rect, footprintOf: solverFootprint(ppm), aisleM, pxPerMeter: ppm });
    const poses: WorldPose[] = tables
      .filter((t) => res.placed[t.table_id])
      .map((t) => {
        const p = res.placed[t.table_id]!;
        const geo = tableGeometry(shapeHintFor(t.table_type), t.capacity);
        const f = footprintPx(t, ppm);
        return {
          tableId: t.table_id,
          shape: shapeHintFor(t.table_type),
          capacity: t.capacity,
          x: (p.x / 100) * rect.width,
          y: (p.y / 100) * rect.height,
          rot: 0,
          scale: f.w / geo.box.w,
          linkGroupId: null,
        };
      });
    const v = layoutViolations(poses, [], aisleM * ppm);
    assert.equal(v.length, 0, `iter ${iter}: solver output must be violation-free (got ${v.length})`);
  }
});

// ===========================================================================
// Scale math (verdict § 3 / § 8) — the walkway width → px identities the editor uses
// ===========================================================================

test('scale math: 0.9 m walkway = 36 px in a 20 m/800 px room, ≈14 px in a 50 m room', () => {
  const ppm20 = 800 / 20; // 40 px/m
  assert.equal(0.9 * ppm20, 36);
  const ppm50 = 800 / 50; // 16 px/m
  assert.ok(Math.abs(0.9 * ppm50 - 14.4) < 1e-9);
  assert.ok(Math.abs(0.6 * ppm50 - 9.6) < 1e-9);
});

test('JOIN_TOL_M is the metric 5 cm floor (not the retired 18 px distance-only tolerance)', () => {
  assert.equal(JOIN_TOL_M, 0.05);
  // At 40 px/m that is a 2 px join tolerance — far tighter than the old 18 px.
  assert.ok(JOIN_TOL_M * 40 < 18);
});

// Sanity: the raw snap generators still behave (legalJoinPose delegates to them).
test('legalJoinPose delegates to the existing snap generators (no divergent math)', () => {
  const anchor = { shape: 'serpentine' as const, capacity: 5, x: 300, y: 300, rot: 0, scale: 1 };
  const drag = { x: 470, y: 300 };
  const direct = serpentineChainSnap(drag, [{ x: 300, y: 300, rot: 0, scale: 1 }], 200);
  const viaOracle = legalJoinPose(anchor, { ...anchor, x: drag.x, y: drag.y }, 200);
  assert.deepEqual(viaOracle, direct, 'oracle join == raw serpentine snap');
  // Round is standalone → the oracle never offers it a joint.
  assert.equal(
    legalJoinPose(
      { shape: 'round', capacity: 10, x: 300, y: 300, rot: 0, scale: 1 },
      { shape: 'round', capacity: 10, x: 470, y: 300, rot: 0, scale: 1 },
      400,
    ),
    null,
    'round is non-connectable',
  );
});

// ===========================================================================
// Sweetheart-on-stage — the SHARED oracle rule (owner 2026-07-16). Only a
// sweetheart table may sit on the stage platform; every other table over the
// stage is a violation. Enforced by checkPlacement identically for 2D + 3D.
// ===========================================================================

// A stage zone in world px, built by the shared helper both projections use.
// stage_x/y/w/h % → world px via the rect; centred at (100,50), 80×20.
const STAGE_RECT = { width: 200, height: 100 };
const STAGE_FP = { stage_x: 50, stage_y: 50, stage_w: 40, stage_h: 20 };
const STAGE_ZONE = stageZone(STAGE_FP, STAGE_RECT); // { x:100, y:50, w:80, h:20, sweetheartExempt:true }
const roundR = tableGeometry('round', 10).box.w / 2; // world-px radius at scale 1

test('stageZone: percent → world px + the sweetheart-exempt flag is set', () => {
  assert.equal(STAGE_ZONE.id, 'stage');
  assert.equal(STAGE_ZONE.x, 100);
  assert.equal(STAGE_ZONE.y, 50);
  assert.equal(STAGE_ZONE.w, 80);
  assert.equal(STAGE_ZONE.h, 20);
  assert.equal(STAGE_ZONE.sweetheartExempt, true);
});

test('stage rule: a sweetheart table on the stage is OK', () => {
  const sweet = pose('sweetheart', 2, 100, 50); // dead centre of the stage
  const res = checkPlacement(sweet, { others: [], zones: [STAGE_ZONE] }, { gapPx: 0 });
  assert.equal(res.valid, true, 'the couple’s table may sit on the stage');
  assert.equal(penetrationDepth(sweet, { others: [], zones: [STAGE_ZONE] }), 0, 'exempt → no penetration');
});

test('stage rule: a round table on the stage is a violation', () => {
  const round = pose('round', 10, 100, 50); // dead centre of the stage
  const res = checkPlacement(round, { others: [], zones: [STAGE_ZONE] }, { gapPx: 0 });
  assert.equal(res.valid, false, 'a non-sweetheart table on the stage is illegal');
  assert.ok(
    res.violations.some((v) => v.zoneId === 'stage' && v.kind === 'overlap'),
    'flagged as a stage overlap',
  );
});

test('stage rule: a round straddling the stage edge is a violation', () => {
  // Stage right edge = x 140. A round centred exactly on the edge half-hangs
  // over the platform → its footprint overlaps the stage rect.
  const straddle = pose('round', 10, 140, 50);
  const res = checkPlacement(straddle, { others: [], zones: [STAGE_ZONE] }, { gapPx: 0 });
  assert.equal(res.valid, false, 'a table crossing the stage edge is illegal');
  assert.ok(res.violations.some((v) => v.zoneId === 'stage'), 'the stage is the culprit');
});

test('stage rule: monotone-escape — a round sliding off the stage is allowed', () => {
  const world = { others: [], zones: [STAGE_ZONE] };
  const onStage = pose('round', 10, 100, 50);
  const clearOf = 140 + roundR + 20; // well past the right edge + radius
  const offStage = pose('round', 10, clearOf, 50);
  const depthOn = penetrationDepth(onStage, world);
  const depthOff = penetrationDepth(offStage, world);
  assert.ok(depthOn > 0, 'on the stage → penetrating');
  assert.equal(depthOff, 0, 'off the stage → clear');
  assert.ok(depthOff < depthOn, 'escape reduces penetration → the drag heal permits it');
  // A partial escape off the stage FRONT (downward, off the thin platform) still
  // overlaps but by LESS — a permitted monotone step toward freedom.
  const partial = pose('round', 10, 100, 50 + STAGE_ZONE.h); // one stage-height below centre
  assert.ok(penetrationDepth(partial, world) < depthOn, 'monotone: a step off the platform is non-worsening');
});

test('stage rule: a non-stage zone (no exempt flag) blocks a sweetheart too', () => {
  // Only the stage is sweetheart-exempt; a dance floor still blocks everyone.
  const dance: OracleZone = { id: 'dance', x: 100, y: 50, w: 80, h: 20 };
  const sweet = pose('sweetheart', 2, 100, 50);
  assert.equal(checkPlacement(sweet, { others: [], zones: [dance] }, { gapPx: 0 }).valid, false);
});

test('solveAutoLayout: non-sweetheart tables are kept OFF the stage (shared conditional obstacle)', () => {
  const ppm = 16;
  const rect = { width: 800, height: 600 };
  const tables: EventTableRow[] = [
    row('sweetheart_2', 2),
    ...Array.from({ length: 6 }, () => row('round_10', 10)),
  ];
  const res = solveAutoLayout({ tables, floorPlan: FLOOR, rect, footprintOf: solverFootprint(ppm), aisleM: 0.9, pxPerMeter: ppm });
  const stage = stageZone(FLOOR, rect);
  const poses: WorldPose[] = tables
    .filter((t) => res.placed[t.table_id])
    .map((t) => {
      const p = res.placed[t.table_id]!;
      const geo = tableGeometry(shapeHintFor(t.table_type), t.capacity);
      const f = footprintPx(t, ppm);
      return {
        tableId: t.table_id,
        shape: shapeHintFor(t.table_type),
        capacity: t.capacity,
        x: (p.x / 100) * rect.width,
        y: (p.y / 100) * rect.height,
        rot: t.rotation_deg ?? 0,
        scale: f.w / geo.box.w,
        linkGroupId: null,
      };
    });
  // Only the stage in the zone set → any flag is a non-sweetheart on the stage.
  const stageHits = layoutViolations(poses, [stage], 0);
  assert.equal(stageHits.length, 0, 'the solver seats nothing but a sweetheart on the stage');
});

// 🪑 A big hall is FILLED (54 × 18 m, 25 round tens at the 0.6 m walkway). Before: rows of 9 and only 19 placed — the
// natural slot sat exactly one walkway from its neighbour, float error read it "tight", every row's tables were nudged
// outward and the last ones fell off a centre band of 8–92 %. The six left over went to the editor's `nearestFree`,
// which could park them half over a wall.
test('solveAutoLayout: a 54 × 18 m hall takes all 25 round tens — full rows, every table legal and inside the walls', () => {
  const ppm = 20;
  const rect = { width: 1080, height: 360 }; // 54 m × 18 m
  const aisleM = 0.6;
  const floor = { ...DEFAULT_FLOOR_PLAN, venue_width_m: 54, venue_length_m: 18 };
  const tables = Array.from({ length: 25 }, () => row('round_10', 10));
  const res = solveAutoLayout({ tables, floorPlan: floor, rect, footprintOf: solverFootprint(ppm), aisleM, pxPerMeter: ppm });

  assert.deepEqual(res.unplaced, [], 'nothing left for the nearestFree fallback');
  assert.equal(Object.keys(res.placed).length, 25);

  const gapPx = aisleM * ppm;
  const poses: WorldPose[] = tables.map((t) => {
    const p = res.placed[t.table_id]!;
    const geo = tableGeometry(shapeHintFor(t.table_type), t.capacity);
    const f = footprintPx(t, ppm);
    return {
      tableId: t.table_id,
      shape: shapeHintFor(t.table_type),
      capacity: t.capacity,
      x: (p.x / 100) * rect.width,
      y: (p.y / 100) * rect.height,
      rot: 0,
      scale: f.w / geo.box.w,
      linkGroupId: null,
    };
  });
  // Every placement passes the oracle against every other table and the stage (a room part: 0.05 m, as a hand drop).
  const zones = [{ ...stageZone(floor, rect), gapPx: PART_TABLE_GAP_M * ppm }];
  for (const p of poses) {
    const verdict = checkPlacement(p, { others: poses, zones }, { gapPx });
    assert.equal(verdict.valid, true, `${p.tableId} at ${p.x.toFixed(1)},${p.y.toFixed(1)} breaks the oracle`);
  }
  // Every table keeps a walkway between its chairs and every wall.
  for (const t of tables) {
    const p = res.placed[t.table_id]!;
    const f = footprintPx(t, ppm);
    const x = (p.x / 100) * rect.width;
    const y = (p.y / 100) * rect.height;
    assert.ok(x - f.w / 2 >= gapPx - 1e-6 && x + f.w / 2 <= rect.width - gapPx + 1e-6, `${t.table_id} crosses a side wall`);
    assert.ok(y - f.h / 2 >= gapPx - 1e-6 && y + f.h / 2 <= rect.height - gapPx + 1e-6, `${t.table_id} crosses an end wall`);
  }
  // Full rows: a round ten is ~3.1 m across, so a 54 m row takes 14 — the first row is full, two rows hold all 25.
  const rows = new Map<string, number>();
  for (const p of Object.values(res.placed)) rows.set(p.y.toFixed(2), (rows.get(p.y.toFixed(2)) ?? 0) + 1);
  const counts = [...rows.entries()].sort((a, b) => Number(a[0]) - Number(b[0])).map(([, n]) => n);
  assert.deepEqual(counts, [14, 11], `rows front to back: ${counts.join(' · ')}`);

  // The room's real capacity: 60 tables fill four rows of up to 14 before any goes to the tray.
  const many = Array.from({ length: 60 }, () => row('round_10', 10));
  const big = solveAutoLayout({ tables: many, floorPlan: floor, rect, footprintOf: solverFootprint(ppm), aisleM, pxPerMeter: ppm });
  assert.ok(Object.keys(big.placed).length >= 52, `only ${Object.keys(big.placed).length} of 60 fit`);
  assert.equal(Object.keys(big.placed).length + big.unplaced.length, 60, 'every table placed or in the tray');

  // And at the 0.1 m walkway the editor starts with (6 Dec): all 25 again.
  const tight = solveAutoLayout({ tables: Array.from({ length: 25 }, () => row('round_10', 10)), floorPlan: floor, rect, footprintOf: solverFootprint(ppm), aisleM: 0.1, pxPerMeter: ppm });
  assert.equal(Object.keys(tight.placed).length, 25, 'all 25 at the 0.1 m walkway');
  assert.deepEqual(tight.unplaced, []);
});

/** Solve the way the editor does for a fresh run (nothing kept), then prove every placement is legal against every other
 *  table (the walkway), the stage, the dance floor when it is on and `extraZones` (each a room part: 0.05 m, the hand
 *  drop's `PART_TABLE_GAP_M`), and keeps one walkway from every wall at the table's own rotation. Returns the solver's
 *  result. */
function solveAndCheck(
  tables: EventTableRow[],
  floor: typeof DEFAULT_FLOOR_PLAN,
  rect: { width: number; height: number },
  ppm: number,
  aisleM: number,
  extraZones: OracleZone[] = [],
) {
  const res = solveAutoLayout({
    tables,
    floorPlan: floor,
    rect,
    footprintOf: solverFootprint(ppm),
    aisleM,
    pxPerMeter: ppm,
    booths: extraZones.map(({ x, y, w, h, round }) => ({ x, y, w, h, ...(round ? { round: true } : {}) })),
    keepPlaced: new Set<string>(),
  });
  const gapPx = aisleM * ppm;
  const poses: WorldPose[] = tables
    .filter((t) => res.placed[t.table_id])
    .map((t) => {
      const p = res.placed[t.table_id]!;
      const geo = tableGeometry(shapeHintFor(t.table_type), t.capacity);
      const f = footprintPx(t, ppm);
      return {
        tableId: t.table_id,
        shape: shapeHintFor(t.table_type),
        capacity: t.capacity,
        x: (p.x / 100) * rect.width,
        y: (p.y / 100) * rect.height,
        rot: t.rotation_deg ?? 0,
        scale: f.w / geo.box.w,
        linkGroupId: t.link_group_id ?? null,
      };
    });
  const parts: OracleZone[] = [stageZone(floor, rect), ...extraZones];
  if (floor.dance_enabled) {
    const pct = (v: number, of: number) => (v / 100) * of;
    parts.push({ id: 'dance', x: pct(floor.dance_x, rect.width), y: pct(floor.dance_y, rect.height), w: pct(floor.dance_w, rect.width), h: pct(floor.dance_h, rect.height) });
  }
  const zones = parts.map((z) => ({ ...z, gapPx: PART_TABLE_GAP_M * ppm }));
  for (const p of poses) {
    const verdict = checkPlacement(p, { others: poses, zones }, { gapPx });
    assert.equal(verdict.valid, true, `${p.tableId} at ${p.x.toFixed(1)},${p.y.toFixed(1)} breaks the oracle`);
    const t = tables.find((x) => x.table_id === p.tableId)!;
    const f = footprintPx(t, ppm);
    const turn = ((t.rotation_deg ?? 0) * Math.PI) / 180;
    const hx = (Math.abs(Math.cos(turn)) * f.w + Math.abs(Math.sin(turn)) * f.h) / 2;
    const hy = (Math.abs(Math.sin(turn)) * f.w + Math.abs(Math.cos(turn)) * f.h) / 2;
    assert.ok(p.x - hx >= gapPx - 1e-6 && p.x + hx <= rect.width - gapPx + 1e-6, `${p.tableId} crosses a side wall`);
    assert.ok(p.y - hy >= gapPx - 1e-6 && p.y + hy <= rect.height - gapPx + 1e-6, `${p.tableId} crosses an end wall`);
  }
  const placedIds = Object.keys(res.placed);
  assert.equal(placedIds.length + res.unplaced.length, tables.length, 'every table placed or in the tray, once');
  for (const id of res.unplaced) assert.equal(placedIds.includes(id), false, `${id} is both placed and in the tray`);
  return res;
}

// 🪑 NO TABLE HOLDS UP THE QUEUE. A table that misses its row waits for the next one at the HEAD of the queue, and every
// row starts with the head. So a table that can never stand anywhere used to head every row alone, fail, and come back,
// and nothing behind it was ever tried. It now goes straight to the Unplaced tray and the rest fill the room.
test('solveAutoLayout: a table wider or deeper than the room holds up no one — the tables behind it still fill the room', () => {
  const ppm = 20;
  // An 8 × 12 m hall. Three linked long banquets with no spot yet are laid single file (3 × 3.75 m = 11.25 m), wider
  // than the 7.8 m between the walls; six long banquets come after them, two to a row, and the hall holds three rows.
  // Before this guard: 0 of 9 placed. Spending even one row on the chain first would leave room for only 4 of the 6.
  const narrow = { ...DEFAULT_FLOOR_PLAN, venue_width_m: 8, venue_length_m: 12 };
  const chain = [0, 1, 2].map((i) => row('long_banquet_10', 10, { link_group_id: 'too-wide', sort_order: i }));
  const six = Array.from({ length: 6 }, (_, i) => row('long_banquet_10', 10, { sort_order: 10 + i }));
  const wide = solveAndCheck([...chain, ...six], narrow, { width: 8 * ppm, height: 12 * ppm }, ppm, 0.1);
  for (const t of six) assert.ok(wide.placed[t.table_id], `${t.table_label} is placed`);
  for (const t of chain) assert.ok(wide.unplaced.includes(t.table_id), `${t.table_label} (the too-wide chain) is in the tray`);

  // A 9 × 12 m hall with the stage on the left wall, so rows run away from it along the 9 m. A long banquet for 30
  // (9.35 m) heads the queue: deeper than the room. Before this guard its row's depth ran past the far wall, the rows
  // ended after one, and only 3 of the 8 banquets behind it were placed.
  const stageLeft = { ...DEFAULT_FLOOR_PLAN, venue_width_m: 9, venue_length_m: 12, stage_x: 5, stage_y: 50, stage_w: 6, stage_h: 30 };
  const thirty = row('long_banquet_10', 30, { sort_order: 0 });
  const eight = Array.from({ length: 8 }, (_, i) => row('long_banquet_10', 10, { sort_order: 1 + i }));
  const deep = solveAndCheck([thirty, ...eight], stageLeft, { width: 9 * ppm, height: 12 * ppm }, ppm, 0.1);
  for (const t of eight) assert.ok(deep.placed[t.table_id], `${t.table_label} is placed`);
  assert.deepEqual(deep.unplaced, [thirty.table_id], 'only the banquet for 30 goes to the tray');

  // "Wider than the room" is measured at the table's own rotation. A long banquet for 20 is 6.55 m long, more than the
  // 5.8 m between the walls of a 6 m hall, but turned 90° it runs down the hall and fits. Measured unrotated, all four
  // went to the tray untried (7 Dec review); now all four stand.
  const slim = { ...DEFAULT_FLOOR_PLAN, venue_width_m: 6, venue_length_m: 30 };
  const turned = Array.from({ length: 4 }, (_, i) => row('long_banquet_10', 20, { rotation_deg: 90, sort_order: i }));
  const lengthwise = solveAndCheck(turned, slim, { width: 6 * ppm, height: 30 * ppm }, ppm, 0.1);
  for (const t of turned) assert.ok(lengthwise.placed[t.table_id], `${t.table_label} (turned 90°) is placed`);

  // The same in an 8 × 30 m hall: a banquet for 30 (9.35 m) turned 90° stands with the four round tens behind it.
  const hall8 = { ...DEFAULT_FLOOR_PLAN, venue_width_m: 8, venue_length_m: 30 };
  const longTurned = row('long_banquet_10', 30, { rotation_deg: 90, sort_order: 0 });
  const four = Array.from({ length: 4 }, (_, i) => row('round_10', 10, { sort_order: 1 + i }));
  const withLong = solveAndCheck([longTurned, ...four], hall8, { width: 8 * ppm, height: 30 * ppm }, ppm, 0.1);
  assert.deepEqual(withLong.unplaced, [], 'the turned banquet for 30 and all four round tens are placed');

  // And the rows measure a turned table as it stands. An 8 × 20 m hall with the stage on a side wall, so rows run along
  // the 8 m: a banquet for 30 turned 90° lies along the 20 m. Measured unrotated it was 9.35 m deep, the row it joined
  // ran past the far wall and ended the rows: the round eights sharing that row were lost and only 6 of 10 placed.
  const side = { ...DEFAULT_FLOOR_PLAN, venue_width_m: 8, venue_length_m: 20, stage_x: 5, stage_y: 50, stage_w: 6, stage_h: 30 };
  const thirtyTurned = row('long_banquet_10', 30, { rotation_deg: 90, sort_order: 0 });
  const ten = Array.from({ length: 10 }, (_, i) => row('round_8', 8, { sort_order: 1 + i }));
  const sideways = solveAndCheck([thirtyTurned, ...ten], side, { width: 8 * ppm, height: 20 * ppm }, ppm, 0.1);
  for (const t of ten) assert.ok(sideways.placed[t.table_id], `${t.table_label} is placed`);
});

// A table that fits between the walls but misses its row waits for the next one only while some spot further back is
// still free for it. Tables are only ever added during a run, so a table with no free spot left never gets one: it goes
// to the tray after the row it missed instead of taking every row after it.
test('solveAutoLayout: a table with no free spot left goes to the tray after one row — it never takes every row', () => {
  const ppm = 20;
  const floor = { ...DEFAULT_FLOOR_PLAN, venue_width_m: 10, venue_length_m: 30 };
  const rect = { width: 10 * ppm, height: 30 * ppm };
  const rounds = (n: number) => Array.from({ length: n }, (_, i) => row('round_10', 10, { sort_order: 10 + i }));

  // A 1 m run of booths down the middle of a 10 × 30 m hall. Three linked round tens (9.3 m) fit between the walls but
  // never beside the booths, anywhere down the hall, and are too wide to share a row. Waiting without end they took
  // every row alone and placed 0 of 15; now they go to the tray after their first row and all 12 round tens are placed.
  const spine1: OracleZone = { id: 'spine', x: 5 * ppm, y: 15 * ppm, w: 1 * ppm, h: 30 * ppm };
  const trio = [0, 1, 2].map((i) => row('round_10', 10, { link_group_id: 'trio', sort_order: i }));
  const twelve = rounds(12);
  const alone = solveAndCheck([...trio, ...twelve], floor, rect, ppm, 0.1, [spine1]);
  for (const t of twelve) assert.ok(alone.placed[t.table_id], `${t.table_label} is placed`);
  for (const t of trio) assert.ok(alone.unplaced.includes(t.table_id), `${t.table_label} (the trio) is in the tray`);

  // A 2 m run leaves 4 m a side. Two family heads for 10 (4.03 m each) share a row but can never stand on either side.
  // Waiting without end, the pair filled every row together and placed 0 of 16; now they cost the one row they missed,
  // and at least 12 of the 14 round tens behind them are placed (14 with no family heads at all).
  const spine2: OracleZone = { id: 'spine', x: 5 * ppm, y: 15 * ppm, w: 2 * ppm, h: 30 * ppm };
  const heads = [0, 1].map((i) => row('family_head_14', 10, { sort_order: i }));
  const fourteen = rounds(14);
  const pair = solveAndCheck([...heads, ...fourteen], floor, rect, ppm, 0.1, [spine2]);
  for (const t of heads) assert.ok(pair.unplaced.includes(t.table_id), `${t.table_label} (a family head) is in the tray`);
  const roundsPlaced = fourteen.filter((t) => pair.placed[t.table_id]).length;
  assert.ok(roundsPlaced >= 12, `only ${roundsPlaced} of the 14 round tens were placed`);
  const control = solveAndCheck(rounds(14), floor, rect, ppm, 0.1, [spine2]);
  assert.equal(Object.keys(control.placed).length, 14, 'with no family heads all 14 round tens fit');
});

// 🪑 A table that misses its row at the dance floor WAITS IT OUT. The default floor is 18 % of the hall deep, which in a
// long hall is several rows, and the back of the hall behind it is free. A one-row limit on waiting (7 Dec) sent these
// tables to the Unplaced tray and left the back rows empty; there is no row limit, only "is a spot still free".
test('solveAutoLayout: tables that meet the dance floor wait it out — the back of a long hall still fills', () => {
  const ppm = 20;
  const dance = (w: number, d: number) => ({ ...DEFAULT_FLOOR_PLAN, venue_width_m: w, venue_length_m: d, dance_enabled: true });
  const banquets = (n: number, capacity: number) => Array.from({ length: n }, () => row('long_banquet_10', capacity));

  // An 8 × 40 m hall, 16 long banquets for 10, two to a row: all 16 (12 with a one-row limit).
  const tens = banquets(16, 10);
  const a = solveAndCheck(tens, dance(8, 40), { width: 8 * ppm, height: 40 * ppm }, ppm, 0.1);
  assert.equal(Object.keys(a.placed).length, 16, `only ${Object.keys(a.placed).length} of 16 long banquets for 10 placed`);

  // The same hall, 8 long banquets for 20, one to a row: all 8 (5 with a one-row limit).
  const twenties = banquets(8, 20);
  const b = solveAndCheck(twenties, dance(8, 40), { width: 8 * ppm, height: 40 * ppm }, ppm, 0.1);
  assert.equal(Object.keys(b.placed).length, 8, `only ${Object.keys(b.placed).length} of 8 long banquets for 20 placed`);

  // A 16 × 30 m hall, 8 long banquets for 20: all 8 (6 with a one-row limit).
  const wider = banquets(8, 20);
  const c = solveAndCheck(wider, dance(16, 30), { width: 16 * ppm, height: 30 * ppm }, ppm, 0.1);
  assert.equal(Object.keys(c.placed).length, 8, `only ${Object.keys(c.placed).length} of 8 long banquets for 20 placed`);
});

// 🪑 Owner, 6 Dec 2026: "for room, no gaps are needed from wall and other room. but for room elements to table there is
// 0.05m gap". A part carries its own table gap (`OracleZone.gapPx`); two parts keep `partsGapPx`.
test('a room part keeps its own gap from a table, not the walkway', async () => {
  const { zoneDropViolation } = await import('./seating');
  const t = pose('round', 10, 500, 500, 0, 'a');
  const r = obbOf(t).bc.r;
  // A booth whose left edge sits 10 px off the table's disc edge (on the x axis).
  const booth = (gapPx?: number): OracleZone => ({ id: 'booth0', x: 500 + r + 10 + 20, y: 500, w: 40, h: 40, ...(gapPx !== undefined ? { gapPx } : {}) });
  // Walkway 40 px, no part gap → too close (the old 0.6 m refusal).
  assert.equal(checkPlacement(t, { others: [], zones: [booth()] }, { gapPx: 40 }).valid, false);
  // Part gap 5 px → clear, though the walkway between tables is 40 px.
  assert.equal(checkPlacement(t, { others: [], zones: [booth(5)] }, { gapPx: 40 }).valid, true);
  // Part gap 15 px → too close again.
  assert.equal(checkPlacement(t, { others: [], zones: [booth(15)] }, { gapPx: 40 }).valid, false);
  // The same rule from the part's side: a dropped part keeps ITS gap from the table.
  assert.equal(zoneDropViolation(booth(5), [t], [], { gapPx: 40 }), null);
  assert.equal(zoneDropViolation(booth(15), [t], [], { gapPx: 40 })?.kind, 'tight');
});

test('two room parts may stand side by side when partsGapPx is 0', async () => {
  const { zoneDropViolation } = await import('./seating');
  const a: OracleZone = { id: 'stage', x: 100, y: 100, w: 100, h: 40, gapPx: 5 };
  const b: OracleZone = { id: 'booth0', x: 100 + 50 + 20 + 1, y: 100, w: 40, h: 40, gapPx: 5 }; // 1 px apart
  assert.equal(zoneDropViolation(a, [], [b], { gapPx: 40, partsGapPx: 0 }), null);
  assert.equal(zoneDropViolation(a, [], [b], { gapPx: 40 })?.kind, 'tight', 'without partsGapPx, the walkway still applies');
  const over: OracleZone = { ...b, x: 100 + 50 + 20 - 5 };
  assert.equal(zoneDropViolation(a, [], [over], { gapPx: 40, partsGapPx: 0 })?.kind, 'overlap', 'touching is fine, overlapping is not');
});

// 🪑 AUTO ARRANGE KEEPS A HAND DROP'S GAP FROM A PART (U14, 7 Dec). Owner, 6 Dec 2026: *"for room elements to table there
// is 0.05m gap"*. The editor's drop check stamps `PART_TABLE_GAP_M` on every part; Auto arrange kept the WALKWAY from
// them instead, so with the gap between chairs at 0.9 m it kept 0.9 m from the stage and every booth and said tables
// "couldn't fit" where the couple could drop them by hand.
const nearestPartM = (res: ReturnType<typeof solveAutoLayout>, tables: EventTableRow[], rect: { width: number; height: number }, ppm: number, zone: OracleZone) => {
  let best = Infinity;
  for (const t of tables) {
    const p = res.placed[t.table_id];
    if (!p) continue;
    const geo = tableGeometry(shapeHintFor(t.table_type), t.capacity);
    const f = footprintPx(t, ppm);
    const pose: WorldPose = { tableId: t.table_id, shape: shapeHintFor(t.table_type), capacity: t.capacity, x: (p.x / 100) * rect.width, y: (p.y / 100) * rect.height, rot: t.rotation_deg ?? 0, scale: f.w / geo.box.w, linkGroupId: null };
    // The largest gap the part could ask for and still find this table clear (bisection on the oracle itself).
    let lo = 0;
    let hi = 5 * ppm;
    if (!checkPlacement(pose, { others: [], zones: [{ ...zone, gapPx: 0 }] }, { gapPx: 0 }).valid) return -1;
    for (let k = 0; k < 40; k++) {
      const mid = (lo + hi) / 2;
      if (checkPlacement(pose, { others: [], zones: [{ ...zone, gapPx: mid }] }, { gapPx: 0 }).valid) lo = mid;
      else hi = mid;
    }
    best = Math.min(best, lo / ppm);
  }
  return best;
};
const rowsOf = (res: ReturnType<typeof solveAutoLayout>) => {
  const rows = new Map<string, number>();
  for (const p of Object.values(res.placed)) rows.set(p.y.toFixed(2), (rows.get(p.y.toFixed(2)) ?? 0) + 1);
  return [...rows.entries()].sort((a, b) => Number(a[0]) - Number(b[0])).map(([, n]) => n);
};

test('Auto arrange keeps 0.05 m from a booth, not the walkway — a row between two wall booths holds what a hand drop holds', () => {
  const ppm = 20;
  // A 14 × 20 m hall, a 1 m deep booth down each side wall, the gap between chairs at 0.9 m. Three round tens across
  // take 3 × 3.11 + 2 × 0.9 = 11.12 m: with 0.05 m from each booth that needs 13.2 m, with the walkway 14.9 m.
  const floor = { ...DEFAULT_FLOOR_PLAN, venue_width_m: 14, venue_length_m: 20 };
  const rect = { width: 14 * ppm, height: 20 * ppm };
  const left: OracleZone = { id: 'booth-left', x: 0.5 * ppm, y: 10 * ppm, w: 1 * ppm, h: 20 * ppm };
  const right: OracleZone = { id: 'booth-right', x: 13.5 * ppm, y: 10 * ppm, w: 1 * ppm, h: 20 * ppm };
  const tables = Array.from({ length: 12 }, () => row('round_10', 10));
  const res = solveAndCheck(tables, floor, rect, ppm, 0.9, [left, right]);
  assert.equal(Object.keys(res.placed).length, 12, `only ${Object.keys(res.placed).length} of 12 placed`);
  assert.deepEqual(rowsOf(res), [3, 3, 3, 3], 'every row holds three, as a hand drop allows');
  // Closer to a booth than the walkway, never closer than the part gap.
  const near = Math.min(nearestPartM(res, tables, rect, ppm, left), nearestPartM(res, tables, rect, ppm, right));
  assert.ok(near >= PART_TABLE_GAP_M - 1e-6 && near < 0.9, `nearest table ${near.toFixed(3)} m from a booth`);
});

test('Auto arrange stands the first row 0.05 m from the stage, not the walkway plus the service allowance', () => {
  const ppm = 20;
  const floor = { ...DEFAULT_FLOOR_PLAN, venue_width_m: 20, venue_length_m: 20 };
  const rect = { width: 20 * ppm, height: 20 * ppm };
  const tables = Array.from({ length: 4 }, () => row('round_10', 10));
  const res = solveAndCheck(tables, floor, rect, ppm, 0.9);
  assert.deepEqual(rowsOf(res), [4], 'one row of four');
  const stage = stageZone(floor, rect);
  const near = nearestPartM(res, tables, rect, ppm, stage);
  // 0.05 m and the solver's 1 mm of float slack; it was 1.2 m (0.9 m walkway + 0.3 m service allowance).
  assert.ok(near >= PART_TABLE_GAP_M - 1e-6 && near <= PART_TABLE_GAP_M + 0.002, `first row ${near.toFixed(3)} m from the stage`);
  // Every later row still keeps the walkway plus the service allowance from the row before it.
  const many = Array.from({ length: 8 }, () => row('round_10', 10));
  const two = solveAndCheck(many, floor, rect, ppm, 0.9);
  const ys = [...new Set(Object.values(two.placed).map((p) => p.y.toFixed(3)))].map(Number).sort((a, b) => a - b);
  assert.ok(ys.length >= 2, 'two rows');
  const rowGapM = ((ys[1]! - ys[0]!) / 100) * 20 - footprintPx(many[0]!, ppm).h / ppm;
  assert.ok(Math.abs(rowGapM - 1.2) < 0.005, `rows ${rowGapM.toFixed(3)} m apart, not the walkway + 0.3 m`);
});

test('Auto arrange is told a Round booth is a circle — its box corners stay free, as a hand drop sees them', () => {
  const ppm = 20;
  const floor = { ...DEFAULT_FLOOR_PLAN, venue_width_m: 14, venue_length_m: 20 };
  const rect = { width: 14 * ppm, height: 20 * ppm };
  const three = () => Array.from({ length: 3 }, () => row('round_10', 10));
  // Where the first row of three stands with nothing beside it.
  const bare = three();
  const free = solveAndCheck(bare, floor, rect, ppm, 0.9);
  const yRow = Object.values(free.placed)[0]!.y;
  // A 2 m booth flush on each side wall, 1.75 m behind the row: its CIRCLE clears the outer tables by 0.05 m, its box's
  // corner does not.
  const booth = (x: number, round: boolean): OracleZone => ({ id: `booth-${x}`, x: x * ppm, y: (yRow / 100) * rect.height + 1.75 * ppm, w: 2 * ppm, h: 2 * ppm, ...(round ? { round: true } : {}) });
  const roundRes = solveAndCheck(three(), floor, rect, ppm, 0.9, [booth(1, true), booth(13, true)]);
  assert.equal(rowsOf(roundRes)[0], 3, 'round booths: the first row holds three');
  const squareRes = solveAndCheck(three(), floor, rect, ppm, 0.9, [booth(1, false), booth(13, false)]);
  assert.ok((rowsOf(squareRes)[0] ?? 0) < 3, 'the same booths square-cornered take the outer two spots');
});
