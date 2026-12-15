/**
 * 🔒 A JOINED SET IS ONE TABLE EVERYWHERE IT IS LISTED, AND THE GUESTS' 3D VENUE WEARS THE SERPENTINE'S SIDE (seat plan
 * BUILD-PLAN § 4 row 5 · DECISION_LOG 2026-12-02 "THE SEAT PLAN IS ONE ROOM IN THREE STEPS", rulings 4–5 · 2026-12-03
 * "GO FOR THE SERPENTINE CHAIRS ON BOTH SIDES" · follow-ups to #8729).
 *
 * What fails here if somebody breaks it:
 *   · the place list ("Tables · N") lists a joined set of 2 or 3 tables as one row per piece — every row the same name —
 *     instead of ONE row with the set's name, everyone seated at it and its total seats (so N stops matching the
 *     header's "N tables");
 *   · the editor stops building the place list or "Seat at… ▾" from the units (a set offered once per piece);
 *   · the guests' map draws a set's name on every piece, or "you're at" says "Table 1 or Table 1";
 *   · the guests' 3D venue drops the serpentine's side: the scene loses `serpentineSides`, a both-sides serpentine there
 *     loses its inside chair per piece, or the page / the live refresh stop joining it in.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { groupTablesIntoUnits, effectiveCapacity, type EventTableRow } from './seating';
import { seatPlanPlaceRows, seatPlanPlaceUnits } from './seat-plan-details';
import { unitKindOf } from './seat-plan-engine/sets';
import { wayfindingNamedIds } from './indoor-blueprint';
import { chairLocalPositions, joinSerpentineSides, serpentineBand, venueSceneTable, type VenueSceneTable } from './seating-3d';
import { stripComments } from './strip-comments';

const row = (id: string, type: EventTableRow['table_type'], capacity: number, link: string | null): EventTableRow =>
  ({
    table_id: id,
    public_id: `S89T-${id}`,
    event_id: 'e',
    table_label: link ? 'Table 1' : 'Table 2',
    table_type: type,
    capacity,
    sort_order: 0,
    x_pos: 50,
    y_pos: 50,
    rotation_deg: 0,
    removed_seats: [],
    qr_token: null,
    qr_published_at: null,
    link_group_id: link,
    link_group_label: link ? 'Table 1' : null,
  }) as unknown as EventTableRow;

/** The editor's own call, on fixture rows: units → pieces → one row per unit. */
function placeTables(tables: EventTableRow[], seated: Record<string, number>) {
  return seatPlanPlaceUnits(
    groupTablesIntoUnits(tables).map((u) => ({
      serpentine: unitKindOf(u.members) === 'serpentine',
      pieces: u.members.map((t) => ({
        id: t.table_id,
        label: t.link_group_label ?? t.table_label,
        shape: 'Long banquet',
        seated: seated[t.table_id] ?? 0,
        seats: effectiveCapacity(t.capacity, t.removed_seats),
      })),
    })),
  );
}

const place = (tables: ReturnType<typeof placeTables>) =>
  seatPlanPlaceRows({ tables, dance: false, entrance: { enabled: false, walkThrough: false }, service: false, cocktail: { enabled: false, label: '' }, booths: [], signs: [] }).filter((r) => r.group === 'tables');

test('a joined set of 3 tables is ONE row: its name, everyone at it, its total seats (7·7·6 → 14/20)', () => {
  const set = [row('a', 'long_banquet_8', 7, 'g1'), row('b', 'long_banquet_8', 7, 'g1'), row('c', 'long_banquet_8', 6, 'g1')];
  const rows = place(placeTables([...set, row('r', 'round_10', 10, null)], { a: 7, b: 7, r: 6 }));
  assert.equal(rows.length, 2, 'the set and the round: "Tables · 2", the header\'s own count');
  assert.equal(rows[0]!.label, 'Table 1');
  assert.equal(rows[0]!.key, 'table:a', 'a tap picks the set by its first piece');
  assert.equal(rows[0]!.sub, '14/20 seats · 3 tables joined');
  assert.equal(rows.filter((r) => r.label === 'Table 1').length, 1, 'never "Table 1" three times');
});

test('a joined set of 2 tables is ONE row too, and a serpentine keeps its shape word', () => {
  const rows = place(placeTables([row('a', 'long_banquet_8', 8, 'g1'), row('b', 'long_banquet_8', 8, 'g1')], { a: 3, b: 5 }));
  assert.deepEqual(rows.map((r) => r.sub), ['8/16 seats · 2 tables joined']);
  const serp = seatPlanPlaceUnits([
    { serpentine: true, pieces: [{ id: 's1', label: 'Table 2', shape: 'Serpentine', seated: 5, seats: 5 }, { id: 's2', label: 'Table 2', shape: 'Serpentine', seated: 1, seats: 4 }] },
  ]);
  assert.deepEqual(serp, [{ id: 's1', label: 'Table 2', shape: 'Serpentine', seated: 6, seats: 9 }]);
});

