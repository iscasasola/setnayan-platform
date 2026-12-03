/**
 * 🔍 How the seat plan OPENS, and when a table keeps its chairs — the one editor's opening view and puck threshold.
 * Its own module, NOT re-exported from the engine's barrel (`index.ts`): the barrel is in the Event Hub Maker's
 * first-load JavaScript (through the seating store), while the only reader here is the lazy seating editor
 * (`seating-lazy.tsx` → `maker-seating`), so this code downloads with the editor, not with the Maker
 * (`scripts/check-maker-js-budget.mjs`).
 */
import { CHAIR_BOX_M, CHAIR_M, CHAIR_PX } from './geometry';
import { fitRoom } from './rows';

/**
 * 🔍 THE PLAN OPENS ON THE ROOM'S WIDTH, AT THE STAGE END (seat plan BUILD-PLAN § 2 "Zoom" · § 4 row 7; DECISION_LOG
 * 2026-12-02 "THE SEAT PLAN IS ONE ROOM IN THREE STEPS", ruling (8): *opens readable near the stage, Fit shows the
 * whole room*). The approved drawing opens a 20 × 30 m hall at 375 with the room's WIDTH across the floor, the stage
 * end at the top, and every table drawn with its chairs and its number (Ship's review of #8735). The fault it replaces,
 * live at 375: the plan opened fitted to the whole room, a table a few pixels wide.
 *
 * A table's number and its "6 of 10" are drawn in metres, as the drawing draws them (`TABLE_NUMBER_M` ·
 * `TABLE_COUNT_M`), so they grow with the table. READABLE is the 44 px tap target on the smallest table's short side,
 * chairs in (`readablePpm`) — measured on the screen, never a zoom number. It only decides how close a room too WIDE to
 * read at its width opens (a 40 m hall on a phone): closer, up to twice its width fit, never so close that a 20 m room
 * shows one table.
 */
export const TABLE_NUMBER_M = 0.62;
export const TABLE_COUNT_M = 0.42;
export const READABLE_PX = { table: 44 } as const;

/** The on-screen pixels a metre that make the smallest table (short sides in metres, chairs in) a 44 px tap target. */
export function readablePpm(tableShortSidesM: readonly number[]): number {
  let ppm = 0;
  for (const m of tableShortSidesM) if (m > 0 && Number.isFinite(m)) ppm = Math.max(ppm, READABLE_PX.table / m);
  return ppm;
}

/**
 * 🪑 CHAIRS SHOW WHILE A CHAIR CAN BE DRAWN (owner 3 Dec: *"the tables and chairs do not show. i just see circles and
 * squares on the seat 2d"*). The drawing never draws a puck: at 375 its whole room draws the 0.42 m seat at about 6 px.
 * At 375 in Guests › Seats a 20 × 30 m hall at Fit is about 12.5 px a metre and a seat about 4.7 px (it was
 * about 1.1 px before the floor got its height back, when the 0.72 puck zoom left the hall all pucks). So a table keeps its
 * real shape and its chairs whenever a chair's seat is at least `CHAIR_MIN_PX` — ONE CSS pixel, two to three device
 * pixels on a phone, the smallest mark that still draws as a dot; under it the seat is anti-aliased away and the table
 * is a puck. `tableScales` are each table's drawn scale at zoom 1 (on-screen pixels per geometry pixel, chairs
 * drawn); the answer is the zoom from which EVERY table's chairs show.
 */
export const CHAIR_MIN_PX = 1;
export function chairsShowAt(tableScales: readonly number[]): number {
  const seatPx = CHAIR_PX * (CHAIR_M.seatW / CHAIR_BOX_M);
  let z = 0;
  for (const s of tableScales) if (s > 0 && Number.isFinite(s)) z = Math.max(z, CHAIR_MIN_PX / (seatPx * s));
  return z;
}

/**
 * How the plan OPENS, on every step and every surface (Guests on a phone, an iPad, a desktop, a shop's Spaces). Takes
 * `fitRoom`'s input, plus:
 *   · `ppm` — the room's pixels a metre at zoom 1;
 *   · `tableShortSidesM` — each table's short side, chairs in, in metres (none = an empty room);
 *   · `focus` — the stage's centre in the room's pixels, or null when there is no stage;
 *   · `tables` — the tables' boxes, in the room's pixels.
 * A room whose every table is already a 44 px tap at Fit, or that holds no table, opens FITTED (`fitted`), exactly as Fit
 * draws it. Otherwise it opens with the room's WIDTH across the free floor, its STAGE END against the top (or the
 * bottom, when the stage stands at the far wall; the tables' middle with no stage) — but zoomed out as far as it takes
 * for every table to stay in view (the drawing opens on all twelve). A room too wide for its tables to
 * be tapped at its width opens closer — at the readable scale, never past twice its width fit — centred across on the
 * stage (or the tables). Never farther than Fit; never more than a 16 px margin of floor past a wall.
 */
