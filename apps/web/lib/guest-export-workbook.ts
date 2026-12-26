/**
 * lib/guest-export-workbook.ts — 📗 THE GUEST LIST AS A REAL EXCEL WORKBOOK, ITS TABLES LINKED (owner 14 Dec 2026:
 * *"make an excel for Cale-Ice first that has auto link on the tables as well"*).
 *
 * The download (`guests/export/route.ts`) is this workbook. Its first sheet is the import template (owner 14 Dec 2026,
 * *"so that is their template"*): the SAME columns and words as the CSV (`guestExportTable`, the one writer of the
 * cells), so an upload of it reads exactly as the CSV would (`lib/guest-import-workbook.ts` → the same planner).
 *
 *   0 · "How to use" — first, in plain words: pick a table, the counts follow, type new guests as new rows, upload it in
 *       Setnayan (Guests › Import). Owner 14 Dec 2026: *"we allow them to type on excel or use our app. make sure excel
 *       automates as well"* — the workbook is a working tool on its own, not only an export.
 *   1 · "Guests" — one row per person. The Table cell is a DROPDOWN of the event's tables by the names they SHOW
 *       (`lib/table-auto-name` via the route); a blank Table cell takes the guest off their seat on upload. RSVP, Guest of
 *       and Reply set by are read-only (grey, with a note): an upload never reads them. The header row is frozen and
 *       filtered; mobiles are text, so a 0 never drops. The dropdown and every formula reach row 2000 at least
 *       (`lastCoveredRow`), so a guest TYPED on a new row is counted and listed with no step of the host's — their
 *       "Their guests (+)" counting at their table, the way the app counts.
 *   2 · "Tables" — one row per table (a joined run is one row, its name shown once): kind, shape, seats, and SEATED and
 *       LEFT as formulas over the Guests sheet's Table column, so they change the moment a Table cell does. Red when a
 *       table is over, green when it is exactly full.
 *   3 · One tab per table ("T 8", "1A" …): its name and seats, "Over by N" (red) or "Full" (green), then the people at
 *       that table, listed by FORMULA — moving a guest on "Guests" moves their name between tabs.
 *   Sheets 2 and 3 (and the hidden helper) are LOCKED with no password, under a line "Change a guest's table on the
 *   Guests sheet", so nobody types over a count; Excel and LibreOffice honour the lock, an app that does not keep the
 *   line. Guests stays open.
 * 🧮 WHICH FORMULAS, AND WHY (they must work in Excel 2016+, Excel for Mac, Google Sheets, Apple Numbers and
 * LibreOffice — the apps a host opens a download in from a phone or a computer):
 *   · only COUNTIF, SUMIF, INDEX, MATCH, IFERROR, IF, OR, AND, TRIM, ISNUMBER, VALUE, MAX — every one of them is in all
 *     five apps, and none needs an array (Ctrl-Shift-Enter) or a dynamic-array spill;
 *   · FILTER / SORT / TEXTJOIN are NOT used: FILTER is missing in Excel 2016/2019 and LibreOffice before 24.8, and a
 *     spilled formula written by a library opens in Excel 365 as a one-cell legacy array; a second, FILTER-only copy
 *     of each list would just be the same names twice;
 *   · the per-table lists use a hidden helper sheet ("Seat helper"), one row per Guests row: the person's whole name,
 *     the table they SIT at (a named +1 sits with the guest who brings them, the importer's own rule), the unnamed +1s
 *     they bring, and a running key "Table 3#2" (the 2nd person at Table 3). A tab's line k is then a plain
 *     INDEX/MATCH of "<its table>#k" — the classic no-array way to list matches, which every app evaluates.
 *   · SEATED counts the way the file counts people (`exportHeadcount`): every row at the table, plus each guest's
 *     unnamed +1s (their "Their guests (+)" less their named +1 rows, which are rows of their own).
 * Every formula also carries its value as written today, so a preview that never calculates (iPhone Quick Look, a
 * mail attachment) shows the right numbers; Excel is told to recalculate on open.
 *
 * Pure apart from exceljs (no server, no Supabase). 🔒 lib/guest-export-workbook.test.ts
 */
