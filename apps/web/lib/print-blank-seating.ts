/**
 * lib/print-blank-seating.ts — ✍ THE BLANK SEATING SHEET, as `PrintDoc` pages (pure: no pdf-lib, no I/O).
 *
 * Owner 14 Dec 2026, verbatim: *"is there a way to print the seatplan with blanks so i can list it?"* Approved drawing:
 * `build-sessions/2026-12-15-blank-seating-sheet/` (board-1 … board-5). One more free print from the seat plan:
 *
 *   PAGE 1   the room — stage, dance floor, doors, every table with its chairs and the name it shows — so a person can find a
 *            table, and an index saying which page lists each table;
 *   PAGE 2+  a box per table (linked tables one box, the sweetheart a 2-line box) with ONE numbered line per chair a person can
 *            sit on (a removed chair prints no line), to write the names in by hand. Six 12-seat tables a page (3 rows × 2);
 *            a serpentine, or any table of 13 to 24, takes a full row in two columns; 25 or more continues in the next row.
 *
 * "With names so far" prints a seated guest's name on the line of their own chair; an empty chair keeps its blank line, so a
 * blank sheet and a named sheet lie side by side. Nothing else moves.
 *
 * THE ONE SOURCE OF LINES is the seat plan's own roster (`seatPlanPrintModel`, lib/seat-plan-print.ts): a box's lines are
 * `roster`, in order — so the serpentine walking-order fix flows through here untouched. The page is the report's own
 * (lib/print-report.ts: its title block, running head and foot, its margins and type), sized to the paper picked
 * (`SHARE_PDF_DOCUMENT_PAPERS`: A4 · Letter · Long bond). Black and grey only: the box edges and the write-on lines are solid
 * 0.75 pt black, so a cheap copier loses nothing. Every page carries the Setnayan line once (`brandUtilityPage`).
 */
import { brandUtilityPage, drawText, measure, wrap, type PrintDoc, type PrintOp } from '@/lib/print-layout';
import { PT_PER_MM } from '@/lib/print-pieces';
import { REPORT_INK, REPORT_MARGIN, REPORT_MUTED, REPORT_RULE, reportPage, reportPageFoot, reportRunningHead, reportTitleBlock } from '@/lib/print-report';
import { formatCount } from '@/lib/format-number';
import { GUEST_NAMES_NOT_GIVEN } from '@/lib/guest-names-not-given';
import {
  M_PER_PX,
  defaultTablePosition,
  parseSerpentineSides,
  roomBoxM,
  rotatePoint,
  shapeHintFor,
  tableGeometry,
  type EventTableRow,
  type FloorPlanRow,
} from '@/lib/seating';
import { doorCentreM, doorWidthM, relayJoinedSets, serpentineSeatsOf, venueRoomsOf, withUnitSeats } from '@/lib/seat-plan-engine';
import { savedVenueParts } from '@/lib/venue-parts-3d';
import { partSizeOf } from '@/lib/seat-plan-part-size';
import { unitPlanNames, type SeatPlanPrintModel, type SeatPlanPrintUnit } from '@/lib/seat-plan-print';
import { storedPoseM, unitChairs } from '@/lib/seat-plan-engine/chair-order';

import { BLANK_SEATING_NAME } from '@/lib/print-blank-seating-words';
export { BLANK_SEATING_NAME, BLANK_SEATING_NAMES_WORDS } from '@/lib/print-blank-seating-words';

/* ── What the sheet is handed ─────────────────────────────────────────────────────────────────────────────────────────── */

export type BlankSeatingUnit = {
  /** The box's heading — the unit's own name ("Table 1A", a linked unit's shared name). */
  label: string;
  /** The short name it wears on the room and in the index ("1A", "1 + 2"). */
  short: string;
  /** One entry per chair a person can sit on, in the seat plan's order: a seated guest's name, or null. */
  roster: ReadonlyArray<string | null>;
  sweetheart: boolean;
  serpentine: boolean;
};

