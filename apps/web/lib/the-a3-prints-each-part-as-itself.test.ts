/**
 * 🖨 THE A3 SEAT PLAN PRINTS EACH VENUE PART AS ITSELF, WHOLE AND UNCOVERED (drawing `seat_plan_venue_parts_2026-12-05`:
 * "Sections, doors, standing tables and the tunnel print on the A3 sheet"; owner 6 Dec 2026, "allow to add … chairs,
 * stand tables, coffee table (for hotels)").
 *
 * What fails here if somebody breaks it:
 *   1. a coffee table or a loose chair printed as a round standing table — every piece is the engine's own size and
 *      shape (`floorPieceOf`), and none carries a seat number;
 *   2. a tunnel printed after the doors (a door's word under its tunnel's mouth — shot 14 of #8780: "MAIN" hidden);
 *   3. a 3D room or the print that sizes a piece itself instead of through `floorPieceOf` (so a turned coffee table,
 *      when it comes, would draw one way in 2D and another here);
 *   4. a word on the sheet cut short ("SERV…" on a 2 m Service door, "SE…" in a round booth) or covered by a part
 *      drawn after it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFPage } from 'pdf-lib';
import { FLOOR_PIECES, STANDING_TABLE_M } from '@/lib/seat-plan-engine';
import { DEFAULT_FLOOR_PLAN, type FloorPlanRow } from '@/lib/seating';
import { stripComments } from '@/lib/strip-comments';
import { buildSeatingPdf, venuePartsPrint } from './seating-pdf';

const HALL_D = 18;
const FOYER_D = 8;
/** A Cale-Ice-like room (hall 54 × 18 m, Foyer 54 × 8 m under its front wall), the drawing's own sample. */
const ROOM: FloorPlanRow = {
  ...DEFAULT_FLOOR_PLAN,
  venue_width_m: 54,
  venue_length_m: HALL_D,
  cocktail_enabled: true,
  cocktail_label: 'Foyer',
  cocktail_x: 50,
  cocktail_y: 100 + (FOYER_D / 2 / HALL_D) * 100,
  cocktail_w: 100,
  cocktail_h: (FOYER_D / HALL_D) * 100,
  stage_x: 50,
  stage_y: 8,
  stage_w: (10 / 54) * 100,
  stage_h: (3 / HALL_D) * 100,
};
const PARTS: FloorPlanRow = {
  ...ROOM,
  doors: [
    { id: 'hall-main', kind: 'main', room: 'hall', wall: 'bottom', at: 50, widthM: 3 },
    { id: 'foyer-west', kind: 'main', room: 'second', wall: 'left', at: 50, widthM: 2 },
    { id: 'svc', kind: 'service', room: 'hall', wall: 'top', at: 92, widthM: 2 },
  ],
  tunnels: [{ id: 't1', doorId: 'hall-main', side: 'in', widthM: 3, lengthM: 6 }],
  hall_sections: { dividers: [{ id: 'dv1', at: 100 / 3, open: true }, { id: 'dv2', at: 200 / 3, open: false }], names: ['Quezon 3', 'Quezon 2', 'Quezon 1'] },
  standing_tables: [
    { id: 's1', x: 22, y: 118 },
    { id: 'c1', x: 30, y: 126, kind: 'coffee' },
    { id: 'ch1', x: 70, y: 118, kind: 'chair' },
  ],
  trusses: [{ id: 'tr1', x: 50, y: 46, widthM: 12, lengthM: 10, from: 'standard' }],
} as FloorPlanRow;

test('1 · each free-standing piece prints at the engine’s own size and shape — never a seat', () => {
  assert.equal(venuePartsPrint(ROOM), null, 'a plan that never saved a part no longer prints exactly as before');
  const p = venuePartsPrint(PARTS)!;
  const pieces = p.els.filter((e) => e.piece);
  assert.deepEqual(
    pieces.map((e) => [e.piece, e.w, e.h, Boolean(e.round)]),
    [
      ['standing', STANDING_TABLE_M, STANDING_TABLE_M, true],
      ['coffee', FLOOR_PIECES.coffee.w, FLOOR_PIECES.coffee.l, false],
      ['chair', FLOOR_PIECES.chair.w, FLOOR_PIECES.chair.l, false],
    ],
    'a coffee table or a chair prints as a round standing table',
  );
  assert.ok(pieces.every((e) => e.label === ''), 'a piece prints a number or a name, as if it were a table');
});

test('2 · every tunnel prints before every door, as two open side walls', () => {
  const els = venuePartsPrint(PARTS)!.els;
  const lastTunnel = Math.max(...els.map((e, i) => (e.tunnel ? i : -1)));
  const firstDoor = els.findIndex((e) => e.door);
  assert.ok(lastTunnel >= 0 && firstDoor > lastTunnel, 'a door prints under its tunnel’s mouth');
  // From a front-wall door the walk runs down the page: its walls are the two long sides.
  assert.deepEqual(els.find((e) => e.tunnel)!.tunnel, { along: 'y' });
});