test('the editor builds the place list and "Seat at… ▾" from the units, never per piece', () => {
  const src = stripComments(readFileSync(join(__dirname, '../app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8'));
  assert.match(src, /tables:\s*seatPlanPlaceUnits\(\s*displayUnits\.map\(/, 'the place list reads the units');
  assert.match(src, /seatAtChoices\(displayUnits\.map\(/, '"Seat at…" offers a set once');
  assert.doesNotMatch(src, /seatAtChoices\(tables\.map\(/);
  assert.match(src, /seatGuestAtUnit\(t, pickedId\)/, 'a row tapped with a guest picked seats them in the set');
});

test("the guests' map draws a set's name once — on the guest's own piece", () => {
  const pieces = [
    { table_id: 'a', table_label: 'Table 1' },
    { table_id: 'b', table_label: 'Table 1' },
    { table_id: 'c', table_label: 'Table 1' },
    { table_id: 'r', table_label: 'Table 2' },
  ];
  assert.deepEqual([...wayfindingNamedIds(pieces, null)].sort(), ['a', 'r']);
  assert.deepEqual([...wayfindingNamedIds(pieces, 'b')].sort(), ['b', 'r'], 'the guest at piece B sees the name there');
  const map = stripComments(readFileSync(join(__dirname, '../app/_components/wayfinding-map.tsx'), 'utf8'));
  assert.match(map, /label=\{named\.has\(table\.table_id\) \? table\.table_label : ''\}/);
  const found = stripComments(readFileSync(join(__dirname, '../app/[slug]/find-seat/_components/name-search.tsx'), 'utf8'));
  assert.match(found, /new Set\(matches\.map\(\(m\) => m\.table_label\)\)/, '"you\'re at" never says "Table 1 or Table 1"');
});

test("the guests' 3D scene carries the side, and a both-sides serpentine has an inside chair per piece", () => {
  const piece = (id: string): VenueSceneTable => ({ id, type: 'serpentine_5', capacity: 6, xPct: 40, yPct: 40, rotationDeg: 0, removedSeats: [], linkGroupId: 'g' });
  const round: VenueSceneTable = { id: 'R', type: 'round_10', capacity: 10, xPct: 70, yPct: 40, rotationDeg: 0, removedSeats: [] };
  const scene = joinSerpentineSides({ published: true, tables: [piece('P1'), piece('P2'), round] }, [
    { public_id: 'P1', serpentine_sides: 'both' },
    { public_id: 'P2', serpentine_sides: 'both' },
    { public_id: 'R', serpentine_sides: 'both' },
  ]);
  assert.deepEqual(scene.tables!.map((t) => t.serpentineSides), ['both', 'both', undefined], 'only serpentine pieces carry it');
  assert.deepEqual(Object.keys(scene.tables![2]!).sort(), Object.keys(round).sort(), 'nothing else reaches a guest');
  const { centre } = serpentineBand();
  for (const t of scene.tables!.slice(0, 2).map(venueSceneTable)) {
    assert.equal(t.serpentineSides, 'both');
    const seats = chairLocalPositions(t.shape, t.capacity, t.linkGroupId != null, t.serpentineSides);
    const radii = seats.map((s) => Math.hypot(s.x - centre.x, s.z - centre.z));
    const outer = Math.max(...radii);
    assert.equal(seats.length, 6);
    assert.equal(radii.filter((r) => r < outer - 0.5).length, 1, '5 outside + 1 inside a piece');
  }
  // An unmatched row keeps one side (the shipped look); an old cached payload reads one side.
  assert.equal(joinSerpentineSides({ tables: [piece('X')] }, []).tables![0]!.serpentineSides, 'one');
  assert.equal(venueSceneTable(piece('Y')).serpentineSides, 'one');

  const room = stripComments(readFileSync(join(__dirname, '../app/[slug]/venue/_components/guest-venue-3d.tsx'), 'utf8'));
  assert.match(room, /relaidVenueSceneTables\(scene\.tables, floor\)\.map\(venueSceneTable\)/);
  assert.doesNotMatch(room, /chairPlacements\([^)]*linkGroupId != null\)/, 'every chair call reads the side');
  for (const f of ['../app/[slug]/venue/page.tsx', '../app/api/venue-scene/[slug]/route.ts']) {
    assert.match(stripComments(readFileSync(join(__dirname, f), 'utf8')), /withSerpentineSides\(/, `${f} joins the side in`);
  }
});
