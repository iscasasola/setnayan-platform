/**
 * 🍸 THE SUPPLIER SEES THE FOYER, AND CANNOT MOVE IT (7 Dec 2026).
 *
 * Owner, 6 Dec 2026: "they keep getting misplaced. rooms are locked by venue." · "Still cannot move items in foyer".
 *
 * On the Cale-Ice sample (hall 54 × 18 m, a full-width foyer 54 × 8 m BELOW the hall: `cocktail_y` ≈ 122, `cocktail_w`
 * 100), the supplier's cocktail editor drew the hall alone and clipped the foyer with every booth in it; it still let a
 * stylist drag and resize the room, and posted the room on a TAP of its name — which the RPC's 96 % width clamp turned
 * into a shrunken foyer. A sign dragged into the foyer jumped back to the hall's wall on Save, and so did the speakers.
 *
 *   1 · the frame is the hall AND the room, so every foyer booth lands on the canvas (it landed at 120 % — off it);
 *   2 · a drag's travel on the canvas is the same travel on the plan, and a sign may go anywhere on the drawn plan;
 *   3 · the doors, the standing pieces and the booths' shapes are read through the seat plan engine;
 *   4 · the editor holds no room drag, no resize grip and no room write, and the action is no longer exported;
 *   5 · the couple's own save keeps a sign and the speakers in the foyer (the room band, never 0–100);
 *   6 · the newest SQL agrees: the sign CHECK and the supplier's sign RPCs use the band, the room write refuses, the
 *       editor's read carries the parts and keeps its fee guard.
 *
 * SABOTAGE: frame on the hall alone → 1 RED · put `startRoom` / the resize grip / `setCocktailArea` back → 4 RED ·
 * clamp a sign to 0–100 in `parseSignsPayload` → 5 RED · take the DROP of `vendor_set_cocktail_area` out → 6 RED.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  boothFootprintOf,
  cocktailDoorsOf,
  cocktailFrameOf,
  cocktailPiecesOf,
  frameHeight,
  frameLeft,
  frameTop,
  frameWidth,
  newSignSpot,
  planDX,
  planDY,
  signInFrame,
} from './supplier-cocktail-room';
import { seatPlanSettingsFrom } from './floor-plan-row';
import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
const MIGRATIONS = join(WEB, '..', '..', 'supabase', 'migrations');
const FILES = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort();

const near = (a: number, b: number, msg?: string) => assert.ok(Math.abs(a - b) < 1e-6, `${msg ?? ''} ${a} ≠ ${b}`);

// The Cale-Ice sample, as the plan stores it (percent of the hall; sizes in metres).
const VENUE = { width_m: 54, length_m: 18 };
const FOYER = { x: 50, y: 100 + (4 / 18) * 100, w: 100, h: (8 / 18) * 100 };
const FOYER_BOTTOM = FOYER.y + FOYER.h / 2; // 144.4 % of the hall

test('1 · the canvas is the hall and the foyer below it, so every foyer booth is drawn on it', () => {
  const f = cocktailFrameOf({ venue: VENUE, cocktail: FOYER });
  near(f.minY, 0);
  near(f.maxY, FOYER_BOTTOM);
  near(f.minX, 0);
  near(f.maxX, 100);
  // The canvas's shape is the hall's 54 × 18 m plus the foyer's 8 m: 54 × 26 m.
  near(f.aspect, 54 / 26, 'the canvas is not the hall + foyer');
  // Tipsy Fella (y 106.9) and a booth at the foyer's far edge both land on the canvas (0–100 %), where the old
  // hall-only canvas put them at 106.9 % and 144 % — clipped by `overflow-hidden`.
  for (const y of [106.9, 120, FOYER_BOTTOM]) {
    const top = frameTop(f, y);
    assert.ok(top >= 0 && top <= 100, `a foyer booth at y ${y} is drawn at ${top} % — off the canvas`);
  }
  // The hall still fills the canvas's width and its own 18 of 26 m of height.
  near(frameWidth(f, 100), 100);
  near(frameHeight(f, 100), (18 / 26) * 100);
  near(frameLeft(f, 50), 50);
});

test('1 · a room inside the hall keeps the canvas the hall itself (no change for every plan drawn before)', () => {
  const f = cocktailFrameOf({ venue: { width_m: 32, length_m: 24 }, cocktail: { x: 31, y: 35, w: 52, h: 56 } });
  assert.deepEqual([f.minX, f.minY, f.maxX, f.maxY], [0, 0, 100, 100]);
  near(f.aspect, 32 / 24);
  near(frameTop(f, 35), 35);
  // An unsized room keeps the 4 : 3 board it always drew.
  near(cocktailFrameOf({ venue: { width_m: null, length_m: null }, cocktail: { x: 50, y: 50, w: 20, h: 20 } }).aspect, 4 / 3);
});

test('1 · a sign or a standing piece placed outside both rooms is never clipped either', () => {
  const f = cocktailFrameOf({ venue: VENUE, cocktail: FOYER, points: [{ x: -10, y: 50 }, { x: 50, y: 170 }, { x: null, y: null }] });
  near(f.minX, -10);
  near(f.maxY, 170);
  // A booth left below a foyer the couple then made shallower (8 m → 6 m) still lands on the canvas.
  const shallow = { ...FOYER, y: 100 + (3 / 18) * 100, h: (6 / 18) * 100 };
  const g = cocktailFrameOf({ venue: VENUE, cocktail: shallow, points: [{ x: 50, y: 142 }] });
  const top = frameTop(g, 142);
  assert.ok(top >= 0 && top <= 100, `a booth at y 142 below a 6 m foyer is drawn at ${top} % — off the canvas`);
});

test('2 · a drag on the canvas moves the same distance on the plan, and a sign stays on the drawn plan', () => {
  const f = cocktailFrameOf({ venue: VENUE, cocktail: FOYER });
  // Half the canvas's height is half of hall + foyer (72.2 % of the hall), not 50 %.
  near(planDY(f, 50), FOYER_BOTTOM / 2);
  near(planDX(f, 50), 50);
  // Round trip: plan → canvas → plan.
  near(planDY(f, frameTop(f, 120)), 120);
  assert.deepEqual(signInFrame(f, 40, 130), { x: 40, y: 130 }, 'a sign in the foyer was pulled back to the hall');
  const out = signInFrame(f, 500, 500);
  near(out.x, 100);
  near(out.y, FOYER_BOTTOM);
});

test('2 · a new sign starts under the room — or, under a foyer with nothing below it, just inside its bottom edge', () => {
  const f = cocktailFrameOf({ venue: VENUE, cocktail: FOYER });
  const s = newSignSpot(f, FOYER);
  assert.ok(s.y > FOYER.y && s.y <= FOYER_BOTTOM, `a new sign at ${s.y} is off the foyer`);
  const hall = cocktailFrameOf({ venue: { width_m: 32, length_m: 24 }, cocktail: { x: 31, y: 35, w: 52, h: 56 } });
  assert.deepEqual(newSignSpot(hall, { x: 31, y: 35, w: 52, h: 56 }), { x: 31, y: 35 + 28 + 4 }, 'a room inside the hall: just below it, as always');
});

test('3 · the doors sit on their walls: the hall\'s front wall (shared with the foyer) and the foyer\'s own walls', () => {
  const doors = cocktailDoorsOf(
    [
      { id: 'q2-door-a', kind: 'main', room: 'hall', wall: 'bottom', at: 44.1, width_m: 2 },
      { id: 'foyer-west', kind: 'main', room: 'second', wall: 'left', at: 50, width_m: 2 },
      { id: 'foyer-out', kind: 'service', room: 'second', wall: 'bottom', at: 50 },
    ],
    VENUE,
    FOYER,
  );
  const by = new Map(doors.map((d) => [d.id, d]));
  near(by.get('q2-door-a')!.x, 44.1);
  near(by.get('q2-door-a')!.y, 100);
  near(by.get('q2-door-a')!.span, (2 / 54) * 100);
  assert.equal(by.get('q2-door-a')!.horizontal, true);
  near(by.get('foyer-west')!.x, 0);
  near(by.get('foyer-west')!.y, FOYER.y);
  near(by.get('foyer-west')!.span, (2 / 18) * 100, 'a door on a side wall spans the hall-percent of its metres');
  assert.equal(by.get('foyer-out')!.kind, 'service');
  near(by.get('foyer-out')!.y, FOYER_BOTTOM);
  // A plan that never saved a door list adds none here (its entrance is drawn as it always was).
  assert.deepEqual(cocktailDoorsOf(null, VENUE, FOYER), []);
  assert.deepEqual(cocktailDoorsOf(undefined, VENUE, FOYER), []);
});

test('3 · the standing pieces keep their kind and their own size; a booth keeps its shape and size', () => {
  const pieces = cocktailPiecesOf(
    [{ id: 's1', x: 22, y: 118 }, { id: 'c1', x: 30, y: 126, kind: 'coffee' }, { id: 'ch', x: 31, y: 127, kind: 'chair' }],
    VENUE,
  );
  assert.deepEqual(pieces.map((p) => `${p.id}:${p.kind}:${p.shape}`), ['s1:standing:round', 'c1:coffee:rect', 'ch:chair:rect']);
  near(pieces[1]!.w, (1.2 / 54) * 100);
  near(pieces[1]!.h, (0.6 / 18) * 100);
  near(pieces[0]!.y, 118);
  assert.deepEqual(cocktailPiecesOf(null, VENUE), []);

  const tipsy = boothFootprintOf({ shape: 'rect', width_m: 3.5, length_m: 1 }, VENUE)!;
  near(tipsy.w, (3.5 / 54) * 100);
  near(tipsy.h, (1 / 18) * 100);
  const round = boothFootprintOf({ shape: 'round', width_m: 2, length_m: null }, VENUE)!;
  assert.equal(round.shape, 'round');
  near(round.h, (2 / 18) * 100, 'a round booth is one size across');
  assert.equal(boothFootprintOf({ shape: 'round', width_m: 2 }, { width_m: null, length_m: null }), null, 'no metres on an unscaled board');
});

test('4 · the supplier\'s editor holds no room drag, no resize grip, and posts no room', () => {
  const editor = stripComments(read('app/vendor-dashboard/clients/[eventId]/cocktail/cocktail-editor.tsx'));
  assert.doesNotMatch(editor, /setCocktailArea/, 'the editor writes the room again');
  assert.doesNotMatch(editor, /aria-label="Resize cocktail area"/, 'the resize grip is back');
  assert.doesNotMatch(editor, /kind: 'room'|kind: 'resize'|startRoom|startResize/, 'the room drags again');
  assert.match(editor, /const room: Room = data\.cocktail;/, 'the room is state the editor can change again');
  // The room's name is a label: no press on it.
  const at = editor.indexOf('data-room-locked="cocktail"');
  assert.ok(at > 0, 'the locked room label moved — re-anchor this guard');
  const label = editor.slice(editor.lastIndexOf('<span', at), editor.indexOf('</span>', at));
  assert.doesNotMatch(label, /onPointerDown|cursor-grab/, 'a press on the room\'s name does something again');
  // The canvas is framed on the hall and the room, and a dragged sign keeps to the drawn plan.
  assert.match(editor, /style=\{\{ aspectRatio: `\$\{frame\.aspect\}` \}\}/, 'the canvas is the hall alone again');
  // A booth left outside the room (the couple made the foyer smaller after it was placed) still lands on the canvas,
  // so its supplier can see it and drag it back in.
  assert.match(editor, /cocktailFrameOf\(\{[^}]*points: \[[^\]]*\.\.\.data\.booths[^\]]*\]/, 'a booth outside the room is clipped again');
  assert.match(editor, /signInFrame\(frame, d\.ox \+ dx, d\.oy \+ dy\)/);
  assert.doesNotMatch(editor, /clamp\(d\.o[xy] \+ d[xy], 0, 100\)/, 'a dragged sign is held to the hall again');

  const actions = stripComments(read('app/vendor-dashboard/clients/[eventId]/cocktail/actions.ts'));
  assert.doesNotMatch(actions, /export async function setCocktailArea|vendor_set_cocktail_area/, 'the room write is exported again');
});

test('5 · the couple\'s save keeps a sign and the speakers in the foyer', () => {
  const act = stripComments(read('app/dashboard/[eventId]/seating/actions.ts'));
  const fn = act.slice(act.indexOf('function parseSignsPayload('), act.indexOf('async function persistSigns('));
  assert.ok(fn.length > 200, 'parseSignsPayload moved — re-anchor this guard');
  assert.match(fn, /x_pos: clampPlacePct\(x\),\s*y_pos: clampPlacePct\(y\),/, 'a sign is clamped to the hall again');
  assert.doesNotMatch(fn, /Math\.min\(100,/);
  const sp = seatPlanSettingsFrom((k) => ({ speakers_x: '50', speakers_y: '122' } as Record<string, string>)[k] ?? null);
  assert.deepEqual(sp, { speakers_x: 50, speakers_y: 122 }, 'the speakers in the foyer jump back to the hall');
});

/** The newest body of `public.<fn>`, up to its closing dollar-quote tag, `--` comments stripped. */
function latestBody(fn: string): { file: string; body: string } {
  const head = new RegExp(`CREATE OR REPLACE FUNCTION public\\.${fn}\\s*\\(`, 'gi');
  for (const file of [...FILES].reverse()) {
    const sql = readFileSync(join(MIGRATIONS, file), 'utf8');
    const starts = [...sql.matchAll(head)].map((m) => m.index!);
    if (starts.length === 0) continue;
    const from = starts[starts.length - 1]!;
    const tag = sql.slice(from).match(/\bAS\s+(\$[a-z_]*\$)/i);
    assert.ok(tag, `${fn} in ${file} has no dollar-quoted body`);
    const open = from + tag.index! + tag[0].length;
    const end = sql.indexOf(tag[1]!, open);
    assert.ok(end > open, `${fn} in ${file} has no closing ${tag[1]}`);
    return { file, body: sql.slice(from, end).replace(/--[^\n]*/g, '') };
  }
  throw new Error(`no migration defines public.${fn}`);
}

