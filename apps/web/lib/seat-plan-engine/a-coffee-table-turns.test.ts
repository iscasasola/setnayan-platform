/**
 * 🔄 a-coffee-table-turns.test.ts — DECISION_LOG 2026-12-06 "COFFEE TABLE + LOOSE CHAIR IN THE ROOM STEP": *"Still
 * open: turning a coffee table"*. A coffee table stood only the long way across (1.2 × 0.6 m); a couple laying out a
 * hotel lounge along a side wall could not stand it the other way.
 *
 * The turn is ONE stored fact (`rot: 90` on the piece in `event_floor_plan.standing_tables`, no migration) read in ONE
 * place: the engine's `floorPieceOf` hands every reader the size as the piece stands. So the 2D layer, the editor's
 * no-overlap check, Auto arrange's zones, and the 3D and A3 print (which size each piece only through `floorPieceOf`)
 * all follow the turn with nothing of their own.
 *
 * What fails here if somebody breaks it:
 *   · a turned coffee table that saves but reads back unturned (the turn is lost on reload);
 *   · a turned coffee table that still blocks tables at its unturned size (a table stands in its turned end);
 *   · the dock's Turn bypassing the editor's no-overlap check, or that check skipping a piece that only turned;
 *   · "One more" beside a turned coffee table adding an unturned one;
 *   · a turn against a wall pushing the turned table through it (it slides in, the way a booth grows inward);
 *   · a reader sizing a piece itself (`FLOOR_PIECES` / `STANDING_TABLE_M`) instead of `floorPieceOf`, so it never turns.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { obbOf, zoneDropViolation, type WorldPose } from '@/lib/seating';
import { M_PER_PX } from './geometry';
import {
  floorPieceOf,
  floorPieceTurns,
  floorPieceUnmoved,
  standingTablesOf,
  turnFloorPiece,
  turnFloorPieceInRoom,
  venuePartObstaclesM,
  venuePartsChanged,
  venuePartsFrom,
  venuePartsPostFields,
  venuePartsStateOf,
  venuePartZonesPct,
  venueRoomsOf,
  type StandingTable,
} from './venue-parts';

/** The Cale-Ice-like sample of venue-parts.test.ts: hall 54 × 18 m, a Foyer 54 × 8 m under its front wall. */
const CALE_ICE = {
  venue_width_m: 54,
  venue_length_m: 18,
  cocktail_enabled: true,
  cocktail_x: 50,
  cocktail_y: 100 + (4 / 18) * 100,
  cocktail_w: 100,
  cocktail_h: (8 / 18) * 100,
};
/** No doors, no Service door: only the pieces on the floor. */
const FLOOR = {
  ...CALE_ICE,
  entrance_enabled: false,
  entrance_x: 50,
  entrance_y: 94,
  entrance_kind: 'door',
  entrance_depth_m: 3,
  service_entrance_enabled: false,
  service_entrance_x: 97,
  service_entrance_y: 50,
};
const rooms = venueRoomsOf(CALE_ICE);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test('a turned coffee table is 0.6 × 1.2 m as it stands; a standing table and a chair never turn', () => {
  const coffee: StandingTable = { id: 'c1', x: 40, y: 50, kind: 'coffee' };
  assert.deepEqual([floorPieceOf(coffee).w, floorPieceOf(coffee).l, floorPieceOf(coffee).rot], [1.2, 0.6, 0]);
  const turned = turnFloorPiece(coffee);
  assert.deepEqual([floorPieceOf(turned).w, floorPieceOf(turned).l, floorPieceOf(turned).rot], [0.6, 1.2, 90]);
  assert.equal(floorPieceOf(turned).shape, 'rect');
  assert.equal(floorPieceOf(turned).label, 'Coffee table');

  assert.equal(floorPieceTurns(coffee), true);
  for (const p of [{ id: 's', x: 1, y: 1 }, { id: 'h', x: 1, y: 1, kind: 'chair' as const }]) {
    assert.equal(floorPieceTurns(p), false);
    assert.equal(turnFloorPiece(p), p, 'a piece that does not turn comes back as it was');
    // Even a stray stored turn leaves it the size it is.
    const stray = floorPieceOf({ ...p, rot: 90 as const });
    assert.equal(stray.rot, 0);
    assert.equal(stray.w, floorPieceOf(p).w);
    assert.equal(stray.l, floorPieceOf(p).l);
  }
});

