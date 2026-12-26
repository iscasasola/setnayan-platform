/**
 * 🔒 THE GUEST'S 2D SEAT MAP IS DRAWN TO SCALE IN THE ROOM'S REAL SHAPE (owner, 8 Dec 2026, on the couple's preview of a
 * big event — "As Mara will see it", ≈ 30 tables in a 42.93 × 14.70 m ballroom: *"i think this is a wrong seat plan
 * guide."* The tables piled on each other in a 4:3 box, six serpentine pieces had no name, and the dotted path ran
 * straight through other tables).
 *
 *  1. Every map a guest or the couple sees of a seat is given the room's real shape (`room`) when the event has one.
 *  2. No two tables but the guest's own overlap on screen, phone to desktop, in a long hall of 30 tables.
 *  3. Names: every table wears its name, or only the guest's does — never a blank table among named ones; a joined
 *     set's pieces are drawn as one run.
 *  4. The walk from the entrance never crosses a table.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import type { EventTableRow } from '@/lib/seating';
import type { TableType } from '@/lib/seat-plan-engine/geometry';
import { shapeHintFor } from '@/lib/seat-plan-engine/geometry';
import { WAY_SCALE, wayRoutedPath, wayScale, waySetRuns, type WayScale } from '@/lib/wayfinding-room';

(globalThis as unknown as { React: unknown }).React = React;

const read = (rel: string) => stripComments(readFileSync(join(__dirname, '..', rel), 'utf8'));

type Row = [label: string, type: TableType, capacity: number, x: number, y: number];

/** A big event in a long hall: 30 tables, 43 × 15 m, two serpentine runs, Mara at "Table 8" front left. */
const HALL = { w: 43, d: 15, stage: { xPct: 50, yPct: 13, wPct: 18, hPct: 22 } };
const HALL_ROWS: Row[] = [
  ['Sweetheart', 'sweetheart_2', 2, 50, 16],
  ['Table 8', 'round_12', 12, 8, 22], ['Relatives', 'round_12', 12, 17, 22], ['Table 1', 'round_12', 12, 26, 22],
  ['Table 20', 'round_12', 12, 8, 48], ['Relatives 2', 'round_12', 12, 17, 48], ['Table 4', 'round_12', 12, 26, 48],
  ['Table 5', 'round_12', 12, 8, 74], ['Table 6', 'round_12', 12, 17, 74], ['Table 7', 'round_12', 12, 26, 74],
  ['Sponsors', 'round_12', 12, 74, 22], ['Ninongs', 'round_12', 12, 83, 22], ['Ninangs', 'round_12', 12, 92, 22],
  ['Table 12', 'round_12', 12, 74, 48], ['Table 13', 'round_12', 12, 83, 48], ['Table 14', 'round_12', 12, 92, 48],
  ['Table 15', 'round_12', 12, 74, 74], ['Table 16', 'round_12', 12, 83, 74], ['Table 17', 'round_12', 12, 92, 74],
  ['Table 18', 'round_10', 10, 42, 50], ['Table 19', 'round_10', 10, 58, 50], ['Table 21', 'round_10', 10, 42, 75],
  ['Table 22', 'round_10', 10, 58, 75], ['Table 23', 'round_10', 10, 50, 89],
  ['Friends', 'serpentine', 5, 34, 45], ['Friends', 'serpentine', 5, 34, 62], ['Friends', 'serpentine', 5, 34, 79],
  ['Officemates', 'serpentine', 5, 66, 45], ['Officemates', 'serpentine', 5, 66, 62], ['Officemates', 'serpentine', 5, 66, 79],
];

