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
 *      drawn after it;
 *   6. a door's word pushed off the plan into the paper's edge (a left-wall Service door printed its word 8 pt from the
 *      edge, where an office printer cannot reach: "ERVICE"), or into the names beside the plan;
 *   7. a round booth printed across its length when 2D draws (and clears tables around) a circle across its width.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument, PDFPage, StandardFonts } from 'pdf-lib';
import { FLOOR_PIECES, STANDING_TABLE_M } from '@/lib/seat-plan-engine';
import { DEFAULT_FLOOR_PLAN, type FloorPlanRow } from '@/lib/seating';
import { stripComments } from '@/lib/strip-comments';
import { A3_LANDSCAPE, buildSeatingPdf, venuePartsPrint } from './seating-pdf';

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

type Op = { op: 'text'; text: string; x: number; y: number; size: number } | { op: 'fill'; x0: number; y0: number; x1: number; y1: number; round?: true };

/** Every word page 1 draws and every filled shape, in drawing order (page y is up). */
async function drawnOps(
  floorPlan: FloorPlanRow,
  booths: Parameters<typeof buildSeatingPdf>[0]['booths'],
  guests: Parameters<typeof buildSeatingPdf>[0]['guests'] = [],
): Promise<Op[]> {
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
    if (this === page && o.color) ops.push({ op: 'fill', x0: x - rx, y0: y - ry, x1: x + rx, y1: y + ry, round: true });
    return saved.drawEllipse.call(this, o);
  };
  try {
    await buildSeatingPdf({
      mode: 'moodboard',
      appUrl: 'https://example.test',
      event: { display_name: 'Ana & Ben', slug: null, event_date: '2026-12-12', monogram_text: 'A · B', monogram_color: '#a8843f' },
      tables: [],
      assignments: [],
      guests,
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

/** The sheet's own margin (seating-pdf.ts `MARGIN`): an office A3 printer cannot reach the outer ~12 pt of the paper. */
const PAPER_MARGIN = 34;

test('6 · a door’s word printed outside its wall stays on the paper and clear of the names beside the plan', async () => {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  // A wide hall (the plan is as wide as the page lets it be), a Service door on each side wall, and one on the front
  // wall right by its corner; one unseated guest puts the names column beside the plan.
  for (const [w, d] of [
    [40, 15],
    [20, 30],
  ] as const) {
    const fp = {
      ...DEFAULT_FLOOR_PLAN,
      venue_width_m: w,
      venue_length_m: d,
      dance_enabled: false,
      cocktail_enabled: false,
      doors: [
        { id: 'l', kind: 'service', room: 'hall', wall: 'left', at: 50, widthM: 2 },
        { id: 'r', kind: 'service', room: 'hall', wall: 'right', at: 50, widthM: 2 },
        { id: 't', kind: 'service', room: 'hall', wall: 'top', at: 2, widthM: 0.8 },
      ],
      tunnels: [],
      hall_sections: { dividers: [{ id: 'a', at: 30, open: true }], names: ['West', 'East'] },
      standing_tables: [],
      trusses: [],
    } as FloorPlanRow;
    const ops = await drawnOps(fp, [], [{ guest_id: 'g1', name: 'Lola Remedios', role: null, rsvp_status: 'attending' }]);
    const texts = ops.flatMap((o) => (o.op === 'text' ? [o] : []));
    const services = texts.filter((o) => o.text === 'SERVICE');
    assert.equal(services.length, 3, `${w} × ${d} m: a Service door lost its word`);
    for (const o of texts) {
      assert.ok(o.x >= PAPER_MARGIN - 0.01, `${w} × ${d} m: "${o.text}" starts ${o.x.toFixed(1)} pt from the paper’s edge — off the printable sheet`);
    }
    // The names column starts with the unseated box; no door word reaches into the gap before it.
    const names = texts.find((o) => o.text.startsWith('UNSEATED'));
    assert.ok(names, 'the unseated box is not beside the plan');
    for (const o of services) {
      const right = o.x + bold.widthOfTextAtSize(o.text, o.size);
      assert.ok(right <= names.x - 14, `${w} × ${d} m: a Service door’s word ends ${(names.x - right).toFixed(1)} pt from the names beside the plan`);
    }
  }
});

test('7 · a round booth prints across its width, the one size 2D draws it at', async () => {
  const fp = { ...DEFAULT_FLOOR_PLAN, venue_width_m: 30, venue_length_m: 20, dance_enabled: false, cocktail_enabled: false } as FloorPlanRow;
  const booth = { label: 'Buffet', event_vendor_id: 'v1', zone: 'reception', width_m: 2, shape: 'round' } as const;
  const ops = await drawnOps(fp, [
    { ...booth, booth_id: 'b1', x_pos: 30, y_pos: 50, length_m: 2 },
    // A buffet line (2 m wide, 4 m long) switched to Round: still a 2 m circle, as 2D draws and clears it.
    { ...booth, booth_id: 'b2', x_pos: 70, y_pos: 50, length_m: 4 },
  ]);
  // The round shapes on the plan: between the header (its monogram is a circle) and the footer (its seat key).
  const bodyTop = A3_LANDSCAPE.h - PAPER_MARGIN - 74;
  const bodyBottom = PAPER_MARGIN + 30;
  const circles = ops.flatMap((o) => (o.op === 'fill' && o.round && o.y1 < bodyTop && o.y0 > bodyBottom ? [{ w: o.x1 - o.x0, h: o.y1 - o.y0 }] : []));
  assert.equal(circles.length, 2, 'the two round booths are not both on the sheet');
  for (const c of circles) assert.ok(Math.abs(c.w - c.h) < 1e-6, 'a round booth prints as an oval');
  assert.ok(Math.abs(circles[0]!.w - circles[1]!.w) < 1e-6, `a 2 × 4 m round booth prints ${(circles[1]!.w / circles[0]!.w).toFixed(2)}× the 2 m circle 2D draws`);
});

test('8 · a booth pushed against a door never covers the door or its word: doors print last', async () => {
  // Cale-Ice's real plan: a booth stands in front of each of its three Service doors, and the A3 printed all three
  // "SERVICE" words under them. A booth 4 × 2 m against the top wall, over the Service door at 92 %.
  const ops = await drawnOps(PARTS, [
    { booth_id: 'b1', label: 'Bar', x_pos: 92, y_pos: (1 / HALL_D) * 100, event_vendor_id: 'v1', zone: 'reception', width_m: 4, length_m: 2, shape: 'rect' },
  ]);
  const service = ops.findIndex((o) => o.op === 'text' && o.text === 'SERVICE');
  assert.ok(service >= 0, '"SERVICE" is not on the sheet');
  const word = ops[service] as Extract<Op, { op: 'text' }>;
  const px = word.x + word.size * 0.3;
  const py = word.y + word.size * 0.35;
  const over = ops.slice(service + 1).find((q) => q.op === 'fill' && px >= q.x0 && px <= q.x1 && py >= q.y0 && py <= q.y1);
  assert.equal(over, undefined, '"SERVICE" is printed under the booth in front of its door');
  assert.ok(service > ops.findIndex((o) => o.op === 'text' && o.text === 'BAR'), 'a door prints before the booth in front of it');
});

test('9 · the sheet says the room size once', async () => {
  const ops = await drawnOps({ ...ROOM, venue_width_m: 42.93, venue_length_m: 14.7 } as FloorPlanRow, []);
  const head = ops.find((o) => o.op === 'text' && o.text.includes('m room'));
  assert.ok(head && head.op === 'text', 'the summary line is not on the sheet');
  assert.equal(head.text.split('42.93 × 14.7 m').length - 1, 1, `the size is printed twice: "${head.text}"`);
});
