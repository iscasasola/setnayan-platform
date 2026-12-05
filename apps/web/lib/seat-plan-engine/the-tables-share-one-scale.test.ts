/**
 * 📏 EVERY TABLE SHARES ONE SCALE WITH THE ROOM (owner 5 Dec 2026, *"is the consistency of the tables correct? they seem
 * not of the same proportion"*).
 *
 * The cause, measured: each table was stretched to a fixed footprint per type (`TABLE_FOOTPRINT_M`) over its drawn box,
 * so the scale changed with the type AND the seat count — one chair drew 0.39 m on a serpentine, 0.43 m on a Long
 * banquet 6, 0.50 m on a Round 10 and 1.49 m on a Family-head 16 made with 4; the banquet-6 top drew 1.45 × 0.38 m.
 * Now every reader draws at ONE scale from the one chair, `M_PER_PX = CHAIR_BOX_M / CHAIR_PX`, and the 3D room reads the
 * same tops and the same chair spots. This file executes every reader at every type and every seat count.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CHAIR_BOX_M,
  CHAIR_M,
  CHAIR_PX,
  M_PER_PX,
  PLAN_TABLE_SHAPES,
  TABLE_TYPE_CATALOG,
  planFootprintM,
  planTableGeometry,
  rowFootprintM,
  rowGeometry,
  seatingBoxPct,
  shapeHintFor,
  tableFootprintM,
  tableGeometry,
  type TableType,
} from '@/lib/seat-plan-engine';
import { metricGeometry, metricPoseM } from '@/lib/seating';
import { chairLocalPositions, tableDims } from '@/lib/seating-3d';

const WEB = join(__dirname, '..', '..');
const read = (p: string) => readFileSync(join(WEB, p), 'utf8');
const close = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps;

/** Every seat count a table of this type can be set to. */
const capsOf = (type: TableType): number[] => {
  const shape = shapeHintFor(type);
  const max = shape === 'sweetheart' ? 2 : shape === 'serpentine' ? 6 : 16;
  return Array.from({ length: max }, (_, i) => i + 1);
};

test('1 · the one scale is the chair’s', () => {
  assert.ok(close(M_PER_PX, CHAIR_BOX_M / CHAIR_PX));
  assert.ok(close(M_PER_PX, 0.014), `M_PER_PX = ${M_PER_PX}`);
});

test('2 · at one zoom a chair is the same size on screen at every table type and every seat count', () => {
  const ppm = 98; // a 10 m room on an ~980 px canvas, the walk's zoom
  const chairOnScreen = new Set<string>();
  for (const { type } of TABLE_TYPE_CATALOG) {
    for (const capacity of capsOf(type)) {
      const row = { table_type: type, capacity };
      const geo = rowGeometry(row);
      // what the editor scales a table by: its real width over its drawn width (the old per-type stretch lived here)
      const editorScale = (rowFootprintM(row) * ppm) / geo.box.w;
      chairOnScreen.add((CHAIR_PX * editorScale).toFixed(6));
      assert.ok(close(rowFootprintM(row), tableFootprintM(type, capacity)), `${type} × ${capacity}: two footprints`);
      // the floor's own box, the oracle's pose and the 3D body read the same scale
      const room = { w: 10, d: 10 };
      const pct = seatingBoxPct(row, room);
      assert.ok(close((pct.w / 100) * room.w, geo.box.w * M_PER_PX), `${type} × ${capacity}: the floor box is another scale`);
      assert.ok(close((pct.h / 100) * room.d, geo.box.h * M_PER_PX), `${type} × ${capacity}: the floor box depth is another scale`);
      assert.equal(metricPoseM(row, 50, 50, room).scale, M_PER_PX, `${type} × ${capacity}: the oracle pose is another scale`);
      const mg = metricGeometry(type, capacity);
      const tg = tableGeometry(shapeHintFor(type), capacity);
      assert.ok(close(mg.box.w, tg.box.w * M_PER_PX), `${type} × ${capacity}: the 3D body is another scale`);
    }
  }
  assert.deepEqual([...chairOnScreen], [(CHAIR_BOX_M * ppm).toFixed(6)], 'a chair draws at more than one size');
  // a venue's own shapes (Spaces) draw at the same scale
  for (const { key: kind } of PLAN_TABLE_SHAPES) {
    for (const chairs of [2, 4, 8, 12]) {
      const t = { id: '', label: '', kind, chairs, x: null, y: null };
      assert.ok(close(planFootprintM(t) / planTableGeometry(t).box.w, M_PER_PX), `venue ${kind} × ${chairs}: another scale`);
    }
  }
});