import ExcelJS from 'exceljs';
import { guestExportTable, type ExportGuest, type GuestExportOpts } from './guest-export-file';
import { SEAT_PLAN_NOT_GIVEN } from './guest-names-not-given';
import { tableWords } from './table-words';
import { effectiveCapacity, TABLE_SHAPE_WORD } from './seat-plan-engine/geometry';
import { parseTableKind } from './seating';
import { tableKindLabel } from './seat-table-kinds';
import type { TableType } from './seat-plan-engine/geometry';

export const HOW_TO_SHEET = 'How to use';
export const GUESTS_SHEET = 'Guests';
export const TABLES_SHEET = 'Tables';
export const HELPER_SHEET = 'Seat helper';
/**
 * ✍ Hosts add guests by typing new rows (owner 14 Dec 2026: *"we allow them to type on excel or use our app. make sure
 * excel automates as well"*). The Table dropdown and every formula reach row 2000 at least — and always 200 rows past
 * the list — so a newly typed guest is counted and listed with no step of the host's.
 */
export const GUEST_ROWS_COVERED = 2000;
export const ROOM_FOR_NEW_ROWS = 200;
export function lastCoveredRow(listRows: number): number {
  return Math.max(GUEST_ROWS_COVERED, 1 + listRows + ROOM_FOR_NEW_ROWS);
}
/** Lines past a table's seats on its tab, so a table that is over still lists everyone (drawn red). */
export const OVER_LINES = 10;

/** An Excel sheet name: at most 31 characters, none of \ / ? * [ ] :, and no apostrophe at either end. */
export const SHEET_NAME_MAX = 31;

/** A table as the route reads it (`fetchTables` + the shown name in `table_label`, `withDisplayNames`). */
export type WorkbookTableInput = {
  table_id: string;
  table_label: string;
  table_type?: TableType | string | null;
  table_kind?: string | null;
  is_vip?: boolean | null;
  capacity: number;
  removed_seats?: number[] | null;
  link_group_id?: string | null;
};

/** One row of the Tables sheet — a table, or a joined run under its one shown name. */
export type WorkbookTable = { name: string; kind: string; shape: string; seats: number; tables: number };

/**
 * The Tables sheet's rows, in the seat plan's own order (`fetchTables` sorts). A joined run shows ONE name for all its
 * tables (`lib/table-auto-name`), so its tables are one row with their seats added up — the name the Table cell and
 * the importer use (`tableWords` of the shown name, `lib/guest-import-seats.ts`).
 */
export function workbookTables(tables: readonly WorkbookTableInput[]): WorkbookTable[] {
  const out: WorkbookTable[] = [];
  const byKey = new Map<string, { row: WorkbookTable; shapes: Set<string> }>();
  for (const t of tables) {
    const name = tableWords(t.table_label);
    if (!name) continue;
    const key = name.toLowerCase();
    const seats = Math.max(0, effectiveCapacity(t.capacity, t.removed_seats ?? []));
    const shape = TABLE_SHAPE_WORD[t.table_type as TableType] ?? '';
    const have = byKey.get(key);
    if (have) {
      have.row.seats += seats;
      have.row.tables += 1;
      if (shape) have.shapes.add(shape);
      continue;
    }
    const row: WorkbookTable = { name, kind: tableKindLabel(parseTableKind(t.table_kind, t.is_vip)), shape, seats, tables: 1 };
    byKey.set(key, { row, shapes: new Set(shape ? [shape] : []) });
    out.push(row);
  }
  for (const { row, shapes } of byKey.values()) {
    if (row.tables > 1) row.shape = `${[...shapes].join(' + ') || 'Tables'} · ${row.tables} joined`;
  }
  return out;
}