/** The owner's own test hall (positions only, 8 Dec 2026): 25 tables in 42.93 × 14.70 m, two serpentine runs of four. */
const OWNER = { w: 42.93, d: 14.7, stage: { xPct: 47.922, yPct: 16.667, wPct: 17.004, hPct: 25.17 } };
const OWNER_ROWS: Row[] = [
  ['A', 'round_12', 12, 90.2, 22], ['B', 'round_12', 12, 68.9, 26], ['C', 'round_12', 12, 68.1, 84.2], ['D', 'round_12', 12, 8.9, 22],
  ['E', 'round_12', 12, 74.8, 45], ['F', 'round_12', 12, 85.3, 84.2], ['G', 'round_12', 12, 8.9, 73.2], ['H', 'round_12', 12, 16.5, 34.8],
  ['I', 'round_12', 12, 80.6, 26], ['J', 'round_12', 12, 16.5, 60.4], ['K', 'round_12', 12, 86.4, 45], ['L', 'round_12', 12, 24.1, 47.6],
  ['M', 'round_12', 12, 76.7, 88.7], ['N', 'round_12', 12, 23.4, 76.1], ['O', 'round_12', 12, 8.9, 47.6], ['P', 'round_12', 12, 15.8, 88.8],
  ['S1', 'serpentine', 6, 41.8, 82.2], ['S1', 'serpentine', 5, 39, 68.9], ['S1', 'serpentine', 5, 39.2, 53.2], ['S1', 'serpentine', 4, 36.4, 39.9],
  ['S2', 'serpentine', 5, 62.7, 39.4], ['S2', 'serpentine', 5, 59.9, 52.8], ['S2', 'serpentine', 5, 60, 68.4], ['S2', 'serpentine', 5, 57.2, 81.8],
  ['Sweetheart', 'sweetheart_2', 2, 50, 20.4],
];

const rowsToTables = (rows: Row[]): EventTableRow[] =>
  rows.map(([label, type, capacity, x, y], i) => ({
    table_id: `t-${i}`,
    public_id: `S89T-TEST${String(i).padStart(6, '0')}`,
    event_id: 'e',
    table_label: label,
    table_type: type,
    capacity,
    sort_order: i,
    x_pos: x,
    y_pos: y,
  }));

const WIDTHS = [320, 340, 390, 600, 768, 1000, 1280];

function fit(tables: EventTableRow[], room: { w: number; d: number }, px: number, targetId: string): WayScale {
  return wayScale(
    tables.map((t) => ({ id: t.table_id, x: t.x_pos!, y: t.y_pos!, type: t.table_type, capacity: t.capacity })),
    room,
    px,
    targetId,
    (id) => tables.find((t) => t.table_id === id)!.table_label,
  );
}

/** Two drawn tables overlap: circles by their centres, anything else by its box (all in metres of the room). */
function overlap(a: EventTableRow, b: EventTableRow, s: WayScale, room: { w: number; d: number }): boolean {
  const box = (t: EventTableRow) => {
    const m = s.boxes.get(t.table_id)!;
    return { x: (t.x_pos! / 100) * room.w, z: (t.y_pos! / 100) * room.d, w: (m.w / 100) * room.w, d: (m.h / 100) * room.d };
  };
  const p = box(a);
  const q = box(b);
  if (shapeHintFor(a.table_type) === 'round' && shapeHintFor(b.table_type) === 'round') {
    return Math.hypot(p.x - q.x, p.z - q.z) < (p.w + q.w) / 2 - 1e-9;
  }
  return Math.abs(p.x - q.x) < (p.w + q.w) / 2 - 1e-9 && Math.abs(p.z - q.z) < (p.d + q.d) / 2 - 1e-9;
}