/** A part of the room, in metres (its centre and size; y down, as the 2D plan). */
export type BlankSeatingPart = { cx: number; cy: number; w: number; h: number; label: string; dashed?: boolean; fill?: boolean; round?: boolean };
/** A table on the room, in metres: its body (a circle, or a closed outline) and its chairs' centres. */
export type BlankSeatingTable = {
  body: { kind: 'circle'; cx: number; cy: number; r: number } | { kind: 'poly'; pts: ReadonlyArray<{ x: number; y: number }> };
  chairs: ReadonlyArray<{ x: number; y: number }>;
};
/** The room for page 1, in metres — built by `blankSeatingRoom` from the same readers the A3 seat plan uses. */
export type BlankSeatingRoom = {
  w: number;
  d: number;
  parts: BlankSeatingPart[];
  tables: BlankSeatingTable[];
  /** One name per unit, where the unit stands (a linked unit's at the middle of its tables); `size` = the room it has, metres. */
  names: Array<{ x: number; y: number; text: string; room: number; tag: boolean }>;
  /** 🪑 A serpentine's two ends: a small "1" beside its chair 1 and its last number beside its last chair (the box's lines). */
  ends?: Array<{ x: number; y: number; text: string }>;
};

export type BlankSeatingInput = {
  /** The event's name — the title, and the running head with "Blank seating sheet". */
  title: string;
  /** The date line, or null. "· Blank seating sheet" is added here. */
  dateLabel: string | null;
  /** The sheet in points, portrait (`sheetPoints`). */
  paper: { w: number; h: number };
  units: ReadonlyArray<BlankSeatingUnit>;
  /** "With names so far" — a seated guest's name on their chair's line. */
  names: boolean;
  /** 🙈 Printed by a helper not given the guest list: Blank lines only, whatever was asked, and one line saying why. */
  namesWithheld?: boolean;
  room: BlankSeatingRoom | null;
};

/* ── The grid ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */

const MM = PT_PER_MM;
const MARGIN = REPORT_MARGIN;
/** The write-on lines and the box edges: solid black, 0.75 pt (board-4's black-and-white check). */
const LINE_PT = 0.75;
const BLACK = REPORT_INK;
const GREY_FILL = '#ececec';
/** Rows a page; a row holds two boxes, or one wide one. */
const ROWS = 3;
/** A column holds at most this many lines: six 12-seat tables a page. */
export const LINES_PER_COLUMN = 12;
/** Lines never sit more than 8 mm apart. */
const MAX_PITCH = 8 * MM;
const GAP = 3 * MM;
const BOX_HEAD = 22;
const BOX_FOOT = 8;
const NUM_W = 14;
/** How far past a serpentine's end chair its "1" / last number stands, metres. */
const END_LABEL_OUT_M = 0.42;

/** One box as it lands: its unit, which of the unit's lines it holds, and its place. */
export type BlankSeatingBox = {
  unit: number;
  /** The first line's index in the unit's roster, and how many lines this box holds. */
  from: number;
  count: number;
  /** Lines down a column (the box's second column holds the rest). */
  perColumn: number;
  wide: boolean;
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
  pitch: number;
  /** "(continued)" — a unit of 25 or more chairs runs into the next row. */
  continued: boolean;
};

/** The boxes a unit takes: one half-row box of up to 12, else full-row boxes of up to 24 in two columns. */
function chunksOf(u: BlankSeatingUnit): Array<{ from: number; count: number; wide: boolean }> {
  const n = u.roster.length;
  if (!u.serpentine && n <= LINES_PER_COLUMN) return [{ from: 0, count: n, wide: false }];
  const out: Array<{ from: number; count: number; wide: boolean }> = [];
  for (let from = 0; from < Math.max(1, n); from += LINES_PER_COLUMN * 2) out.push({ from, count: Math.min(LINES_PER_COLUMN * 2, n - from), wide: true });
  return out;
}

/**
 * 📐 Where every box lands, page by page, in the plan's own unit order (pages counted from 2 — page 1 is the room). A row holds two
 * boxes or one wide one; a wide box after a lone half box starts the next row, so the order is never shuffled.
 */