const RESERVED = new Set([HOW_TO_SHEET, GUESTS_SHEET, TABLES_SHEET, HELPER_SHEET, 'History'].map((s) => s.toLowerCase()));

/**
 * A tab name Excel, Numbers and Sheets accept: "Table 8" → "T 8" (short tabs fit on a phone), the banned characters
 * \ / ? * [ ] : made spaces, no apostrophe at either end, at most 31 characters, never one of the workbook's own sheets,
 * and unique (Excel compares names without case) — a second "T 8" becomes "T 8 (2)".
 */
export function tableTabNames(names: readonly string[]): string[] {
  const used = new Set<string>(RESERVED);
  return names.map((raw) => {
    let base = raw
      .replace(/^table\s+/i, 'T ')
      .replace(/[\\/?*[\]:]/g, ' ')
      .replace(/[\u0000-\u001f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^'+|'+$/g, '')
      .trim();
    if (!base) base = 'Table';
    base = base.slice(0, SHEET_NAME_MAX).trim();
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n += 1) {
      const tail = ` (${n})`;
      name = `${base.slice(0, SHEET_NAME_MAX - tail.length).trim()}${tail}`;
    }
    used.add(name.toLowerCase());
    return name;
  });
}

/** A sheet name as a formula reference: always quoted, an apostrophe inside doubled. */
export function sheetRef(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

/** A text constant inside a formula. */
function textConst(s: string): string {
  return `"${s.replace(/"/g, '""')}"`;
}

/** 1 → A, 14 → N, 27 → AA. */
export function columnLetter(n: number): string {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
}

/** The Guests sheet's columns the formulas read, by header (never by a typed letter). */
function guestColumns(headers: readonly string[]) {
  const at = (h: string) => {
    const i = headers.indexOf(h);
    return i < 0 ? null : columnLetter(i + 1);
  };
  return {
    prefix: at('Prefix')!,
    first: at('First name')!,
    middle: at('Middle name')!,
    last: at('Last name')!,
    suffix: at('Suffix')!,
    plus: at('Their guests (+)')!,
    mobile: at('Mobile (optional)')!,
    guestOf: at('Guest of')!,
    rsvp: at('RSVP')!,
    replyBy: at('Reply set by')!,
    table: at('Table'),
  };
}

/**
 * 🧮 THE FORMULAS, as strings (exported so the test reads exactly what the file holds). `last` is the last Guests row
 * the formulas cover (the list plus room for new rows).
 */
export function workbookFormulas(headers: readonly string[], last: number) {
  const c = guestColumns(headers);
  const G = sheetRef(GUESTS_SHEET);
  const H = sheetRef(HELPER_SHEET);
  const T = sheetRef(TABLES_SHEET);
  const span = (col: string) => `$${col}$2:$${col}$${last}`;
  return {
    /** Helper A: the person's whole name, the way "Guest of" writes it (single spaces, blanks dropped). */
    name: (r: number) =>
      `IF(AND(TRIM(${G}!${c.first}${r}&"")="",TRIM(${G}!${c.last}${r}&"")=""),"",TRIM(${G}!${c.prefix}${r}&" "&${G}!${c.first}${r}&" "&${G}!${c.middle}${r}&" "&${G}!${c.last}${r}&" "&${G}!${c.suffix}${r}))`,
    /** Helper B: the table they SIT at — a named +1 sits with the guest who brings them (that guest's own Table cell;
     *  read from Guests, never from this column, so no formula reads itself). */
    sitsAt: (r: number) => {
      if (!c.table) return '""';
      const bringer = `INDEX(${G}!${span(c.table)},MATCH(TRIM(${G}!${c.guestOf}${r}&""),${H}!${span('A')},0))`;
      const own = `IF(ISNUMBER(${G}!${c.table}${r}),"Table "&${G}!${c.table}${r},TRIM(${G}!${c.table}${r}&""))`;
      return `IF(A${r}="","",IF(TRIM(${G}!${c.guestOf}${r}&"")="",${own},IFERROR(IF(ISNUMBER(${bringer}),"Table "&${bringer},TRIM(${bringer}&"")),${own})))`;
    },
    /** Helper C: the unnamed +1 seats this row brings (their number, less their named +1 rows). */
    unnamed: (r: number) =>
      `IF(OR(A${r}="",TRIM(${G}!${c.guestOf}${r}&"")<>""),0,MAX(0,IFERROR(VALUE(${G}!${c.plus}${r}&""),0)-COUNTIF(${G}!${span(c.guestOf)},A${r})))`,
    /** Helper D: "Table 3#2" — the 2nd person at Table 3, the key each tab's lines look up. */
    key: (r: number) => `IF(B${r}="","",B${r}&"#"&COUNTIF($B$2:B${r},B${r}))`,
    /** Tables: everyone at the table — each row, plus the unnamed +1s their guests bring. */
    seated: (r: number) => `COUNTIF(${H}!${span('B')},A${r})+SUMIF(${H}!${span('B')},A${r},${H}!${span('C')})`,
    left: (r: number, seatsCol: string, seatedCol: string) => `${seatsCol}${r}-${seatedCol}${r}`,
    /** A tab's line: the k-th person at its table (or blank). */
    lineName: (tableName: string, kCell: string) =>
      `IFERROR(INDEX(${H}!${span('A')},MATCH(${textConst(tableName)}&"#"&${kCell},${H}!${span('D')},0)),"")`,
    lineUnnamed: (tableName: string, kCell: string) =>
      `IFERROR(INDEX(${H}!${span('C')},MATCH(${textConst(tableName)}&"#"&${kCell},${H}!${span('D')},0)),"")`,
    /** A tab's status line: "Over by 2" when over, "Full" when exactly full. */
    overBy: (leftCell: string, seatsCell: string) =>
      `IF(${leftCell}<0,"Over by "&ABS(${leftCell}),IF(AND(${seatsCell}>0,${leftCell}=0),"Full",""))`,
    tablesRef: T,
  };
}

/** What a row of the helper sheet holds today — the formulas' values, written beside them. */
type HelperRow = { name: string; sitsAt: string; unnamed: number; key: string };

function helperValues(rows: readonly (string | number)[][], headers: readonly string[]): HelperRow[] {
  const idx = (h: string) => headers.indexOf(h);
  const [iP, iF, iM, iL, iS, iPlus, iOf, iT] = ['Prefix', 'First name', 'Middle name', 'Last name', 'Suffix', 'Their guests (+)', 'Guest of', 'Table'].map(idx);
  const s = (row: readonly (string | number)[], i: number) => (i! < 0 ? '' : String(row[i!] ?? ''));
  const trim = (v: string) => v.replace(/\s+/g, ' ').trim();
  const names = rows.map((row) =>
    !trim(s(row, iF!)) && !trim(s(row, iL!)) ? '' : trim([iP, iF, iM, iL, iS].map((i) => s(row, i!)).join(' ')),
  );
  // A bare number reads "Table <n>" — the one rule (`tableWords`), as the importer reads it.
  const own = rows.map((row) => tableWords(trim(s(row, iT!))));
  const sits = rows.map((row, r) => {
    if (!names[r]) return '';
    const of = trim(s(row, iOf!));
    if (!of) return own[r]!;
    const at = names.findIndex((n) => n.toLowerCase() === of.toLowerCase());
    return at < 0 ? own[r]! : own[at]!;
  });
  const seen = new Map<string, number>();
  return rows.map((row, r) => {
    const of = trim(s(row, iOf!));
    const named = names[r] ? rows.filter((x) => trim(s(x, iOf!)).toLowerCase() === names[r]!.toLowerCase()).length : 0;
    const plus = Number(s(row, iPlus!)) || 0;
    const unnamed = !names[r] || of ? 0 : Math.max(0, plus - named);
    let key = '';
    if (sits[r]) {
      const k = sits[r]!.toLowerCase();
      const n = (seen.get(k) ?? 0) + 1;
      seen.set(k, n);
      key = `${sits[r]}#${n}`;
    }
    return { name: names[r]!, sitsAt: sits[r]!, unnamed, key };
  });
}

// --- How it looks -------------------------------------------------------------------------------------------------
// Spreadsheet cell colours (ARGB), not app colours: a file has no theme tokens. Grey = read-only; red/green = over/full.
const FONT = 'Arial';
const READ_ONLY_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDEDED' } };
const HEADER_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDE7E2' } };
const OVER = { font: { color: { argb: 'FF9C0006' } }, fill: { type: 'pattern' as const, pattern: 'solid' as const, bgColor: { argb: 'FFFFC7CE' } } };
const FULL = { font: { color: { argb: 'FF006100' } }, fill: { type: 'pattern' as const, pattern: 'solid' as const, bgColor: { argb: 'FFC6EFCE' } } };

const READ_ONLY_NOTE: Record<string, string> = {
  'Guest of': 'Read only. Whose +1 this is. Changing it here changes nothing when you upload.',
  RSVP: 'Read only. Your guests answer this themselves. Changing it here changes nothing when you upload.',
  'Reply set by': 'Read only. Who set the reply. Changing it here changes nothing when you upload.',
};
const TABLE_NOTE =
  'Pick a table from the list. When you upload this file, each guest moves to the table you picked; an empty cell takes them off their seat. A +1 sits with the guest who brings them.';

/** Arial on every written cell that has no font of its own yet (headings keep their bold). */
function fontEverywhere(ws: ExcelJS.Worksheet): void {
  ws.eachRow({ includeEmpty: false }, (row) =>
    row.eachCell({ includeEmpty: false }, (cell) => {
      if (!cell.font?.name) cell.font = { name: FONT, size: 11 };
    }),
  );
}

export type GuestWorkbookOpts = GuestExportOpts & {
  /** The Tables sheet and the tabs — null when the seat plan could not be read (then there is no Table column either). */
  tables: readonly WorkbookTable[] | null;
  /** …and when they are null because this person was not given the seat plan, the file says that instead. */
  seatPlanNotGiven?: boolean;
  /** For the workbook's properties only. */
  now?: Date;
};

/** The line at the top of every sheet that counts by itself. */
export const CHANGE_ON_GUESTS = 'Change a guest’s table on the Guests sheet. This sheet counts by itself and is protected.';

/** Where the Tables sheet's rows start (row 1 is the line above, row 2 the headings). */
export const TABLES_FIRST_ROW = 3;
/** A table tab: line 1 the line above, 2 the name, 3–5 seats · seated · left, 6 "Over by N" / "Full", 8 the headings. */
export const TAB_FIRST_LINE = 9;

/** 📖 The first sheet: how the file works, in plain words (owner 14 Dec 2026: *"make sure excel automates as well"*). */
export function howToLines(withTables: boolean, seatPlanNotGiven = false): string[] {
  return [
    'Your guest list — how this file works',
    '',
    ...(withTables
      ? [
          '1 · On the Guests sheet, pick each guest’s table from the dropdown in the Table column. Leave it empty for no seat yet.',
          '2 · The Tables sheet and each table’s own tab update by themselves: who sits there, seats taken and seats left. A table that is over turns red and its tab says "Over by" how many.',
          '3 · To add a guest, type them on a new row of the Guests sheet and pick their table. Put the guests they bring in "Their guests (+)" — those seats count at their table too.',
          '4 · The Tables sheet and the table tabs are protected, so a count is never typed over. Change a guest’s table on the Guests sheet.',
        ]
      : [
          seatPlanNotGiven
            ? '1 · You were not given the seat plan, so this file has no Table column and no table tabs. Uploading it moves no seat.'
            : "1 · We couldn't read your seat plan when this file was made, so it has no Table column and no table tabs. Download your list again in a moment to get them.",
          '2 · To add a guest, type them on a new row of the Guests sheet.',
        ]),
    '5 · The grey columns (Guest of, RSVP, Reply set by) are for reading only: your guests’ answers stay as they gave them.',
    '6 · When you are done, upload this file in Setnayan: Guests › Import. You see every change before anything is saved — then Setnayan adds the new guests and moves the seats.',
  ];
}

const NO_PASSWORD_LOCK: Partial<ExcelJS.WorksheetProtection> = { selectLockedCells: true, selectUnlockedCells: true };

/**
 * 📗 THE WORKBOOK. Returns the .xlsx bytes. The Guests sheet holds the same cells as the CSV (`guestExportTable`).
 */
export async function guestListWorkbook(guests: readonly ExportGuest[], opts: GuestWorkbookOpts): Promise<Buffer> {
  const seatsRead = Boolean(opts.tableByGuest) && opts.tables !== null;
  const { headers, rows } = guestExportTable(guests, { ...opts, tableByGuest: seatsRead ? opts.tableByGuest : null });
  const cells = rows.map((r) => r.cells);
  const last = lastCoveredRow(rows.length);
  const f = workbookFormulas(headers, last);
  const col = guestColumns(headers);
  const tables = seatsRead ? (opts.tables ?? []) : [];

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Setnayan';
  wb.created = opts.now ?? new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  // 0 · How to use ----------------------------------------------------------------------------------------------------
  const how = wb.addWorksheet(HOW_TO_SHEET);
  howToLines(Boolean(col.table), opts.seatPlanNotGiven).forEach((line, i) => {
    const cell = how.getCell(i + 1, 1);
    cell.value = line;
    cell.font = { name: FONT, size: i === 0 ? 16 : 12, bold: i === 0 };
    cell.alignment = { wrapText: true, vertical: 'top' };
  });
  how.getColumn(1).width = 90;

  // 1 · Guests --------------------------------------------------------------------------------------------------------
  const gs = wb.addWorksheet(GUESTS_SHEET, { views: [{ state: 'frozen', ySplit: 1 }] });
  gs.addRow(headers);
  for (const row of cells) gs.addRow(row);
  const readOnly = new Set(Object.keys(READ_ONLY_NOTE));
  headers.forEach((h, i) => {
    const column = gs.getColumn(i + 1);
    const longest = Math.max(h.length, ...cells.map((r) => String(r[i] ?? '').length));
    column.width = Math.min(40, Math.max(9, longest + 2));
    const head = gs.getCell(1, i + 1);
    head.font = { name: FONT, size: 11, bold: true };
    head.fill = HEADER_FILL;
    if (READ_ONLY_NOTE[h]) head.note = READ_ONLY_NOTE[h]!;
    if (h === 'Table') head.note = TABLE_NOTE;
    if (h === 'Mobile (optional)') head.note = 'Write it the way you dial it (0917 123 4567). Kept as text, so the 0 stays.';
  });
  for (let r = 2; r <= last; r += 1) {
    for (const [i, h] of headers.entries()) {
      const cell = gs.getCell(r, i + 1);
      if (readOnly.has(h)) cell.fill = READ_ONLY_FILL;
      if (h === 'Mobile (optional)') cell.numFmt = '@';
    }
    if (col.table && tables.length > 0) {
      gs.getCell(`${col.table}${r}`).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [`${f.tablesRef}!$A$${TABLES_FIRST_ROW}:$A$${TABLES_FIRST_ROW - 1 + tables.length}`],
        showErrorMessage: true,
        errorStyle: 'warning',
        errorTitle: 'Not one of your tables',
        error: 'Pick a table from the list, or leave the cell empty to take them off their seat.',
      };
    }
  }
  fontEverywhere(gs);
  gs.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };

  if (!col.table) {
    // 🔒 HONEST: the seat plan could not be read — no Table column, so no table sheets that would read "nobody seated".
    const ts = wb.addWorksheet(TABLES_SHEET);
    ts.getCell('A1').value = opts.seatPlanNotGiven ? `${SEAT_PLAN_NOT_GIVEN} This file has no Table column and no table tabs.` : "We couldn't read your seat plan just now, so this file has no Table column and no table tabs.";
    ts.getCell('A2').value = opts.seatPlanNotGiven ? 'Uploading this file moves no seat.' : 'Download your list again in a moment to get them. Nothing in your seat plan has changed.';
    ts.getColumn(1).width = 90;
    fontEverywhere(ts);
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  // 2 · Tables --------------------------------------------------------------------------------------------------------
  const helper = helperValues(cells, headers);
  const ts = wb.addWorksheet(TABLES_SHEET, { views: [{ state: 'frozen', ySplit: 2 }] });
  ts.getCell('A1').value = CHANGE_ON_GUESTS;
  ts.getCell('A1').font = { name: FONT, size: 11, italic: true, color: { argb: 'FF555555' } };
  ts.getRow(2).values = ['Table', 'Kind', 'Shape', 'Seats', 'Seated', 'Left'];
  ts.getRow(2).eachCell((c) => {
    c.font = { name: FONT, size: 11, bold: true };
    c.fill = HEADER_FILL;
  });
  ts.getCell('E2').note = 'Counted from the Table column on Guests, with each guest’s +1s. It changes as you pick tables there.';
  const seatedNow = (name: string) =>
    helper.reduce((n, h) => n + (h.sitsAt && h.sitsAt.toLowerCase() === name.toLowerCase() ? 1 + h.unnamed : 0), 0);
  tables.forEach((t, i) => {
    const r = i + TABLES_FIRST_ROW;
    const seated = seatedNow(t.name);
    ts.getRow(r).values = [
      t.name,
      t.kind,
      t.shape,
      t.seats,
      { formula: f.seated(r), result: seated },
      { formula: f.left(r, 'D', 'E'), result: t.seats - seated },
    ];
  });
  if (tables.length === 0) {
    ts.getCell(`A${TABLES_FIRST_ROW}`).value = 'No tables yet. Add them in your seat plan, then download your list again.';
  } else {
    const first = TABLES_FIRST_ROW;
    const end = first - 1 + tables.length;
    const totalRow = end + 2;
    ts.getRow(totalRow).values = [
      'All tables',
      '',
      '',
      { formula: `SUM(D${first}:D${end})`, result: tables.reduce((n, t) => n + t.seats, 0) },
      { formula: `SUM(E${first}:E${end})`, result: tables.reduce((n, t) => n + seatedNow(t.name), 0) },
      { formula: `D${totalRow}-E${totalRow}`, result: tables.reduce((n, t) => n + t.seats - seatedNow(t.name), 0) },
    ];
    for (const a of ['A', 'D', 'E', 'F']) ts.getCell(`${a}${totalRow}`).font = { name: FONT, size: 11, bold: true };
    ts.addConditionalFormatting({
      ref: `A${first}:F${end}`,
      rules: [
        { type: 'expression', priority: 1, formulae: [`$E${first}>$D${first}`], style: OVER },
        { type: 'expression', priority: 2, formulae: [`AND($D${first}>0,$E${first}=$D${first})`], style: FULL },
      ],
    });
  }
  [22, 10, 24, 8, 8, 8].forEach((w, i) => {
    ts.getColumn(i + 1).width = i === 0 ? Math.min(40, Math.max(w, ...tables.map((t) => t.name.length + 2))) : w;
  });
  fontEverywhere(ts);
  await ts.protect('', NO_PASSWORD_LOCK);

  // 3 · One tab per table ----------------------------------------------------------------------------------------------
  const tabs = tableTabNames(tables.map((t) => t.name));
  for (const [i, t] of tables.entries()) {
    const tr = i + TABLES_FIRST_ROW;
    const ws = wb.addWorksheet(tabs[i]!);
    ws.getCell('A1').value = CHANGE_ON_GUESTS;
    ws.getCell('A1').font = { name: FONT, size: 11, italic: true, color: { argb: 'FF555555' } };
    ws.getCell('A2').value = t.name;
    ws.getCell('A2').font = { name: FONT, size: 16, bold: true };
    const at = helper.filter((h) => h.sitsAt && h.sitsAt.toLowerCase() === t.name.toLowerCase());
    const seated = seatedNow(t.name);
    const left = t.seats - seated;
    ws.getRow(3).values = ['Seats', { formula: `${f.tablesRef}!D${tr}`, result: t.seats }];
    ws.getRow(4).values = ['Seated', { formula: `${f.tablesRef}!E${tr}`, result: seated }];
    ws.getRow(5).values = ['Left', { formula: `${f.tablesRef}!F${tr}`, result: left }];
    ws.getCell('A6').value = { formula: f.overBy('B5', 'B3'), result: left < 0 ? `Over by ${-left}` : t.seats > 0 && left === 0 ? 'Full' : '' };
    ws.getCell('A6').font = { name: FONT, size: 12, bold: true };
    ws.addConditionalFormatting({
      ref: 'A6:B6',
      rules: [
        { type: 'expression', priority: 1, formulae: ['$B$5<0'], style: OVER },
        { type: 'expression', priority: 2, formulae: ['AND($B$3>0,$B$5=0)'], style: FULL },
      ],
    });
    const head = TAB_FIRST_LINE - 1;
    ws.getRow(head).values = ['#', 'Guest', 'Their guests (+)'];
    for (const a of ['A', 'B', 'C']) ws.getCell(`${a}${head}`).font = { name: FONT, size: 11, bold: true };
    ws.getCell(`C${head}`).note = 'Their +1s with no name yet. A +1 with a name has their own line.';
    const lines = Math.max(t.seats, at.length) + OVER_LINES;
    for (let k = 1; k <= lines; k += 1) {
      const r = head + k;
      const who = at[k - 1];
      ws.getRow(r).values = [
        k,
        { formula: f.lineName(t.name, `A${r}`), result: who?.name ?? '' },
        { formula: f.lineUnnamed(t.name, `A${r}`), result: who ? who.unnamed : '' },
      ];
      ws.getCell(`C${r}`).numFmt = '0;-0;;@';
    }
    ws.addConditionalFormatting({
      ref: `A${TAB_FIRST_LINE}:C${head + lines}`,
      rules: [{ type: 'expression', priority: 1, formulae: [`AND($A${TAB_FIRST_LINE}>$B$3,$B${TAB_FIRST_LINE}<>"")`], style: OVER }],
    });
    ws.getColumn(1).width = 14;
    ws.getColumn(2).width = Math.min(44, Math.max(24, t.name.length + 4, ...at.map((h) => h.name.length + 2)));
    ws.getColumn(3).width = 16;
    fontEverywhere(ws);
    await ws.protect('', NO_PASSWORD_LOCK);
  }

  // The helper the tabs and the Tables sheet read — hidden and locked: nothing in it is for the host to edit.
  const hs = wb.addWorksheet(HELPER_SHEET, { state: 'hidden' });
  hs.addRow(['Name', 'Sits at', 'Their guests (+) with no name', 'Key']);
  for (let r = 2; r <= last; r += 1) {
    const v = helper[r - 2] ?? { name: '', sitsAt: '', unnamed: 0, key: '' };
    hs.getRow(r).values = [
      { formula: f.name(r), result: v.name },
      { formula: f.sitsAt(r), result: v.sitsAt },
      { formula: f.unnamed(r), result: v.unnamed },
      { formula: f.key(r), result: v.key },
    ];
  }
  await hs.protect('', NO_PASSWORD_LOCK);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** The workbook's MIME type. */
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
