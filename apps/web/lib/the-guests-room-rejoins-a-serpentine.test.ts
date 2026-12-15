/**
 * the-guests-room-rejoins-a-serpentine.test.ts — before the first wedding (15 Dec 2026). A joined serpentine saved in
 * one room size comes apart when the room changes size (a spot is a percent of the room, a piece is metres). The host's
 * 2D plan, Guests › 3D room and the print lay it welded again (`relayJoinedSets`). The guests' room at /[slug]/venue
 * (and the 3D room behind "Your seat", the same component) read the published scene's SAVED spots, so on the day a guest
 * saw 1A/1B as pieces standing apart, its chairs and their glowing seat off from where the host's plan puts them. The
 * guest's 2D seat map read the saved spots too.
 *
 * Now both read the same re-lay in the same room: every piece, every chair and every seat a guest walks to stands where
 * the host's plan puts it. Pieces stored apart → the guests' positions equal the host plan's re-joined positions.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { M_PER_PX } from '@/lib/seating';
import { relayJoinedSets, roomBoxM, serpentineChainPoses, serpentineIsWhole, type SerpentineSides } from '@/lib/seat-plan-engine';
import {
  pctToWorld,
  relaidVenueSceneTables,
  roomSize,
  rotateLocal,
  venueSceneTable,
  withSerpentineUnitChairs,
  worldSeatPose,
  type Lab3DFloor,
  type Lab3DTable,
  type VenueSceneTable,
} from '@/lib/seating-3d';
import { relaidGuestMapTables } from '@/lib/your-seat-room';
import { tableChairPlacements } from '@/app/_components/plan3d/instanced-chairs';

type Room = { w: number; d: number };
type Saved = {
  table_id: string;
  table_type: 'serpentine';
  capacity: number;
  link_group_id: string;
  rotation_deg: number;
  serpentine_sides: SerpentineSides;
  x_pos: number;
  y_pos: number;
};

/** An S laid whole in `savedIn`, stored as the plan stores it (percent of that room). */
function savedS(caps: number[], sides: SerpentineSides, rot: number, savedIn: Room, id: string): Saved[] {
  return serpentineChainPoses({ x: 7, y: 9, rot, scale: M_PER_PX }, caps.length, 's').map((p, i) => ({
    table_id: `${id}${i}`,
    table_type: 'serpentine',
    capacity: caps[i]!,
    link_group_id: id,
    rotation_deg: p.rot,
    serpentine_sides: sides,
    x_pos: (p.x / savedIn.w) * 100,
    y_pos: (p.y / savedIn.d) * 100,
  }));
}

/** The host's Guests › 3D room (seating-room.tsx → seating-lab-3d.tsx): the re-laid spots, then the whole-curve chairs. */
function hostTables(rows: Saved[], venue: { w: number | null; d: number | null }): Lab3DTable[] {
  const box = roomBoxM({ venue_width_m: venue.w, venue_length_m: venue.d });
  const relaid = relayJoinedSets(rows, box, !box.isDefault);
  return withSerpentineUnitChairs(
    rows.map((r) => {
      const pos = relaid[r.table_id] ?? { x: r.x_pos, y: r.y_pos };
      return {
        id: r.table_id,
        label: '',
        type: r.table_type,
        shape: 'serpentine' as const,
        capacity: r.capacity,
        removedSeats: [],
        xPct: pos.x,
        yPct: pos.y,
        rotationDeg: r.rotation_deg,
        linkGroupId: r.link_group_id,
        serpentineSides: r.serpentine_sides,
      };
    }),
    { w: box.w, d: box.d },
  );
}

/** The published scene's tables (`public_venue_scene` + the side joined in): the SAVED spots. */
const sceneOf = (rows: Saved[]): VenueSceneTable[] =>
  rows.map((r) => ({
    id: r.table_id,
    type: r.table_type,
    capacity: r.capacity,
    xPct: r.x_pos,
    yPct: r.y_pos,
    rotationDeg: r.rotation_deg,
    removedSeats: [],
    linkGroupId: r.link_group_id,
    serpentineSides: r.serpentine_sides,
  }));

const floorOf = (venue: { w: number | null; d: number | null }): Lab3DFloor => ({
  venueWidthM: venue.w,
  venueLengthM: venue.d,
  stage: { xPct: 50, yPct: 5, wPct: 30, hPct: 8 },
  entrance: { enabled: false, xPct: 50, yPct: 100, kind: 'door', depthM: 3 },
  dance: { enabled: false, xPct: 50, yPct: 50, wPct: 20, hPct: 20 },
  published: true,
});