test('3 · the editor, the print and the poster draw every table at the one scale — no per-type stretch is left', () => {
  const ed = read('app/dashboard/[eventId]/seating/_components/seating-editor.tsx');
  assert.doesNotMatch(ed, /TABLE_FOOTPRINT_M/);
  assert.doesNotMatch(ed, /rowFootprintM\(\w+\) \* (metricPpm|pxPerMeter)\) \/ geo\.box\.w/, 'the editor stretches a table to its own footprint again');
  assert.match(ed, /const roundScale = metricPpm \? M_PER_PX \* metricPpm : 1;/);
  assert.match(ed, /const pScale = pxPerMeter \? M_PER_PX \* pxPerMeter : 1;/, 'the shape preview draws at another scale');
  assert.match(read('lib/seating-pdf.ts'), /const mPerPx = M_PER_PX;/, 'the print draws at another scale');
  for (const p of ['lib/seat-plan-engine/geometry.ts', 'lib/seat-plan-engine/plan.ts', 'lib/seat-plan-engine/rows.ts', 'lib/seating.ts', 'lib/seating-3d.ts', 'lib/seating-pdf.ts']) {
    assert.doesNotMatch(read(p).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), /TABLE_FOOTPRINT_M|PLAN_M_PER_PX|metricScale\(/, `${p} reads a second scale`);
  }
});

test('4 · the tops come out at their real sizes, and a row of chairs fits its edge', () => {
  const top = (type: TableType, capacity: number) => {
    const hub = tableGeometry(shapeHintFor(type), capacity).hub;
    return { w: hub.w * M_PER_PX, d: hub.h * M_PER_PX };
  };
  const r10 = top('round_10', 10).w;
  assert.ok(r10 >= 1.3 && r10 <= 1.8, `a round of 10 is ${r10.toFixed(2)} m across`);
  const b6 = top('long_banquet_6', 6);
  assert.ok(b6.w >= 1.7 && b6.w <= 2.1, `a 6-seat banquet is ${b6.w.toFixed(2)} m long`);
  assert.ok(b6.d >= 0.7 && b6.d <= 0.8, `a banquet top is ${b6.d.toFixed(2)} m deep`);
  const fh = top('family_head_16', 16);
  assert.ok(fh.d >= 0.8 && fh.d <= 1.0, `a family-head top is ${fh.d.toFixed(2)} m deep`);
  const sw = top('sweetheart_2', 2);
  assert.ok(sw.d >= 0.55 && sw.w >= 1.0, `a sweetheart top is ${sw.w.toFixed(2)} × ${sw.d.toFixed(2)} m`);
  for (const type of ['long_banquet_6', 'long_banquet_8', 'long_banquet_10', 'family_head_12', 'family_head_14', 'family_head_16'] as const) {
    for (let n = 2; n <= 16; n++) {
      const perRow = Math.ceil(n / 2);
      assert.ok(perRow * CHAIR_M.seatW <= top(type, n).w + 1e-9, `${type} × ${n}: ${perRow} chairs do not fit a ${top(type, n).w.toFixed(2)} m edge`);
    }
  }
});

test('5 · 2D and 3D read the same top sizes and the same chair spots', () => {
  for (const { type } of TABLE_TYPE_CATALOG) {
    const shape = shapeHintFor(type);
    if (shape === 'serpentine') continue; // its band: below
    for (const capacity of capsOf(type)) {
      const g = tableGeometry(shape, capacity);
      const d3 = tableDims(shape, capacity);
      assert.ok(close(d3.w, g.hub.w * M_PER_PX), `${type} × ${capacity}: the 3D top is ${d3.w} m, the 2D top ${g.hub.w * M_PER_PX} m`);
      if (!d3.round) assert.ok(close(d3.d, g.hub.h * M_PER_PX), `${type} × ${capacity}: the 3D top depth differs`);
      const chairs = chairLocalPositions(shape, capacity);
      assert.equal(chairs.length, g.seats.length, `${type} × ${capacity}: another chair count in 3D`);
      chairs.forEach((c, i) => {
        assert.ok(close(c.x, g.seats[i]!.x * M_PER_PX) && close(c.z, g.seats[i]!.y * M_PER_PX), `${type} × ${capacity}: chair ${i} stands elsewhere in 3D`);
      });
    }
  }
  const band = metricGeometry('serpentine', 5).bandM!;
  assert.ok(close(band.ro, 120 * M_PER_PX) && close(band.ri, 80 * M_PER_PX), 'the 3D serpentine band is another scale');
  // 3D draws the plan's one chair
  const chairs3d = read('app/_components/plan3d/instanced-chairs.tsx');
  assert.match(chairs3d, /new THREE\.BoxGeometry\(CHAIR_M\.seatW, 0\.07, CHAIR_M\.seatD\)/, 'the 3D seat is another chair');
});