test('3 · the 3D and the print size a piece only through the engine’s floorPieceOf', () => {
  for (const f of ['lib/venue-parts-3d.ts', 'lib/seating-pdf.ts']) {
    const src = stripComments(readFileSync(join(__dirname, '..', f), 'utf8'));
    assert.match(src, /floorPieceOf\((s|st)\)/, `${f} no longer reads each piece through floorPieceOf`);
    assert.doesNotMatch(src, /STANDING_TABLE_M/, `${f} sizes a piece itself — a coffee table becomes a 0.8 m disc again`);
  }
});

type Op = { op: 'text'; text: string; x: number; y: number; size: number } | { op: 'fill'; x0: number; y0: number; x1: number; y1: number };

/** Every word page 1 draws and every filled shape, in drawing order (page y is up). */
async function drawnOps(floorPlan: FloorPlanRow, booths: Parameters<typeof buildSeatingPdf>[0]['booths']): Promise<Op[]> {
  const ops: Op[] = [];
  let page: PDFPage | null = null;
  const P = PDFPage.prototype;
  const saved = { drawText: P.drawText, drawRectangle: P.drawRectangle, drawEllipse: P.drawEllipse };
  P.drawText = function (this: PDFPage, text, o = {}) {
    page ??= this;
    if (this === page) ops.push({ op: 'text', text, x: o.x ?? 0, y: o.y ?? 0, size: o.size ?? 0 });
    return saved.drawText.call(this, text, o);
  };
  P.drawRectangle = function (this: PDFPage, o = {}) {
    page ??= this;
    const x = o.x ?? 0;
    const y = o.y ?? 0;
    if (this === page && o.color) ops.push({ op: 'fill', x0: x, y0: y, x1: x + (o.width ?? 0), y1: y + (o.height ?? 0) });
    return saved.drawRectangle.call(this, o);
  };
  P.drawEllipse = function (this: PDFPage, o = {}) {
    page ??= this;
    const x = o.x ?? 0;
    const y = o.y ?? 0;
    const rx = Number(o.xScale ?? 0);
    const ry = Number(o.yScale ?? 0);
    if (this === page && o.color) ops.push({ op: 'fill', x0: x - rx, y0: y - ry, x1: x + rx, y1: y + ry });
    return saved.drawEllipse.call(this, o);
  };
  try {
    await buildSeatingPdf({
      mode: 'moodboard',
      appUrl: 'https://example.test',
      event: { display_name: 'Ana & Ben', slug: null, event_date: '2026-12-12', monogram_text: 'A · B', monogram_color: '#a8843f' },
      tables: [],
      assignments: [],
      guests: [],
      floorPlan,
      booths,
      signs: [],
      coupleRoles: new Set(),
      palette: [],
      logoPng: null,
    });
  } finally {
    Object.assign(P, saved);
  }
  return ops;
}

test('4 · on the sheet every part’s word is whole, and nothing drawn after it covers it', async () => {
  const ops = await drawnOps(PARTS, [
    // An unbooked round booth: its word is SETNAYAN (shot 14 printed "SE…").
    { booth_id: 'b1', label: 'Cake', x_pos: 40, y_pos: 118, event_vendor_id: null, zone: 'cocktail', width_m: 3, length_m: 3, shape: 'round' },
    // A buffet line down the side wall, 1.5 m across: its word reads up its length.
    { booth_id: 'b2', label: 'Buffet', x_pos: 3, y_pos: 50, event_vendor_id: 'v1', zone: 'reception', width_m: 1.5, length_m: 11, shape: 'rect' },
  ]);
  const words = ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));
  const cut = words.filter((w) => w.includes('…'));
  assert.deepEqual(cut, [], `a word on the plan is cut: ${cut.join(', ')}`);
  for (const w of ['SERVICE', 'MAIN', 'TUNNEL', 'SETNAYAN', 'BUFFET', 'TRUSS', 'QUEZON 3', 'QUEZON 2', 'QUEZON 1', 'FOYER']) {
    assert.ok(words.includes(w), `"${w}" is not on the sheet whole`);
  }
  // Nothing filled is drawn over a door's or the tunnel's word after it (the tunnel's paper once hid "MAIN").
  ops.forEach((o, i) => {
    if (o.op !== 'text' || !['MAIN', 'SERVICE', 'TUNNEL'].includes(o.text)) return;
    // The middle of its first letter (a word is drawn from its baseline; its letters stand ~0.7 of its size).
    const px = o.x + o.size * 0.3;
    const py = o.y + o.size * 0.35;
    const over = ops.slice(i + 1).find((q) => q.op === 'fill' && px >= q.x0 && px <= q.x1 && py >= q.y0 && py <= q.y1);
    assert.equal(over, undefined, `"${o.text}" is covered by a part drawn after it`);
  });
});

test('5 · a plan that never saved a part prints its Entrance and Service door as before', async () => {
  const ops = await drawnOps({ ...ROOM, entrance_enabled: true, entrance_kind: 'tunnel', entrance_depth_m: 4, service_entrance_enabled: true }, []);
  const words = ops.flatMap((o) => (o.op === 'text' ? [o.text] : []));
  assert.ok(words.includes('WALK-THROUGH') && words.includes('SERVICE'), 'an older plan lost its Entrance or Service door');
  assert.ok(!words.includes('MAIN') && !words.includes('TUNNEL'), 'an older plan prints parts it never saved');
});