/** The guests' room, exactly as guest-venue-3d.tsx builds its tables (pinned to its source below). */
function guestTables(scene: VenueSceneTable[], floor: Lab3DFloor): Lab3DTable[] {
  return withSerpentineUnitChairs(relaidVenueSceneTables(scene, floor).map(venueSceneTable), roomSize(floor));
}

const CASES: Array<{ name: string; caps: number[]; sides: SerpentineSides; rot: number; savedIn: Room; venue: { w: number | null; d: number | null } }> = [
  { name: '1A · 4·5·5·6 both sides, a 20×30 board sized to a 15×25 hall', caps: [4, 5, 5, 6], sides: 'both', rot: 31, savedIn: { w: 20, d: 30 }, venue: { w: 15, d: 25 } },
  { name: '1B · 5·5·5·5 both sides, a 24×18 hall widened to 30×18', caps: [5, 5, 5, 5], sides: 'both', rot: -112, savedIn: { w: 24, d: 18 }, venue: { w: 30, d: 18 } },
  { name: '5·5·5·5 one side, a 15×25 hall whose size was cleared (the free board)', caps: [5, 5, 5, 5], sides: 'one', rot: 200, savedIn: { w: 15, d: 25 }, venue: { w: null, d: null } },
];

const poseOf = (t: Lab3DTable, room: Room) => {
  const c = pctToWorld(t.xPct, t.yPct, room);
  return { x: c.x + room.w / 2, y: c.z + room.d / 2, rot: t.rotationDeg, scale: M_PER_PX };
};

for (const c of CASES) {
  test(`${c.name}: stored apart, the guests' room stands every piece, chair and seat where the host's plan does`, () => {
    const rows = savedS(c.caps, c.sides, c.rot, c.savedIn, 'g');
    const floor = floorOf(c.venue);
    const room = roomSize(floor);
    // Anti-vacuity: the saved spots ARE apart in this room (what the guests' room drew before).
    const raw = sceneOf(rows).map(venueSceneTable);
    assert.ok(!serpentineIsWhole(raw.map((t) => poseOf(t, room))), 'the saved spots already sit welded — the test no longer shows the fault');

    const host = hostTables(rows, c.venue);
    const guest = guestTables(sceneOf(rows), floor);
    assert.ok(serpentineIsWhole(guest.map((t) => poseOf(t, room))), "the guests' set is not welded");
    let seats = 0;
    guest.forEach((g, k) => {
      const h = host[k]!;
      assert.equal(g.id, h.id);
      assert.ok(Math.abs(g.xPct - h.xPct) < 1e-9 && Math.abs(g.yPct - h.yPct) < 1e-9, `${g.id}: guests (${g.xPct}, ${g.yPct}), host (${h.xPct}, ${h.yPct})`);
      const gc = tableChairPlacements(g);
      const hc = tableChairPlacements(h);
      assert.equal(gc.length, hc.length, `${g.id}: chair count`);
      const gh = pctToWorld(g.xPct, g.yPct, room);
      const hh = pctToWorld(h.xPct, h.yPct, room);
      gc.forEach((chair, i) => {
        const gw = rotateLocal(chair, g.rotationDeg);
        const hw = rotateLocal(hc[i]!, h.rotationDeg);
        assert.ok(Math.hypot(gh.x + gw.x - hh.x - hw.x, gh.z + gw.z - hh.z - hw.z) < 1e-6, `${g.id} chair ${i}: not where the host's plan puts it`);
        // The guest's glowing chair / walk-to-seat for seat number i.
        const gp = worldSeatPose(g, i, room);
        const hp = worldSeatPose(h, i, room);
        assert.ok(Math.hypot(gp.x - hp.x, gp.z - hp.z) < 1e-6, `${g.id} seat ${i}: the guest glows at a different chair`);
        assert.ok(Math.abs(gp.faceY - hp.faceY) < 1e-9, `${g.id} seat ${i}: faces another way`);
        seats++;
      });
    });
    assert.equal(seats, c.caps.reduce((a, b) => a + b, 0));
  });

  test(`${c.name}: the guest's 2D seat map lays the pieces where the host's plan does`, () => {
    const rows = savedS(c.caps, c.sides, c.rot, c.savedIn, 'g');
    const box = roomBoxM({ venue_width_m: c.venue.w, venue_length_m: c.venue.d });
    const want = relayJoinedSets(rows, box, !box.isDefault);
    assert.equal(Object.keys(want).length > 0, true, 'anti-vacuity: the host re-lays this set');
    // The guest map's own rows carry no set id (fetchPublicTables): it is read beside them.
    const mapRows = rows.map((r) => ({ table_id: r.table_id, table_label: '1A', table_type: r.table_type, capacity: r.capacity, x_pos: r.x_pos, y_pos: r.y_pos }));
    const joins = rows.map((r) => ({ table_id: r.table_id, link_group_id: r.link_group_id, rotation_deg: r.rotation_deg }));
    const got = relaidGuestMapTables(mapRows, joins, { venue_width_m: c.venue.w, venue_length_m: c.venue.d });
    got.forEach((t) => {
      const w = want[t.table_id] ?? { x: rows.find((r) => r.table_id === t.table_id)!.x_pos, y: rows.find((r) => r.table_id === t.table_id)!.y_pos };
      assert.ok(Math.abs(t.x_pos! - w.x) < 1e-9 && Math.abs(t.y_pos! - w.y) < 1e-9, `${t.table_id}: map (${t.x_pos}, ${t.y_pos}), host (${w.x}, ${w.y})`);
      assert.ok(!('link_group_id' in t), 'the set id is never handed to the guest map');
    });
  });
}