export function blankSeatingBoxes(units: ReadonlyArray<BlankSeatingUnit>, paper: { w: number; h: number }): BlankSeatingBox[] {
  const W = paper.w;
  const top = MARGIN + 16;
  const bottom = paper.h - MARGIN - 18;
  const rowH = (bottom - top - GAP * (ROWS - 1)) / ROWS;
  const fullW = W - MARGIN * 2;
  const halfW = (fullW - GAP) / 2;
  const lineRoom = rowH - BOX_HEAD - BOX_FOOT;
  const boxes: BlankSeatingBox[] = [];
  let page = 2;
  let row = 0;
  let half = 0; // 0: the row is empty · 1: its left half is taken
  const nextRow = () => {
    half = 0;
    row += 1;
    if (row >= ROWS) {
      row = 0;
      page += 1;
    }
  };
  units.forEach((u, unit) => {
    const chunks = chunksOf(u);
    chunks.forEach((c, ci) => {
      if (c.wide && half === 1) nextRow();
      const perColumn = c.wide ? Math.max(1, Math.ceil(c.count / 2)) : Math.max(1, c.count);
      const pitch = Math.min(MAX_PITCH, lineRoom / perColumn);
      const h = BOX_HEAD + perColumn * pitch + BOX_FOOT;
      const y = top + row * (rowH + GAP);
      const x = c.wide || half === 0 ? MARGIN : MARGIN + halfW + GAP;
      boxes.push({ unit, from: c.from, count: c.count, perColumn, wide: c.wide, page, x, y, w: c.wide ? fullW : halfW, h, pitch, continued: ci > 0 });
      if (c.wide || half === 1) nextRow();
      else half = 1;
    });
  });
  return boxes;
}

/** What the sheet counts: its table boxes (units), its lines (chairs a person can sit on) and, with names, the names printed. */
export function blankSeatingCounts(units: ReadonlyArray<BlankSeatingUnit>): { boxes: number; lines: number; tables: number; sweetheart: number; named: number } {
  return {
    boxes: units.length,
    lines: units.reduce((n, u) => n + u.roster.length, 0),
    tables: units.filter((u) => !u.sweetheart).length,
    sweetheart: units.filter((u) => u.sweetheart).length,
    named: units.reduce((n, u) => n + u.roster.filter((x) => x !== null).length, 0),
  };
}

/** "27 tables and the sweetheart table · 342 seats · a numbered line for every chair" — the summary under the title. */
export function blankSeatingSummary(units: ReadonlyArray<BlankSeatingUnit>, mode: 'blank' | 'names' | 'withheld'): string {
  const c = blankSeatingCounts(units);
  const tables = `${formatCount(c.tables)} ${c.tables === 1 ? 'table' : 'tables'}${c.sweetheart > 0 ? ' and the sweetheart table' : ''}`;
  const seats = `${formatCount(c.lines)} ${c.lines === 1 ? 'seat' : 'seats'}`;
  const tail = mode === 'names' ? `${formatCount(c.named)} ${c.named === 1 ? 'name' : 'names'} so far` : mode === 'withheld' ? GUEST_NAMES_NOT_GIVEN : 'a numbered line for every chair';
  return `${tables} · ${seats} · ${tail}`;
}

/* ── The drawing ──────────────────────────────────────────────────────────────────────────────────────────────────────── */