test('turning back restores the piece exactly as an unturned one is stored', () => {
  const coffee: StandingTable = { id: 'c1', x: 40, y: 50, kind: 'coffee' };
  const back = turnFloorPiece(turnFloorPiece(coffee));
  assert.deepEqual(back, coffee, 'no rot: 0 left behind — an unturned coffee table is stored as before');
  assert.equal('rot' in back, false);
});

test('the stored list keeps a quarter turn on a coffee table only', () => {
  const pieces = standingTablesOf([
    { id: 'a', x: 10, y: 10, kind: 'coffee', rot: 90 },
    { id: 'b', x: 10, y: 10, kind: 'coffee', rot: '90' },
    { id: 'c', x: 10, y: 10, kind: 'coffee', rot: 270 },
    { id: 'd', x: 10, y: 10, kind: 'coffee', rot: -90 },
    { id: 'e', x: 10, y: 10, kind: 'coffee', rot: 0 },
    { id: 'f', x: 10, y: 10, kind: 'coffee', rot: 180 },
    { id: 'g', x: 10, y: 10, kind: 'coffee', rot: 'sideways' },
    { id: 'h', x: 10, y: 10, kind: 'chair', rot: 90 },
    { id: 'i', x: 10, y: 10, rot: 90 },
  ]);
  assert.deepEqual(
    pieces.map((p) => p.rot ?? 0),
    [90, 90, 90, 90, 0, 0, 0, 0, 0],
  );
  // A standing table is still stored exactly as it always was.
  assert.deepEqual(pieces[8], { id: 'i', x: 10, y: 10 });
});

test('a turned coffee table saves, and survives a reload', () => {
  const base = venuePartsStateOf({ ...FLOOR, standing_tables: [{ id: 'c1', x: 40, y: 50, kind: 'coffee' }] });
  const now = { ...base, standing: base.standing.map((s) => (s.id === 'c1' ? turnFloorPiece(s) : s)) };
  // The editor sends the list (a turn is a change), the server's parser keeps it …
  const sent = venuePartsChanged(base, now);
  assert.deepEqual(Object.keys(sent), ['standing_tables'], 'a turn alone sends the standing list, nothing else');
  const saved = venuePartsFrom((k) => sent[k]);
  assert.deepEqual(saved.standing_tables, [{ id: 'c1', x: 40, y: 50, kind: 'coffee', rot: 90 }]);
  // … the JSONB column holds it, and the next open reads it turned.
  const stored = JSON.parse(JSON.stringify(saved.standing_tables));
  const reopened = venuePartsStateOf({ ...FLOOR, standing_tables: stored });
  assert.deepEqual(reopened.standing, now.standing);
  assert.equal(floorPieceOf(reopened.standing[0]!).rot, 90);
  assert.deepEqual(venuePartsChanged(reopened, now), {}, 'reopened, the plan is unchanged');
});

test('a turned coffee table blocks tables at its turned size: the obstacles and the zones Auto arrange shares', () => {
  const coffee: StandingTable = { id: 'c1', x: 40, y: 50, kind: 'coffee' };
  const turned = turnFloorPiece(coffee);
  const [flat] = venuePartObstaclesM(rooms, { doors: [], tunnels: [], standing: [coffee] });
  const [up] = venuePartObstaclesM(rooms, { doors: [], tunnels: [], standing: [turned] });
  assert.ok(flat && flat.shape.kind === 'rect' && up && up.shape.kind === 'rect');
  assert.deepEqual([flat.shape.w, flat.shape.h], [1.2, 0.6]);
  assert.deepEqual([up.shape.w, up.shape.h], [0.6, 1.2], 'turned, it takes 0.6 m across and 1.2 m down');
  // Same centre: a turn spins it where it stands.
  assert.ok(near(flat.shape.x + flat.shape.w / 2, up.shape.x + up.shape.w / 2));
  assert.ok(near(flat.shape.y + flat.shape.h / 2, up.shape.y + up.shape.h / 2));

  const [zone] = venuePartZonesPct({ ...FLOOR, standing_tables: [{ id: 'c1', x: 40, y: 50, kind: 'coffee', rot: 90 }] });
  assert.ok(zone);
  assert.ok(near(zone.w, (0.6 / 54) * 100) && near(zone.h, (1.2 / 18) * 100), 'Auto arrange and the drop check keep clear of the turned size');
  assert.equal(zone.round, undefined);
});