for (const [name, rows, room, targetLabel] of [
  ['the long hall (30 tables, 43 × 15 m)', HALL_ROWS, HALL, 'Table 8'],
  ["the owner's hall (25 tables, 42.93 × 14.70 m)", OWNER_ROWS, OWNER, 'D'],
] as const) {
  const tables = rowsToTables(rows as Row[]);
  const target = tables.find((t) => t.table_label === targetLabel)!;

  test(`2 · ${name}: no two tables but the guest's own overlap on the map, phone to desktop`, () => {
    if (name.startsWith('the long')) assert.equal(tables.length, 30);
    for (const px of WIDTHS) {
      const s = fit(tables, room, px, target.table_id);
      const others = tables.filter((t) => t !== target);
      for (let i = 0; i < others.length; i++) {
        for (let j = i + 1; j < others.length; j++) {
          const a = others[i]!;
          const b = others[j]!;
          if (a.table_label === b.table_label) continue; // the pieces of one joined set are one table
          assert.ok(!overlap(a, b, s, room), `at ${px} px, "${a.table_label}" lies on "${b.table_label}"`);
        }
      }
      assert.ok(s.boxes.get(target.table_id)!.px >= WAY_SCALE.targetPx - 1e-9, `at ${px} px, the guest's own table is smaller than a thumb`);
      // The guest's own table is never smaller than the tables around it.
      for (const t of others) assert.ok(s.boxes.get(target.table_id)!.px >= s.boxes.get(t.table_id)!.px * 0.999 || t.table_type !== target.table_type);
    }
  });

  test(`3 · ${name}: every table wears its name, or only the guest's does — one rule for the whole map`, () => {
    const phone = fit(tables, room, 340, target.table_id);
    assert.equal(phone.labels, false, 'on a phone the names are written into tables too small to hold them');
    for (const px of WIDTHS) {
      const s = fit(tables, room, px, target.table_id);
      const sizes = tables.filter((t) => t !== target).map((t) => s.boxes.get(t.table_id)!.px);
      // One factor for every table: the label rule is all-or-nothing by construction.
      assert.equal(s.labels, sizes.every((v) => v >= WAY_SCALE.labelPx), `at ${px} px the label rule is not one rule`);
    }
  });

  test(`4 · ${name}: the walk from the entrance never crosses another table`, () => {
    for (const entrance of [{ x: 96, y: 94 }, { x: 62, y: 98 }, { x: 4, y: 96 }]) {
      for (const px of [340, 390, 1280]) {
        const s = fit(tables, room, px, target.table_id);
        const path = wayRoutedPath(
          entrance,
          { id: target.table_id, x: target.x_pos!, y: target.y_pos! },
          tables.map((t) => ({ id: t.table_id, x: t.x_pos!, y: t.y_pos! })),
          s.boxes,
          room,
        );
        assert.deepEqual(path[0], entrance, 'the walk does not start at the entrance');
        assert.deepEqual(path[path.length - 1], { x: target.x_pos, y: target.y_pos }, 'the walk does not end at their table');
        for (let i = 1; i < path.length; i++) {
          const p = path[i - 1]!;
          const q = path[i]!;
          for (let k = 0; k <= 60; k++) {
            const x = p.x + ((q.x - p.x) * k) / 60;
            const y = p.y + ((q.y - p.y) * k) / 60;
            for (const t of tables) {
              if (t === target) continue;
              const b = s.boxes.get(t.table_id)!;
              const dx = (x - t.x_pos!) / (b.w / 2);
              const dy = (y - t.y_pos!) / (b.h / 2);
              // An ellipse inside the drawn box: the drawn table's body (a box's corner is drawn rounded).
              assert.ok(dx * dx + dy * dy >= 1, `at ${px} px from (${entrance.x}, ${entrance.y}) the walk crosses "${t.table_label}"`);
            }
          }
        }
      }
    }
  });
}

