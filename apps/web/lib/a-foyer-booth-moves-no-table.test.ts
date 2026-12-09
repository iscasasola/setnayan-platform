/**
 * 🧊 ON THE GUEST'S MAP IN THE ROOM'S REAL SHAPE, A BOOTH IN THE FOYER MOVES NO TABLE (seat-plan audit 7 Dec 2026, U11 a).
 *
 * The map (`app/_components/wayfinding-map.tsx`) fitted everything it drew into its box — tables, booths, the entrance,
 * the walk. In the room's real shape (owner, 4 Dec: "Your seat, 2D and 3D" — the 3D room grows out of this exact map)
 * the box is the HALL, and the stage is drawn where it stands. A booked booth in the foyer below the hall (y 120) made
 * the fit shrink and shift every table while the stage stayed put: Table 1 was no longer under the stage it stands
 * under, on /find-seat and on the hub's "Your table" alike, and the map no longer matched the room it grows into.
 *
 * What fails here if it comes back:
 *   1. a foyer booth moves a table (or the stage) in the room's shape, and the foyer booth is drawn at all;
 *   2. a table saved outside the hall still shows — and the stage moves WITH the tables, never apart from them;
 *   3. the plain 4:3 map (every other caller) still fits its booths in, exactly as before.
 *
 * SABOTAGE (seen RED, then restored): `mapFitPoints(booths, …)` — the booths back in the room's fit — fails 1.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { inHall, mapFitPoints } from '@/app/_components/wayfinding-map';
import { fitFloorTransform } from '@/lib/seating';

(globalThis as unknown as { React: unknown }).React = React;

const table = (table_id: string, table_label: string, x: number, y: number) =>
  ({ table_id, table_label, table_type: 'round_10', capacity: 10, x_pos: x, y_pos: y, link_group_id: null, link_group_label: null }) as never;
const ROOM = { w: 42.93, d: 14.7, stage: { xPct: 50, yPct: 16, wPct: 20, hPct: 24 } };
const ENTRANCE = { x: 50, y: 96 };
const FOYER_BOOTH = { id: 'b-foyer', label: 'Tipsy Fella', x: 70, y: 120 };
const HALL_BOOTH = { id: 'b-hall', label: 'Patiktok', x: 6, y: 50 };

async function render(props: Record<string, unknown>): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { WayfindingMap } = await import('../app/_components/wayfinding-map');
  return renderToStaticMarkup(React.createElement(WayfindingMap, props as never));
}
/** Where each table's marker is drawn: `left:…%;top:…%` on its own box (then, in the room's shape, its size to scale). */
const tableSpots = (html: string) => [...html.matchAll(/-translate-y-1\/2 z-(?:0|20)" style="left:([\d.-]+)%;top:([\d.-]+)%(?:;width:[\d.]+%;height:[\d.]+%)?"/g)].map((m) => [Number(m[1]), Number(m[2])]);
const stageStyle = (html: string) => /data-your-seat-stage=""[^>]*style="([^"]*)"/.exec(html)?.[1] ?? null;

test('1 · in the room’s shape a foyer booth moves no table and no stage — and is left off the hall’s map', async () => {
  const tables = [table('t1', 'Table 1', 30, 40), table('t2', 'Table 2', 70, 60)];
  const base = { tables, entrance: ENTRANCE, targetTableId: 't1', look: 'theme', room: ROOM };
  const without = await render({ ...base, booths: [HALL_BOOTH] });
  const withFoyer = await render({ ...base, booths: [HALL_BOOTH, FOYER_BOOTH] });
  assert.deepEqual(tableSpots(withFoyer), [[30, 40], [70, 60]], 'a booth in the foyer moved the tables off their spots in the hall');
  assert.deepEqual(tableSpots(withFoyer), tableSpots(without), 'the tables are not where they are without the foyer booth');
  assert.equal(stageStyle(withFoyer), 'left:40%;top:4%;width:20%;height:24%', 'the stage is not where it stands');
  assert.ok(withFoyer.includes('data-way-booth="b-hall"'), 'the booth inside the hall is gone');
  assert.ok(!withFoyer.includes('data-way-booth="b-foyer"'), 'a booth beyond the hall’s wall is drawn on the hall’s map');
  // The rule itself, pure: the room's fit never reads a booth.
  const fit = fitFloorTransform(mapFitPoints(null, [{ x: 30, y: 40 }], ENTRANCE, null));
  assert.deepEqual(fit(30, 40), { x: 30, y: 40 }, 'the room’s fit is not the identity for tables that stand in the hall');
  assert.equal(inHall({ x: 70, y: 120 }), false);
  assert.equal(inHall({ x: 101, y: 50 }), true, 'a booth against a wall is pushed off the map');
});

test('2 · a table saved outside the hall still shows, and the stage moves with the tables', async () => {
  const tables = [table('t1', 'Table 1', 30, 40), table('t9', 'Table 9', 50, 140)];
  const html = await render({ tables, entrance: ENTRANCE, targetTableId: 't9', look: 'theme', room: ROOM, booths: [] });
  const spots = tableSpots(html);
  assert.equal(spots.length, 2);
  for (const [x, y] of spots) assert.ok(x! >= 0 && x! <= 100 && y! >= 0 && y! <= 100, `a table is drawn off the map at ${x}%, ${y}%`);
  // The stage went through the same transform as Table 1: its centre keeps its offset from Table 1, scaled.
  const m = /left:([\d.-]+)%;top:([\d.-]+)%;width:([\d.-]+)%;height:([\d.-]+)%/.exec(stageStyle(html) ?? '');
  assert.ok(m, 'the stage is not drawn');
  const [left, top, w, h] = m!.slice(1).map(Number) as [number, number, number, number];
  const fit = fitFloorTransform(mapFitPoints(null, [{ x: 30, y: 40 }, { x: 50, y: 140 }], ENTRANCE, [ENTRANCE]));
  const c = fit(50, 16);
  assert.ok(Math.abs(left + w / 2 - c.x) < 1e-6 && Math.abs(top + h / 2 - c.y) < 1e-6, 'the stage stayed put while the tables were fitted');
});

test('3 · the plain 4:3 map still fits its booths in, as every other caller has always had it', async () => {
  const tables = [table('t1', 'Table 1', 30, 40)];
  const html = await render({ tables, entrance: ENTRANCE, targetTableId: 't1', booths: [FOYER_BOOTH] });
  assert.ok(html.includes('data-way-booth="b-foyer"'), 'the 4:3 map dropped a booth it has always drawn');
  assert.notDeepEqual(tableSpots(html), [[30, 40]], 'the 4:3 map stopped fitting a spread layout into its box');
});