test('the drop oracle: a table clear of the coffee table is covered once it turns toward it', () => {
  // Metres as world px (pxPerMeter 1), the way the editor's `partCoversTable` asks: the part's box at its metre size,
  // 0.05 m from a table (owner 6 Dec 2026, `PART_TABLE_GAP_M`).
  const pose = (y: number): WorldPose => ({ tableId: 't1', shape: 'round', capacity: 10, x: 10, y, rot: 0, scale: M_PER_PX, linkGroupId: null });
  const R = obbOf(pose(0)).bc.r; // the round table with its chairs, as one disc
  const t = pose(10 + R + 0.45); // straight down the room from the coffee table's centre
  const zoneOf = (p: StandingTable) => {
    const f = floorPieceOf(p);
    return { id: 'part-booth', x: 10, y: 10, w: f.w, h: f.l, gapPx: 0.05 };
  };
  const coffee: StandingTable = { id: 'c1', x: 0, y: 0, kind: 'coffee' };
  assert.equal(zoneDropViolation(zoneOf(coffee), [t], [], { gapPx: 0, partsGapPx: 0 }), null, 'across the room, it clears the table');
  const hit = zoneDropViolation(zoneOf(turnFloorPiece(coffee)), [t], [], { gapPx: 0, partsGapPx: 0 });
  assert.ok(hit, 'turned, its end reaches the table');
  assert.equal(hit.otherId, 't1');
});

test('a turn against a wall slides the table in: its turned floor stays inside the room it stands in', () => {
  const inside = (p: StandingTable, R: { x: number; y: number; w: number; h: number }) => {
    const f = floorPieceOf(p);
    const xm = (p.x / 100) * rooms.box.w;
    const ym = (p.y / 100) * rooms.box.d;
    const e = 1e-9;
    return xm - f.w / 2 >= R.x - e && xm + f.w / 2 <= R.x + R.w + e && ym - f.l / 2 >= R.y - e && ym + f.l / 2 <= R.y + R.h + e;
  };
  // The review's case: hall 54 × 18 m, the table's long edge on the back wall (centre 17.7 m down). Turned in place
  // it would span 17.1–18.3 m, 0.3 m through the wall.
  const atBack: StandingTable = { id: 'c1', x: 50, y: (17.7 / 18) * 100, kind: 'coffee' };
  assert.equal(inside(turnFloorPiece(atBack), rooms.hall), false, 'the bare turn pokes through the back wall');
  const turned = turnFloorPieceInRoom(rooms, atBack);
  assert.equal(floorPieceOf(turned).rot, 90);
  assert.ok(inside(turned, rooms.hall), 'the dock\'s turn keeps it inside the hall');
  assert.ok(near((turned.y / 100) * 18, 17.4), 'slid in just enough: its end on the wall');
  assert.equal(turned.x, atBack.x, 'only the side that crossed the wall moves');
  assert.deepEqual(Object.keys(turned), ['id', 'x', 'y', 'kind', 'rot'], 'stored in the same shape as any turned piece');

  // Turning back against a side wall slides it in across the room.
  const upSide: StandingTable = { id: 'c2', x: (53.7 / 54) * 100, y: 50, kind: 'coffee', rot: 90 };
  assert.ok(inside(upSide, rooms.hall));
  const back = turnFloorPieceInRoom(rooms, upSide);
  assert.equal(floorPieceOf(back).rot, 0);
  assert.ok(inside(back, rooms.hall));
  assert.ok(near((back.x / 100) * 54, 53.4));
  assert.equal(back.y, upSide.y);

  // In the Foyer (18–26 m down) it stays in the Foyer: slid up off the Foyer's far wall, not into the hall.
  const foyer = rooms.second!;
  const inFoyer: StandingTable = { id: 'c3', x: 30, y: (25.6 / 18) * 100, kind: 'coffee' };
  assert.ok(inside(inFoyer, foyer));
  const turnedInFoyer = turnFloorPieceInRoom(rooms, inFoyer);
  assert.ok(inside(turnedInFoyer, foyer), 'the turned table stays inside the Foyer');
  assert.ok(near((turnedInFoyer.y / 100) * 18, 25.4));

  // Well inside, it turns exactly where it stands (and back), to the last digit.
  const mid: StandingTable = { id: 'c4', x: 40, y: 50, kind: 'coffee' };
  assert.deepEqual(turnFloorPieceInRoom(rooms, mid), turnFloorPiece(mid));
  assert.deepEqual(turnFloorPieceInRoom(rooms, turnFloorPieceInRoom(rooms, mid)), mid);
  // A piece that does not turn comes back as it was, wherever it stands.
  const chair: StandingTable = { id: 'h', x: 99.9, y: 99.9, kind: 'chair' };
  assert.equal(turnFloorPieceInRoom(rooms, chair), chair);
});