function drawBox(ops: PrintOp[], b: BlankSeatingBox, u: BlankSeatingUnit, showNames: boolean, withheld: boolean) {
  ops.push({ t: 'rect', x: b.x, y: b.y, w: b.w, h: b.h, stroke: BLACK, sw: LINE_PT });
  const inner = b.w - 12;
  // The corner: its seats, what kind it is, and — with names — how many are still open.
  const n = u.roster.length;
  const open = u.roster.filter((x) => x === null).length;
  const corner = [
    `${formatCount(n)} ${n === 1 ? 'seat' : 'seats'}`,
    u.sweetheart ? 'sweetheart' : null,
    u.serpentine ? 'serpentine' : null,
    b.continued ? 'continued' : null,
    showNames && !withheld ? (open === 0 ? 'full' : `${formatCount(open)} open`) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const cornerW = drawText([], corner, 0, 0, { font: 'poppinsMedium', size: 6.8, color: REPORT_MUTED, caps: true, tracking: 0.08 });
  drawText(ops, corner, b.x + b.w - 6, b.y + 14, { font: 'poppinsMedium', size: 6.8, color: REPORT_MUTED, align: 'right', caps: true, tracking: 0.08 });
  drawText(ops, u.label, b.x + 6, b.y + 15, { font: 'cardoBold', size: 12, color: BLACK, maxWidth: Math.max(30, inner - cornerW - 10) });
  ops.push({ t: 'rect', x: b.x + 6, y: b.y + 19, w: inner, h: LINE_PT, fill: BLACK });

  const cols = b.wide ? 2 : 1;
  const colGap = 12;
  const colW = (inner - colGap * (cols - 1)) / cols;
  for (let i = 0; i < b.count; i++) {
    const col = Math.floor(i / b.perColumn);
    const row = i % b.perColumn;
    const x = b.x + 6 + col * (colW + colGap);
    const base = b.y + BOX_HEAD + (row + 1) * b.pitch - 2;
    const seatNo = b.from + i + 1;
    drawText(ops, formatCount(seatNo), x + NUM_W - 3, base - 1, { font: 'poppins', size: 6.8, color: BLACK, align: 'right' });
    ops.push({ t: 'rect', x: x + NUM_W, y: base, w: colW - NUM_W, h: LINE_PT, fill: BLACK });
    const name = showNames && !withheld ? u.roster[b.from + i] : null;
    if (name) drawText(ops, name, x + NUM_W + 3, base - 3, { font: 'poppinsMedium', size: 9, color: BLACK, maxWidth: colW - NUM_W - 6 });
  }
  if (b.count === 0) drawText(ops, 'No chairs at this table yet', b.x + 6, b.y + BOX_HEAD + 12, { font: 'poppins', size: 8, color: REPORT_MUTED });
}

/** Page 1's room, drawn as plain line ops inside `area` — returns nothing; every mark stays in the area. */
function drawRoom(ops: PrintOp[], room: BlankSeatingRoom, area: { x: number; y: number; w: number; h: number }) {
  let minX = 0;
  let minY = 0;
  let maxX = room.w;
  let maxY = room.d;
  const grow = (x0: number, y0: number, x1: number, y1: number) => {
    minX = Math.min(minX, x0);
    minY = Math.min(minY, y0);
    maxX = Math.max(maxX, x1);
    maxY = Math.max(maxY, y1);
  };
  const CHAIR_M = 0.24;
  for (const p of room.parts) grow(p.cx - p.w / 2, p.cy - p.h / 2, p.cx + p.w / 2, p.cy + p.h / 2);
  for (const t of room.tables) {
    for (const c of t.chairs) grow(c.x - CHAIR_M, c.y - CHAIR_M, c.x + CHAIR_M, c.y + CHAIR_M);
    if (t.body.kind === 'circle') grow(t.body.cx - t.body.r, t.body.cy - t.body.r, t.body.cx + t.body.r, t.body.cy + t.body.r);
    else for (const q of t.body.pts) grow(q.x, q.y, q.x, q.y);
  }
  const pad = 4;
  const k = Math.min((area.w - pad * 2) / Math.max(0.1, maxX - minX), (area.h - pad * 2) / Math.max(0.1, maxY - minY));
  const ox = area.x + (area.w - (maxX - minX) * k) / 2;
  const oy = area.y + (area.h - (maxY - minY) * k) / 2;
  const X = (xm: number) => ox + (xm - minX) * k;
  const Y = (ym: number) => oy + (ym - minY) * k;

  // The walls.
  ops.push({ t: 'rect', x: X(0), y: Y(0), w: room.w * k, h: room.d * k, stroke: BLACK, sw: 1 });
  for (const p of room.parts) {
    const fill = p.fill ? GREY_FILL : '#ffffff';
    if (p.round) ops.push({ t: 'circle', cx: X(p.cx), cy: Y(p.cy), r: (Math.min(p.w, p.h) * k) / 2, fill, stroke: BLACK, sw: LINE_PT, dash: p.dashed });
    else ops.push({ t: 'rect', x: X(p.cx - p.w / 2), y: Y(p.cy - p.h / 2), w: p.w * k, h: p.h * k, fill, stroke: BLACK, sw: LINE_PT, dash: p.dashed });
    if (p.label) {
      const size = Math.max(4.5, Math.min(6.5, p.h * k * 0.45));
      drawText(ops, p.label, X(p.cx), Y(p.cy) + size * 0.35, { font: 'poppinsMedium', size, color: REPORT_MUTED, align: 'center', caps: true, tracking: 0.1, maxWidth: Math.max(8, p.w * k - 4) });
    }
  }
  const chairR = Math.max(1.2, 0.2 * k);
  for (const t of room.tables) {
    if (t.body.kind === 'circle') ops.push({ t: 'circle', cx: X(t.body.cx), cy: Y(t.body.cy), r: t.body.r * k, fill: '#ffffff', stroke: BLACK, sw: LINE_PT });
    else {
      const d = t.body.pts.map((q, i) => `${i === 0 ? 'M' : 'L'} ${X(q.x).toFixed(2)} ${Y(q.y).toFixed(2)}`).join(' ') + ' Z';
      ops.push({ t: 'path', d, fill: '#ffffff', stroke: BLACK, sw: LINE_PT });
    }
    for (const c of t.chairs) ops.push({ t: 'circle', cx: X(c.x), cy: Y(c.y), r: chairR, fill: '#ffffff', stroke: BLACK, sw: 0.5 });
  }
  for (const n of room.names) {
    const size = n.tag ? 7 : Math.max(5, Math.min(10, n.room * k * 0.5));
    if (n.tag) {
      const tw = measure(n.text, 'poppinsMedium', size);
      ops.push({ t: 'rect', x: X(n.x) - tw / 2 - 3, y: Y(n.y) - size * 0.8, w: tw + 6, h: size * 1.5, fill: '#ffffff', stroke: BLACK, sw: 0.5 });
    }
    drawText(ops, n.text, X(n.x), Y(n.y) + size * 0.35, { font: 'poppinsMedium', size, color: BLACK, align: 'center', maxWidth: n.tag ? undefined : Math.max(10, n.room * k * 1.8) });
  }
  // 🪑 A serpentine's ends: where its numbered lines start ("1") and end (its last number) — small, beside the end chairs.
  for (const e of room.ends ?? []) {
    const size = Math.max(4.5, Math.min(6.5, 0.4 * k));
    drawText(ops, e.text, X(e.x), Y(e.y) + size * 0.35, { font: 'poppinsMedium', size, color: BLACK, align: 'center' });
  }
}

/**
 * ✍ THE SHEET. Page 1: the report's title block, the summary, the room and the index; pages 2 on: the boxes, under the report's
 * running head. Every page: "Page n of N" and the Setnayan line once.
 */
export function layoutBlankSeatingSheet(input: BlankSeatingInput): PrintDoc[] {
  const withheld = input.namesWithheld === true;
  const showNames = input.names && !withheld;
  const W = input.paper.w;
  const H = input.paper.h;
  const tableW = W - MARGIN * 2;
  const head = `${input.title} · ${BLANK_SEATING_NAME}`;
  const boxes = blankSeatingBoxes(input.units, input.paper);
  const pageCount = boxes.reduce((n, b) => Math.max(n, b.page), 1);

  // ── Page 1: the title block, the room, the index.
  const first = reportPage('blank-seating', input.paper).doc;
  const pages: PrintDoc[] = [first];
  const y = reportTitleBlock(
    first.ops,
    {
      title: input.title,
      subtitle: [input.dateLabel, BLANK_SEATING_NAME].filter(Boolean).join(' · '),
      summary: input.units.length > 0 ? blankSeatingSummary(input.units, withheld ? 'withheld' : showNames ? 'names' : 'blank') : null,
    },
    W,
  );
  const bottom = H - MARGIN - 18;
  // The index: "Page 2   1A · 1B · S · 1", three to a line.
  const byPage = new Map<number, string[]>();
  for (const b of boxes) {
    if (b.continued) continue;
    const list = byPage.get(b.page) ?? [];
    list.push(input.units[b.unit]!.short);
    byPage.set(b.page, list);
  }
  const colW = tableW / 3;
  const entries = [...byPage.entries()].map(([p, names]) => ({ head: `Page ${formatCount(p)}`, lines: wrap(names.join(' · '), 'poppins', 7.2, colW - 40) }));
  const indexRows: Array<typeof entries> = [];
  for (let i = 0; i < entries.length; i += 3) indexRows.push(entries.slice(i, i + 3));
  const indexH = input.units.length > 0 ? 18 + indexRows.reduce((h, r) => h + Math.max(...r.map((e) => e.lines.length)) * 9 + 3, 0) : 0;
  const roomBottom = bottom - indexH - (indexH ? 10 : 0);
  if (input.room && input.units.length > 0) drawRoom(first.ops, input.room, { x: MARGIN, y: y + 4, w: tableW, h: Math.max(60, roomBottom - y - 8) });
  else drawText(first.ops, 'No tables yet — make your room in Seat plan, then print this sheet.', MARGIN, y + 16, { font: 'poppins', size: 9, color: REPORT_MUTED, maxWidth: tableW });
  if (indexH) {
    let iy = roomBottom + 10;
    drawText(first.ops, 'Where each table is listed', MARGIN, iy, { font: 'poppinsMedium', size: 6.8, color: REPORT_MUTED, caps: true, tracking: 0.08 });
    first.ops.push({ t: 'rect', x: MARGIN, y: iy + 4, w: tableW, h: 0.6, fill: REPORT_RULE });
    iy += 16;
    for (const r of indexRows) {
      r.forEach((e, c) => {
        const x = MARGIN + c * colW;
        drawText(first.ops, e.head, x, iy, { font: 'poppinsMedium', size: 7.2, color: BLACK });
        e.lines.forEach((l, li) => drawText(first.ops, l, x + 36, iy + li * 9, { font: 'poppins', size: 7.2, color: BLACK }));
      });
      iy += Math.max(...r.map((e) => e.lines.length)) * 9 + 3;
    }
  }
  // ── Pages 2 on: the boxes.
  for (let p = 2; p <= pageCount; p++) {
    const doc = reportPage('blank-seating', input.paper).doc;
    reportRunningHead(doc.ops, head, W);
    for (const b of boxes) if (b.page === p) drawBox(doc.ops, b, input.units[b.unit]!, showNames, withheld);
    pages.push(doc);
  }
  reportPageFoot(pages);
  return pages.map(brandUtilityPage);
}

/** The plan name without its "Table " word — the room and the index say "S", not "Table S" (drawing board-2). */
function plainShort(name: string): string {
  return name.replace(/^table\s+/i, '') || name;
}

/* ── From the seat plan ───────────────────────────────────────────────────────────────────────────────────────────────── */

/**
 * The sheet's units, from the seat plan's own model (`seatPlanPrintModel`) — its unit order, its roster (removed chairs already
 * gone), its sweetheart, and the short name each unit wears on the plan (`unitPlanName`). With `names` false every line is blank.
 */
export function blankSeatingUnits(model: Pick<SeatPlanPrintModel, 'units'>, tables: ReadonlyArray<Pick<EventTableRow, 'table_id' | 'table_label'>>, names: boolean): BlankSeatingUnit[] {
  const label = new Map(tables.map((t) => [t.table_id, t.table_label]));
  // 🏷 Never two alike for two different names ("VIP 1" and "Table 1" are "V1" and "1" — `unitPlanNames`).
  const shorts = unitPlanNames(model.units, (id) => label.get(id) ?? '');
  return model.units.map((u: SeatPlanPrintUnit) => ({
    label: u.label,
    short: plainShort(shorts.get(u.key) ?? u.label),
    roster: names ? u.roster : u.roster.map(() => null),
    sweetheart: u.sweetheart,
    serpentine: u.shape === 'serpentine',
  }));
}

/**
 * 🏛 PAGE 1'S ROOM, in metres, from the SAME readers the A3 seat plan prints from (lib/seating-pdf.ts): the room box
 * (`roomBoxM`), each table where the plan puts it (a welded serpentine re-laid as the editor draws it, `relayJoinedSets`; an
 * unplaced one at `defaultTablePosition`), its body and chairs (`tableGeometry`, turned), the stage, dance floor, cocktail area,
 * the doors and the speakers. Only the chairs a person can sit on are drawn (`model.chairs`).
 */
export function blankSeatingRoom(input: { tables: ReadonlyArray<EventTableRow>; floorPlan: FloorPlanRow; model: Pick<SeatPlanPrintModel, 'units' | 'chairs'> }): BlankSeatingRoom {
  const { tables, floorPlan, model } = input;
  const room = roomBoxM(floorPlan);
  const sized = !room.isDefault;
  const pct = (x: number, y: number) => ({ x: (x / 100) * room.w, y: (y / 100) * room.d });
  const relaid = relayJoinedSets([...tables], room, sized);
  const parts: BlankSeatingPart[] = [];
  const rect = (x: number, y: number, w: number, h: number) => ({ ...pct(x, y), w: (w / 100) * room.w, h: (h / 100) * room.d });
  if (floorPlan.dance_enabled) {
    const r = rect(floorPlan.dance_x, floorPlan.dance_y, floorPlan.dance_w, floorPlan.dance_h);
    parts.push({ cx: r.x, cy: r.y, w: r.w, h: r.h, label: 'Dance floor', dashed: true, round: floorPlan.dance_shape === 'round' });
  }
  if (floorPlan.cocktail_enabled) {
    const r = rect(floorPlan.cocktail_x, floorPlan.cocktail_y, floorPlan.cocktail_w, floorPlan.cocktail_h);
    parts.push({ cx: r.x, cy: r.y, w: r.w, h: r.h, label: floorPlan.cocktail_label || 'Cocktail area', dashed: true });
  }
  {
    const r = rect(floorPlan.stage_x, floorPlan.stage_y, floorPlan.stage_w, floorPlan.stage_h);
    parts.push({ cx: r.x, cy: r.y, w: Math.max(2, r.w), h: Math.max(1, r.h), label: 'Stage', fill: true });
  }
  const saved = savedVenueParts(floorPlan)?.parts ?? null;
  if (saved) {
    const rooms = venueRoomsOf(floorPlan);
    for (const d of saved.doors) {
      const c = doorCentreM(rooms, d);
      if (!c) continue;
      const along = doorWidthM(d);
      const side = d.wall === 'left' || d.wall === 'right';
      parts.push({ cx: c.x, cy: c.y, w: side ? 0.6 : along, h: side ? along : 0.6, label: '', fill: d.kind === 'main' });
    }
  } else {
    if (floorPlan.entrance_enabled) {
      const e = pct(floorPlan.entrance_x, floorPlan.entrance_y);
      parts.push({ cx: e.x, cy: e.y, w: partSizeOf('entrance', { w: floorPlan.entrance_width_m }).w, h: 0.9, label: 'Entrance' });
    }
    if (floorPlan.service_entrance_enabled) {
      const s = pct(floorPlan.service_entrance_x, floorPlan.service_entrance_y);
      parts.push({ cx: s.x, cy: s.y, w: partSizeOf('service', { w: floorPlan.service_entrance_width_m }).w, h: 0.8, label: 'Service' });
    }
  }
  if (floorPlan.speakers_enabled) {
    const c = pct(floorPlan.speakers_x, floorPlan.speakers_y);
    const sz = partSizeOf('speakers', { w: floorPlan.speakers_width_m, l: floorPlan.speakers_length_m });
    parts.push({ cx: c.x, cy: c.y, w: sz.w, h: sz.l, label: '' });
  }

  const centre = new Map<string, { x: number; y: number; hub: number }>();
  /** Where each table's chairs are drawn, by seat index (the turned geometry at its spot), for the serpentine ends. */
  const chairAt = new Map<string, (seat: number) => { x: number; y: number } | null>();
  const spotPct = (t: EventTableRow, i: number) =>
    relaid[t.table_id] ?? (t.x_pos !== null && t.y_pos !== null ? { x: Number(t.x_pos), y: Number(t.y_pos) } : defaultTablePosition(i, tables.length, !sized));
  // 🐍 A joined serpentine's chairs flow along its whole curve, both sides (`serpentineUnitSeats`), as the editor draws them.
  const serpSeats = serpentineSeatsOf(tables, (t) => {
    const p = spotPct(t, tables.indexOf(t));
    return { ...pct(p.x, p.y), rot: t.rotation_deg || 0, scale: M_PER_PX };
  });
  const drawn: BlankSeatingTable[] = tables.map((t, i) => {
    const p = spotPct(t, i);
    const c = pct(p.x, p.y);
    const rot = t.rotation_deg || 0;
    const g = withUnitSeats(
      tableGeometry(shapeHintFor(t.table_type), t.capacity, t.link_group_id != null, parseSerpentineSides(t.serpentine_sides)),
      serpSeats.get(t.table_id),
    );
    const turn = (q: { x: number; y: number }) => (rot ? rotatePoint(q, rot) : q);
    const at = (q: { x: number; y: number }) => {
      const r = turn(q);
      return { x: c.x + r.x * M_PER_PX, y: c.y + r.y * M_PER_PX };
    };
    const hub = (g.hub.shape === 'round' ? g.hub.radius : Math.min(g.hub.w, g.hub.h) / 2) * M_PER_PX;
    centre.set(t.table_id, { ...c, hub });
    const body: BlankSeatingTable['body'] = g.outline
      ? { kind: 'poly', pts: g.outline.map(at) }
      : g.hub.shape === 'round'
        ? { kind: 'circle', cx: c.x, cy: c.y, r: g.hub.radius * M_PER_PX }
        : {
            kind: 'poly',
            pts: [
              { x: -g.hub.w / 2, y: -g.hub.h / 2 },
              { x: g.hub.w / 2, y: -g.hub.h / 2 },
              { x: g.hub.w / 2, y: g.hub.h / 2 },
              { x: -g.hub.w / 2, y: g.hub.h / 2 },
            ].map(at),
          };
    const chairs = (model.chairs.get(t.table_id) ?? []).flatMap((ch) => (g.seats[ch.seat] ? [at(g.seats[ch.seat]!)] : []));
    chairAt.set(t.table_id, (seat) => {
      const q = g.seats[seat];
      if (!q) return null;
      // Out past the chair, away from the table: the number sits beside the chair, never on it.
      const len = Math.hypot(q.x, q.y) || 1;
      const out = END_LABEL_OUT_M / M_PER_PX;
      return at({ x: q.x + (q.x / len) * out, y: q.y + (q.y / len) * out });
    });
    return { body, chairs };
  });
  const label = new Map(tables.map((t) => [t.table_id, t.table_label]));
  const shorts = unitPlanNames(model.units, (id) => label.get(id) ?? '');
  const names = model.units.flatMap((u) => {
    const cs = u.tableIds.map((id) => centre.get(id)).filter((x): x is { x: number; y: number; hub: number } => Boolean(x));
    if (!cs.length) return [];
    const text = plainShort(shorts.get(u.key) ?? u.label);
    return [{ x: cs.reduce((a, q) => a + q.x, 0) / cs.length, y: cs.reduce((a, q) => a + q.y, 0) / cs.length, text, room: Math.max(0.5, cs[0]!.hub), tag: cs.length > 1 }];
  });
  /* 🪑 A serpentine's ends, numbered by the ONE chair reader (`unitChairs`, read the way the box's lines are: the tables where
     the plan saved them, `storedPoseM`): "1" at chair 1, its last number at its last chair, so the room and the box agree. */
  const byId = new Map(tables.map((t) => [t.table_id, t]));
  const ends = model.units.flatMap((u) => {
    if (u.shape !== 'serpentine') return [];
    const members = u.tableIds.map((id) => byId.get(id)).filter((t): t is EventTableRow => Boolean(t));
    const walk = unitChairs(members, (m) => storedPoseM(m, room));
    if (walk.length < 2) return [];
    const mark = (c: (typeof walk)[number], text: string) => {
      const p = chairAt.get(c.table.table_id)?.(c.seat) ?? null;
      return p ? [{ ...p, text }] : [];
    };
    return [...mark(walk[0]!, formatCount(1)), ...mark(walk[walk.length - 1]!, formatCount(walk.length))];
  });
  return { w: room.w, d: room.d, parts, tables: drawn, names, ends };
}