export function openRoom(
  input: Parameters<typeof fitRoom>[0] & {
    ppm: number;
    tableShortSidesM: readonly number[];
    focus: { x: number; y: number } | null;
    tables: ReadonlyArray<{ minX: number; minY: number; maxX: number; maxY: number }>;
  },
): { zoom: number; x: number; y: number; fitted: boolean } {
  const fit = fitRoom(input);
  if (input.tableShortSidesM.length === 0 || !(input.ppm > 0)) return { ...fit, fitted: true };
  const tapZoom = readablePpm(input.tableShortSidesM) / input.ppm;
  if (fit.zoom >= tapZoom) return { ...fit, fitted: true };
  const { room, cell } = input;
  const it = { top: 0, right: 0, bottom: 0, left: 0, ...input.inset };
  const freeW = Math.max(1, cell.width - it.left - it.right);
  const freeH = Math.max(1, cell.height - it.top - it.bottom);
  // What must stay reachable: the walls and anything standing past them.
  let minX = 0;
  let minY = 0;
  let maxX = room.width;
  let maxY = room.height;
  for (const b of input.also ?? []) {
    if (![b.minX, b.minY, b.maxX, b.maxY].every(Number.isFinite)) continue;
    minX = Math.min(minX, b.minX);
    minY = Math.min(minY, b.minY);
    maxX = Math.max(maxX, b.maxX);
    maxY = Math.max(maxY, b.maxY);
  }
  const pad = input.pad ?? 0.06;
  const stage = input.focus;
  const ts = input.tables.filter((b) => [b.minX, b.minY, b.maxX, b.maxY].every(Number.isFinite));
  const tMinY = ts.length ? Math.min(...ts.map((b) => b.minY)) : 0;
  const tMaxY = ts.length ? Math.max(...ts.map((b) => b.maxY)) : room.height;
  const tablesMid = ts.length
    ? { x: (Math.min(...ts.map((b) => b.minX)) + Math.max(...ts.map((b) => b.maxX))) / 2, y: (tMinY + tMaxY) / 2 }
    : { x: room.width / 2, y: room.height / 2 };
  const stageTop = !!stage && stage.y <= (minY + maxY) / 2;
  // The room's width across the free floor…
  const widthZoom = (freeW / Math.max(1, maxX - minX)) * (1 - pad);
  // …but never so close that a table falls out of view: from the stage's wall to the farthest table (no stage: the
  // tables' own span) stays in the free height.
  const spanY = !stage ? tMaxY - tMinY : stageTop ? tMaxY - minY : maxY - tMinY;
  const tablesZoom = (freeH / Math.max(1, spanY)) * (1 - pad);
  let zoom = Math.min(widthZoom, tablesZoom);
  // A room too WIDE for its tables to be tapped at its width (a 40 m hall on a phone) opens closer: readable, at most
  // twice its width fit.
  if (zoom < tapZoom && widthZoom < tapZoom && widthZoom <= tablesZoom) zoom = Math.min(tapZoom, 2 * widthZoom);
  if (input.maxZoom !== undefined) zoom = Math.min(input.maxZoom, zoom);
  if (zoom <= fit.zoom) return { ...fit, fitted: true };
  const margin = 16 / zoom;
  const halfW = freeW / 2 / zoom;
  const halfH = freeH / 2 / zoom;
  // Kept on the room: a span that fits is centred; one that does not shows no more than the margin past a wall.
  const keep = (c: number, half: number, lo: number, hi: number) =>
    hi - lo + 2 * margin <= 2 * half ? (lo + hi) / 2 : Math.max(lo - margin + half, Math.min(hi + margin - half, c));
  const cx = keep(stage ? stage.x : tablesMid.x, halfW, minX, maxX);
  // The stage end against the top — or against the bottom when the stage stands past the room's middle.
  const wantY = !stage ? tablesMid.y : stageTop ? minY - margin + halfH : maxY + margin - halfH;
  const cy = keep(wantY, halfH, minY, maxY);
  const midX = it.left + freeW / 2 - room.left;
  const midY = it.top + freeH / 2 - room.top;
  return { zoom, x: midX - zoom * cx, y: midY - zoom * cy, fitted: false };
}