test('a piece that only turned is checked again: same place, another turn is not "unmoved"', () => {
  const coffee: StandingTable = { id: 'c1', x: 40, y: 50, kind: 'coffee' };
  assert.equal(floorPieceUnmoved(coffee, { ...coffee }), true);
  assert.equal(floorPieceUnmoved(coffee, turnFloorPiece(coffee)), false);
  assert.equal(floorPieceUnmoved(coffee, { ...coffee, x: 41 }), false);
});

// ── The screen: the dock offers the turn, the editor checks it, "One more" keeps it ────────────────────────────────

const SEATING = join(__dirname, '..', '..', 'app', 'dashboard', '[eventId]', 'seating', '_components');
const code = (f: string) => stripComments(readFileSync(join(SEATING, f), 'utf8'));
const between = (src: string, from: string, to: string) => {
  const a = src.indexOf(from);
  assert.ok(a >= 0, `missing: ${from}`);
  const b = src.indexOf(to, a + from.length);
  assert.ok(b > a, `missing after ${from}: ${to}`);
  return src.slice(a, b);
};

test('the dock: Turn shows only on a piece that turns, and commits through the editor\'s checked change', () => {
  const dock = code('venue-parts-dock.tsx');
  const standing = between(dock, 'const p = floorPieceOf(s ?? {});', 'const tr = parts.trusses.find');
  const turn = between(standing, 'floorPieceTurns(s)', 'One more');
  assert.match(turn, /label="Turn"/);
  assert.match(turn, /onChange\(\{ \.\.\.parts, standing: parts\.standing\.map\(\(x\) => \(x\.id === s\.id \? turnFloorPieceInRoom\(rooms, x\) : x\)\) \}\)/);
  assert.doesNotMatch(turn, /turnFloorPiece\(x\)/, 'a bare turn can push the table through a wall');
  assert.match(turn, /disabled=\{!canEdit\}/);
  // The dock says the size as it stands (0.6 × 1.2 m once turned), from the engine.
  assert.match(standing, /\$\{fmtM\(p\.w\)\} × \$\{fmtM\(p\.l\)\} m/);
});

test('the editor: the dock\'s change is the no-overlap check, which re-checks a piece that only turned', () => {
  const ed = code('seating-editor.tsx');
  assert.match(between(ed, 'const changeVparts = ', 'commitVparts(next);'), /vpartsCoverTable\(next\)/);
  const cover = between(ed, 'const vpartsCoverTable = ', 'for (const t of next.tunnels)');
  assert.match(cover, /was\.standing\.some\(\(o\) => floorPieceUnmoved\(o, st\)\)/);
  assert.doesNotMatch(cover, /o\.x === st\.x && o\.y === st\.y\)\)/, 'an id + place match skips a turned piece');
  assert.match(cover, /const piece = floorPieceOf\(st\);[\s\S]*\{ w: piece\.w, l: piece\.l \}/);
  const oneMore = between(ed, 'const addStandingBeside = ', 'const removeVpart = ');
  assert.match(oneMore, /\.\.\.\(o\.rot \? \{ rot: o\.rot \} : \{\}\)/, '"One more" beside a turned coffee table is turned too');
});

test('the 2D layer draws each piece at the size floorPieceOf gives, and marks a turned one', () => {
  const layer = code('venue-parts-layer.tsx');
  const piece = between(layer, 'parts.standing.map((s) =>', '</div>');
  assert.match(piece, /const p = floorPieceOf\(s\);/);
  assert.match(piece, /width: `\$\{px\(p\.w\)\}%`, height: `\$\{py\(p\.l\)\}%`/);
  assert.match(piece, /data-floor-piece-turned=\{p\.rot === 90 \? '' : undefined\}/);
});

test('no reader sizes a free-standing piece itself: every size comes through floorPieceOf, so every view turns', () => {
  const WEB = join(__dirname, '..', '..');
  const ENGINE = join(__dirname, 'venue-parts.ts');
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && p !== ENGINE) {
        const src = readFileSync(p, 'utf8');
        if (!src.includes('FLOOR_PIECES') && !src.includes('STANDING_TABLE_M')) continue;
        const c = stripComments(src);
        if (/\bFLOOR_PIECES\s*[[.]/.test(c) || /\bSTANDING_TABLE_M\b/.test(c)) offenders.push(relative(WEB, p));
      }
    }
  };
  for (const d of ['app', 'lib', 'components']) walk(join(WEB, d));
  assert.deepEqual(offenders, [], 'these read a piece\'s size past floorPieceOf — a turned coffee table would draw unturned there');
});