test('a plan that needs nothing is drawn as saved (a welded set, a lone table)', () => {
  const room = { w: 20, d: 30 };
  const rows = savedS([5, 5, 5, 5], 'one', 15, room, 'w');
  const lone: VenueSceneTable = { id: 'r', type: 'round_10', capacity: 10, xPct: 40, yPct: 60, rotationDeg: 0, removedSeats: [], linkGroupId: null };
  const scene = [...sceneOf(rows), lone];
  assert.deepEqual(relaidVenueSceneTables(scene, floorOf({ w: 20, d: 30 })), scene);
});

test("the guests' room and the seat picture read the re-lay (source)", () => {
  const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
  assert.match(
    src('app/[slug]/venue/_components/guest-venue-3d.tsx'),
    /withSerpentineUnitChairs\(relaidVenueSceneTables\(scene\.tables, floor\)\.map\(venueSceneTable\), room\)/,
    "the guests' room draws the saved spots, not the host's re-laid ones",
  );
  assert.match(src('lib/your-seat-picture.server.ts'), /relaidGuestMapTables\(savedTables, joins, row\)/, "the guest's seat map draws the saved spots");
});

test('the seat pass reads the re-lay too, and a refused read of the sets leaves the tables as saved (source)', () => {
  // 15 Dec 2026: `/[slug]/seat` drew its map from the saved spots while "Your seat", the 3D room and the host's plan drew
  // the set welded. It now passes its rows through `rejoinedGuestMapTables` — the same `relaidGuestMapTables`, in the room
  // of the floor row's own size. SABOTAGE: the call taken out of the page → red; the helper's `catch` removed → red.
  const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
  const page = src('app/[slug]/seat/page.tsx');
  assert.match(page, /return \{ rows: await rejoinedGuestMapTables\(admin, eventId, saved\), failed: false \};/, 'the seat pass draws the saved spots');
  assert.doesNotMatch(page, /link_group_id/, 'a set id reaches the seat pass page');
  const lib = src('lib/your-seat-picture.server.ts');
  const fn = lib.slice(lib.indexOf('export async function rejoinedGuestMapTables'), lib.indexOf('export async function loadYourSeatPicture('));
  assert.ok(fn.length > 0, 'rejoinedGuestMapTables is gone');
  assert.match(fn, /return relaidGuestMapTables\(tables, joins, floor\.data as Record<string, unknown> \| null\);/, 'not the one re-lay the guest map uses');
  assert.match(fn, /select\('venue_width_m, venue_length_m'\)/, 'the room is not the floor row\'s own size');
  assert.match(fn, /if \(floor\.error\) \{[\s\S]*?return tables;\s*\}/, 'a refused room read moves tables in a guessed room');
  assert.match(fn, /\} catch \(err\) \{[\s\S]*?return tables;\s*\}/, 'the re-lay can throw into "your seat did not load"');
  assert.match(fn, /if \(!joins\.some\(\(j\) => j\.link_group_id\)\) return tables;/, 'an event with no joined set pays for the room read');
});