test('6 · the newest SQL: signs in the room band, the room write dropped, the parts read, the fee guard kept', () => {
  for (const fn of ['vendor_move_sign', 'vendor_upsert_sign']) {
    const { file, body } = latestBody(fn);
    assert.match(body, /GREATEST\(-80, LEAST\(180, p_y\)\)/, `${fn} (${file}) holds a supplier's sign to the hall again`);
    assert.doesNotMatch(body, /GREATEST\(0, LEAST\(100/, `${fn} (${file})`);
  }
  // The supplier's room write is dropped: the newest migration that names it drops it, and none recreates it after.
  const naming = FILES.filter((f) => /vendor_set_cocktail_area/.test(readFileSync(join(MIGRATIONS, f), 'utf8').replace(/--[^\n]*/g, '')));
  const last = naming[naming.length - 1]!;
  assert.match(
    readFileSync(join(MIGRATIONS, last), 'utf8').replace(/--[^\n]*/g, ''),
    /DROP FUNCTION IF EXISTS public\.vendor_set_cocktail_area\(/,
    `${last}: a supplier can write the room again`,
  );

  const ed = latestBody('get_vendor_cocktail_editor');
  assert.match(ed.body, /vendor_event_fee_gate_stage\(p_event_id, TRUE\) <> 'unlocked'/, `${ed.file} dropped the fee guard`);
  for (const key of ["'doors', v_plan.doors", "'standing', COALESCE(v_plan.standing_tables", "'shape', b.shape", "'width_m', b.width_m"]) {
    assert.ok(ed.body.includes(key), `${ed.file}: the editor's read lost ${key}`);
  }

  // The sign CHECK: the newest migration that names it re-adds it with the band.
  const check = [...FILES].reverse().map((f) => readFileSync(join(MIGRATIONS, f), 'utf8')).find((sql) => /ADD CONSTRAINT event_floor_signs_y_pos_check/.test(sql));
  assert.ok(check, 'no migration re-adds the sign y CHECK');
  assert.match(check!, /event_floor_signs_y_pos_check CHECK \(y_pos BETWEEN -80 AND 180\)/);
  assert.match(check!, /event_floor_signs_x_pos_check CHECK \(x_pos BETWEEN -80 AND 180\)/);
});