test('3 · a joined set is drawn as one run under its pieces, and named once', async () => {
  const tables = rowsToTables(HALL_ROWS);
  assert.deepEqual(waySetRuns(tables).map((r) => [r[0]!.table_label, r.length]), [['Friends', 3], ['Officemates', 3]]);
  const { WayfindingMap } = await import('../app/_components/wayfinding-map');
  const html = renderToStaticMarkup(
    React.createElement(WayfindingMap, { look: 'theme', tables, entrance: { x: 96, y: 94 }, targetTableId: 't-1', room: HALL }),
  );
  assert.match(html, /data-way-run="Friends"/);
  assert.match(html, /data-way-run="Officemates"/);
  // (Named once: `wayfindingNamedIds`, seat-plan-place-units.test.ts. On a phone's first paint no table but theirs is named.)
  assert.ok((html.match(/>Friends</g) ?? []).length <= 1, 'a joined set’s name is written more than once');
  // Drawn to scale: every table's box carries its size; on a phone (the first paint) only the guest's table is named.
  assert.equal((html.match(/data-way-table="[^"]+" class="[^"]*" style="left:[^"]*;width:[\d.]+%;height:[\d.]+%"/g) ?? []).length, 30, 'a table is still a fixed-size marker');
  assert.match(html, /data-way-names="your-table"/);
  assert.match(html, />Table 8</, 'the guest’s own table lost its name');
  assert.doesNotMatch(html, />Relatives 2</, 'a name is written into a table too small to hold it');
  // Without a room the map is its plain 4:3 picture, as before.
  const plain = renderToStaticMarkup(React.createElement(WayfindingMap, { tables, entrance: { x: 96, y: 94 }, targetTableId: 't-1' }));
  assert.doesNotMatch(plain, /data-way-names/);
  assert.match(plain, /aspect-\[4\/3\]/);
});

test('1 · every seat map a guest or the couple sees is given the room’s real shape', () => {
  const preview = read('app/dashboard/[eventId]/guests/_components/guest-seat-preview.tsx');
  assert.match(preview, /<WayfindingMap [^>]*room=\{p\.room \?\? undefined\}/, 'the guest card’s preview draws a long hall in a 4:3 box');
  assert.match(preview, /<GuestSeatMap [^>]*room=\{p\.room \?\? undefined\}/, 'the preview’s full screen draws a long hall in a 4:3 box');
  const action = read('app/dashboard/[eventId]/guests/seat-view-actions.ts');
  assert.match(action, /\.select\(SEAT_VIEW_AND_ROOM\)/, 'the preview does not read the room’s columns');
  assert.match(action, /room: roomShapeOf\(view\.data/, 'the preview does not hand the room on');
  const seat = read('app/[slug]/seat/page.tsx');
  assert.equal((seat.match(/<WayfindingMap [^>]*room=\{room \?\? undefined\} walk=\{1\} \/>/g) ?? []).length, 2, 'a seat pass map draws a long hall in a 4:3 box');
  assert.equal((seat.match(/readRoom\(admin, event\.event_id\)/g) ?? []).length, 2);
  assert.match(seat, /async function readRoom\([\s\S]{0,400}?readRoomShape\(admin, eventId\)/);
  assert.match(read('app/[slug]/find-seat/_components/name-search.tsx'), /<WayfindingMap [^>]*room=\{room \?\? undefined\}/, 'the name search’s found table draws a long hall in a 4:3 box');
  assert.match(read('app/[slug]/find-seat/page.tsx'), /<NameSearch[\s\S]{0,400}?room=\{roomShape\}/);
  assert.match(read('app/[slug]/find-seat/_components/your-seat-room.tsx'), /<GuestSeatMap [^>]*room=\{room \?\? undefined\}/);
  // The guest's own "Your seat" page: the 2D-only seat picture and the faint not-seated map (review of #8873).
  assert.equal(
    (read('app/[slug]/find-seat/_components/your-seat.tsx').match(/<GuestSeatMap [^>]*room=\{p\.roomShape \?\? undefined\}/g) ?? []).length,
    2,
    'the guest’s own seat page draws a long hall in a 4:3 box',
  );
  // One select for the room: the seat picture's own (lib/your-seat-grows-into-the-room.test.ts § 11 holds its columns).
  assert.match(read('lib/your-seat-picture.server.ts'), /export async function readRoomShape[\s\S]{0,300}?\.select\(SEAT_VIEW_AND_ROOM\)/);
});

test('the YOU pin never hangs past the map’s edge — their table by the front wall keeps its pin in view', async () => {
  const { youPinSide } = await import('../app/_components/wayfinding-map');
  // Table 8 at the front left of a 43 × 15 m hall: above is off the map, left is off the map.
  const side = youPinSide({ x: 8, y: 22 }, [{ x: 17, y: 22 }, { x: 8, y: 48 }], 43 / 15);
  assert.ok(side === 'right' || side === 'bottom', `the pin is drawn ${side}, past the map’s edge`);
  assert.equal(youPinSide({ x: 8, y: 22 }, [], 43 / 15), 'right');
});

test('one pair already overlapping in the saved plan never shrinks the other tables to nothing', () => {
  const room = { w: 40, d: 15 };
  const t = (id: string, x: number, y: number) => ({ id, x, y, type: 'round_10' as const, capacity: 10 });
  const tables = [t('a', 20, 20), t('b', 20, 20), t('c', 50, 50), t('d', 80, 80), t('me', 50, 20)];
  const s = wayScale(tables, room, 340, 'me', (id) => id);
  assert.ok(s.factor >= 1, `factor ${s.factor}: one stacked pair shrank the whole map`);
  assert.ok((s.boxes.get('c')?.px ?? 0) >= 4, 'an unrelated table vanished');
});
