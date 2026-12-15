/**
 * guest-export-workbook.test.ts — 📗 THE GUEST LIST DOWNLOADS AS A REAL EXCEL WORKBOOK, ITS TABLES LINKED, AND UPLOADS
 * AGAIN AS THE SAME LIST (owner 14 Dec 2026: *"make an excel for Cale-Ice first that has auto link on the tables as
 * well"*; the downloaded list is the template, its Table column moves seats — `lib/guest-import-seats.ts`).
 *
 *   1 · round trip: the workbook written from fixture guests and tables, read back by the importer
 *       (`readGuestWorkbook` → `readGuestFile` → `planGuestImport` → `planSeatChanges`) gives the SAME plan as the CSV
 *       path — untouched, and with Table cells changed in the dropdown;
 *   2 · the Table dropdown lists exactly the tables' shown names (the Tables sheet's column A);
 *   3 · Seated / Left on Tables and each tab's lines are FORMULAS (asserted as strings), only functions every app has
 *       (no FILTER, no _xlfn., no array formula), and their written values are right today;
 *   4 · tab names are safe for Excel (31 characters, no \ / ? * [ ] :, no edge apostrophe) and unique;
 *   5 · an unread seat plan writes no Table column, no table tabs — and says so; a CSV upload still reads as before.
 *
 * Sabotage (14 Dec 2026): the dropdown pointed one row short (`$A$${tables.length}`) → 2 red; the helper's +1 rule
 * dropped (a named +1 counted at their own Table cell) → 3 red; `tableTabNames` kept "Table 8/9" → 4 red. All reverted.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { guestListCsv, type ExportGuest } from './guest-export-file';
import {
  CHANGE_ON_GUESTS,
  HOW_TO_SHEET,
  GUESTS_SHEET,
  HELPER_SHEET,
  SHEET_NAME_MAX,
  TABLES_SHEET,
  GUEST_ROWS_COVERED,
  guestListWorkbook,
  tableTabNames,
  workbookTables,
  type WorkbookTableInput,
} from './guest-export-workbook';
import { cellText, readGuestWorkbook } from './guest-import-workbook';
import { GUEST_TEMPLATES, MAX_IMPORT_FILE_ROWS, importSizeRefusal, isExcelWorkbook, looksLikeSpreadsheetPackage, planGuestImport, readGuestFile } from './guest-import-file';
import { planSeatChanges, seatRowsFromImport, type SeatWorld } from './guest-import-seats';
import { resolveRoleSet } from './role-sets';
import { tableWords } from './table-words';
import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');

let n = 0;
const g = (o: Partial<ExportGuest>): ExportGuest => ({
  guest_id: `g${++n}`,
  name_prefix: null,
  first_name: 'Ana',
  middle_name: null,
  last_name: 'Reyes',
  name_suffix: null,
  side: 'bride',
  group_category: 'family',
  role: 'guest',
  plus_one_count: 0,
  mobile: null,
  rsvp_status: 'attending',
  ...o,
});

const maria = g({ first_name: 'María', last_name: 'Nuñez', role: 'bride', mobile: '+63 917 123 4567' });
const jose = g({ first_name: 'José', last_name: 'Peñaflor', role: 'groom', side: 'groom' });
const manuel = g({ name_prefix: 'Mr.', first_name: 'Manuel', middle_name: 'Cortez', last_name: 'Casasola', name_suffix: 'Jr.', plus_one_count: 2 });
const ben = g({ first_name: 'Ben', last_name: '+1', plus_one_of_guest_id: manuel.guest_id });
const manuelSeat = g({ first_name: 'TBA', last_name: '+1', plus_one_of_guest_id: manuel.guest_id });
const lola = g({ first_name: 'Lola', last_name: 'Santos, Sr', plus_one_count: 1, rsvp_status: 'pending', mobile: '09181234567' });
const lolaSeat = g({ first_name: 'TBA', last_name: '+1', plus_one_of_guest_id: lola.guest_id, rsvp_status: 'pending' });
const cora = g({ first_name: '=HYPERLINK("x")', last_name: '-Dash', group_category: 'work' });
const GUESTS = [maria, jose, manuel, ben, manuelSeat, lola, lolaSeat, cora];

const TABLE_ROWS: WorkbookTableInput[] = [
  { table_id: 't0', table_label: 'Sweetheart Table', table_type: 'sweetheart_2', capacity: 2 },
  { table_id: 't8', table_label: '8', table_type: 'round_10', capacity: 5, removed_seats: [4], table_kind: 'vip' },
  { table_id: 'tA', table_label: '1A', table_type: 'long_banquet_6', capacity: 3, link_group_id: 'L' },
  { table_id: 'tB', table_label: '1A', table_type: 'long_banquet_6', capacity: 3, link_group_id: 'L' },
  { table_id: 't9', table_label: '9', table_type: 'round_8', capacity: 8 },
];
const TABLES = workbookTables(TABLE_ROWS);
const SEATS: Record<string, string> = {
  t0: 'Sweetheart Table',
  t8: 'Table 8',
  tA: '1A',
  tB: '1A',
  t9: 'Table 9',
};
const SEATED: Array<[ExportGuest, string]> = [
  [maria, 't0'],
  [jose, 't0'],
  [manuel, 't8'],
  [ben, 't8'],
  [manuelSeat, 't8'],
  [lola, 'tA'],
  [lolaSeat, 'tB'],
];
const tableByGuest = Object.fromEntries(SEATED.map(([x, t]) => [x.guest_id, SEATS[t]!]));

const ctx = {
  offeredRoles: resolveRoleSet('wedding').offeredRoles,
  singletonRoles: ['bride', 'groom'] as const,
  hasSides: true,
  existing: GUESTS.map((x) => ({ ...x, group_category: x.group_category ?? 'family' })),
};
const world: SeatWorld = {
  tables: TABLE_ROWS.map((t) => ({
    table_id: t.table_id,
    shown: t.table_label,
    label: t.table_label,
    capacity: t.capacity,
    removed_seats: t.removed_seats ?? [],
    locked: false,
    link_group_id: t.link_group_id ?? null,
  })),
  seats: SEATED.map(([x, t]) => ({ guest_id: x.guest_id, table_id: t, seat_number: null, locked: false })),
  people: GUESTS.map((x) => ({
    guest_id: x.guest_id,
    name: `${x.first_name} ${x.last_name}`,
    rsvp_status: x.rsvp_status,
    passed_away: false,
    plus_one_of_guest_id: x.plus_one_of_guest_id ?? null,
    entry_source: null,
  })),
};

/** The importer's whole plan for one uploaded text: the guest part and the seat part. */
function planOf(csv: string) {
  const rows = readGuestFile(csv);
  const plan = planGuestImport(rows, { ...ctx, singletonRoles: [...ctx.singletonRoles] });
  return { rows, plan, seats: planSeatChanges(seatRowsFromImport(rows, plan), world) };
}

async function load(buf: Buffer): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
  return wb;
}

const book = () => guestListWorkbook(GUESTS, { hasSides: true, tableByGuest, tables: TABLES });

/** Every formula in a sheet, by address. */
function formulas(ws: ExcelJS.Worksheet): Map<string, { formula: string; result: unknown }> {
  const out = new Map<string, { formula: string; result: unknown }>();
  ws.eachRow({ includeEmpty: false }, (row) =>
    row.eachCell({ includeEmpty: false }, (cell) => {
      const v = cell.value as { formula?: string; result?: unknown } | null;
      if (v && typeof v === 'object' && typeof v.formula === 'string') out.set(cell.address, { formula: v.formula, result: v.result });
    }),
  );
  return out;
}

test('1a · the workbook uploaded unchanged is the same plan as the CSV — everyone "same", no seat change', async () => {
  const csv = guestListCsv(GUESTS, { hasSides: true, tableByGuest });
  const fromCsv = planOf(csv);
  const fromXlsx = planOf(await readGuestWorkbook(await book()));
  assert.deepEqual(fromXlsx.rows, fromCsv.rows, 'the Guests sheet reads as the CSV reads');
  assert.deepEqual(fromXlsx.plan, fromCsv.plan);
  assert.deepEqual(fromXlsx.seats, fromCsv.seats);
  // Every guest's own row is "already on the list" (a named +1's row is the CSV path's own business — equal above).
  const own = fromXlsx.plan.rows.filter((r) => r.name !== 'Ben');
  assert.ok(own.length === 5 && own.every((r) => r.status === 'same'), JSON.stringify(fromXlsx.plan.rows.map((r) => [r.name, r.status, r.reason])));
  assert.deepEqual(fromXlsx.seats, { changes: [], problems: [] });
  assert.equal(fromXlsx.rows.find((r) => r.last_name === '-Dash')?.first_name, '=HYPERLINK("x")', 'a cell that looks like a formula is text, both ways');
});

test('1b · Table cells changed in the dropdown move the same seats as the CSV path', async () => {
  const wb = await load(await book());
  const ws = wb.getWorksheet(GUESTS_SHEET)!;
  const headers = (ws.getRow(1).values as unknown[]).slice(1).map(String);
  const tableCol = headers.indexOf('Table') + 1;
  const firstCol = headers.indexOf('First name') + 1;
  const rowOf = (first: string) => {
    for (let r = 2; r <= ws.rowCount; r += 1) if (cellText(ws.getCell(r, firstCol).value) === first) return r;
    throw new Error(first);
  };
  ws.getCell(rowOf('Manuel'), tableCol).value = 'Table 9'; // a move, his +1s with him
  ws.getCell(rowOf('Lola'), tableCol).value = null; // emptied → off their seat
  ws.getCell(rowOf('=HYPERLINK("x")'), tableCol).value = '1A'; // seated
  const edited = Buffer.from(await wb.xlsx.writeBuffer());

  const csv = guestListCsv(GUESTS, {
    hasSides: true,
    tableByGuest: { ...tableByGuest, [manuel.guest_id]: 'Table 9', [lola.guest_id]: '', [cora.guest_id]: '1A' },
  });
  const fromCsv = planOf(csv);
  const fromXlsx = planOf(await readGuestWorkbook(edited));
  assert.deepEqual(fromXlsx.seats, fromCsv.seats, 'the same seat plan');
  const words = fromXlsx.seats.changes.map((c) => c.words);
  assert.equal(words.length, 3, words.join(' / '));
  assert.ok(words.some((w) => w.startsWith('Move from Table 8 to Table 9')), words.join(' / '));
  assert.ok(words.includes('Seat at 1A'), words.join(' / '));
  assert.ok(words.some((w) => w.startsWith('Take off their seat at 1A')), words.join(' / '));
  assert.ok(fromXlsx.seats.changes.find((c) => c.guestId === manuel.guest_id)!.along.length === 2, 'his +1s move with him');
});

test('2 · the Table dropdown is the tables’ shown names — one list, the Tables sheet', async () => {
  const wb = await load(await book());
  const tables = wb.getWorksheet(TABLES_SHEET)!;
  const names = TABLES.map((_, i) => cellText(tables.getCell(`A${i + 3}`).value));
  assert.deepEqual(names, ['Sweetheart Table', 'Table 8', '1A', 'Table 9'], 'a joined run is one row under its one name');
  assert.deepEqual(names, [...new Set(TABLE_ROWS.map((t) => tableWords(t.table_label)))]);
  for (const cell of Object.values(tableByGuest)) assert.ok(names.includes(cell), `${cell} is not in the dropdown`);
  const ws = wb.getWorksheet(GUESTS_SHEET)!;
  const tableCol = (ws.getRow(1).values as unknown[]).slice(1).map(String).indexOf('Table') + 1;
  for (const r of [2, 5, 9, 9 + 50, 2000]) {
    const dv = ws.getCell(r, tableCol).dataValidation;
    assert.equal(dv?.type, 'list', `row ${r}: no dropdown`);
    assert.deepEqual(dv?.formulae, [`'${TABLES_SHEET}'!$A$3:$A$${2 + TABLES.length}`], `row ${r}: the dropdown is not the Tables list`);
  }
  // Read-only columns are grey with a note; the header row is frozen and filtered; mobiles are text.
  const headers = (ws.getRow(1).values as unknown[]).slice(1).map(String);
  for (const h of ['Guest of', 'RSVP', 'Reply set by']) {
    const c = headers.indexOf(h) + 1;
    assert.ok(cellText(ws.getCell(1, c).note as never) || ws.getCell(1, c).note, `${h} has no note`);
    assert.equal((ws.getCell(2, c).fill as ExcelJS.FillPattern).fgColor?.argb, 'FFEDEDED', `${h} is not grey`);
  }
  assert.equal(ws.views[0]?.state, 'frozen');
  assert.ok(ws.autoFilter, 'no filter on the header row');
  const mobile = headers.indexOf('Mobile (optional)') + 1;
  assert.equal(ws.getCell(2, mobile).value, '0917 123 4567');
  assert.equal(ws.getCell(2, mobile).numFmt, '@');
});

test('3 · Seated, Left and every tab’s lines are formulas — only functions every spreadsheet app has', async () => {
  const wb = await load(await book());
  const tables = formulas(wb.getWorksheet(TABLES_SHEET)!);
  const H = `'${HELPER_SHEET}'`;
  // The formulas reach row 2000, so a guest typed on a new row is counted with no step of the host's.
  assert.equal(tables.get('E4')?.formula, `COUNTIF(${H}!$B$2:$B$2000,A4)+SUMIF(${H}!$B$2:$B$2000,A4,${H}!$C$2:$C$2000)`);
  assert.equal(tables.get('F4')?.formula, 'D4-E4');
  // Today's values, written beside the formulas: Table 8 = Manuel + Ben (named) + his unnamed +1; 4 seats (one removed).
  // (exceljs writes a 0 result as <v>0</v> but reads it back as no result — so a missing result here reads as 0.)
  const val = (a: string) => tables.get(a)?.result ?? 0;
  assert.deepEqual([val('E3'), val('E4'), val('E5'), val('E6')], [2, 3, 2, 0]);
  assert.deepEqual([val('F3'), val('F4'), val('F5'), val('F6')], [0, 1, 4, 8]);
  assert.equal(cellText(wb.getWorksheet(TABLES_SHEET)!.getCell('D4').value), '4', 'removed seats are not seats');

  const tab = wb.getWorksheet('T 8')!;
  const tf = formulas(tab);
  assert.equal(cellText(tab.getCell('A2').value), 'Table 8');
  assert.equal(tf.get('B3')?.formula, `'${TABLES_SHEET}'!D4`);
  assert.equal(tf.get('A6')?.formula, 'IF(B5<0,"Over by "&ABS(B5),IF(AND(B3>0,B5=0),"Full",""))');
  assert.equal(tf.get('B9')?.formula, `IFERROR(INDEX(${H}!$A$2:$A$2000,MATCH("Table 8"&"#"&A9,${H}!$D$2:$D$2000,0)),"")`);
  const listed = [9, 10, 11, 12].map((r) => cellText(tab.getCell(`B${r}`).value));
  assert.deepEqual(listed, ['Mr. Manuel Cortez Casasola Jr.', 'Ben', '', ''], 'the table’s people, a named +1 under their guest');
  assert.equal(tab.getCell('A12').value, 4);
  const lines = [...tf.keys()].filter((a) => /^B\d+$/.test(a) && Number(a.slice(1)) >= 9).length;
  assert.equal(lines, 4 + 10, 'a line per seat, and room to show a table that is over');
  // 1A: Lola (pending, +1 unnamed) — a joined run is one tab.
  assert.equal(cellText(wb.getWorksheet('1A')!.getCell('B9').value), 'Lola Santos, Sr');

  const helper = wb.getWorksheet(HELPER_SHEET)!;
  assert.equal(helper.state, 'hidden', 'the helper is not for the host to edit');
  const hf = formulas(helper);
  assert.match(hf.get('B5')!.formula, /INDEX\('Guests'!\$N\$2:\$N\$2000,MATCH\(TRIM\('Guests'!K5&""\),'Seat helper'!\$A\$2:\$A\$2000,0\)\)/, 'a named +1 sits at their guest’s table');
  assert.doesNotMatch(hf.get('B5')!.formula, /'Seat helper'!\$B/, 'the Sits-at column must never read itself (a circular reference)');
  assert.equal(hf.get('D4')!.formula, 'IF(B4="","",B4&"#"&COUNTIF($B$2:B4,B4))');

  // Only functions Excel 2016, Numbers, Google Sheets and LibreOffice all evaluate — no spill, no array, no _xlfn.
  const ALLOWED = new Set(['IF', 'AND', 'OR', 'TRIM', 'ISNUMBER', 'INDEX', 'MATCH', 'IFERROR', 'COUNTIF', 'SUMIF', 'VALUE', 'MAX', 'SUM', 'ABS']);
  for (const ws of wb.worksheets) {
    for (const [addr, { formula }] of formulas(ws)) {
      for (const fn of formula.replace(/"[^"]*"/g, '').match(/[A-Z_.]+(?=\()/g) ?? []) {
        assert.ok(ALLOWED.has(fn), `${ws.name}!${addr} uses ${fn}`);
      }
    }
  }
});

test('4 · tab names are safe and unique — 31 characters, no banned character, never a sheet of ours', () => {
  const names = tableTabNames([
    'Table 8',
    'table 8',
    '1A',
    'Family: Bride / Groom [front]?*',
    "'Ninongs'",
    'Guests',
    'A really very long table name that goes on and on',
    'A really very long table name that goes on and on',
    '   ',
  ]);
  assert.deepEqual(names.slice(0, 3), ['T 8', 'T 8 (2)', '1A']);
  assert.equal(new Set(names.map((x) => x.toLowerCase())).size, names.length, 'two tabs share a name');
  for (const x of names) {
    assert.ok(x.length > 0 && x.length <= SHEET_NAME_MAX, `${x}: length`);
    assert.doesNotMatch(x, /[\\/?*[\]:]/, `${x}: a banned character`);
    assert.doesNotMatch(x, /^'|'$/, `${x}: an apostrophe at an end`);
  }
  assert.notEqual(names[5]!.toLowerCase(), 'guests', 'a table called Guests would replace the list');
});

test('4b · the workbook’s own tab names are the tables’, in order, after Guests and Tables', async () => {
  const wb = await load(await book());
  assert.deepEqual(
    wb.worksheets.map((w) => w.name),
    [HOW_TO_SHEET, GUESTS_SHEET, TABLES_SHEET, 'Sweetheart Table', 'T 8', '1A', 'T 9', HELPER_SHEET],
  );
});

test('5a · an unread seat plan: no Table column, no tabs — the Tables sheet says so; the upload moves no seat', async () => {
  const buf = await guestListWorkbook(GUESTS, { hasSides: true, tableByGuest: null, tables: null });
  const wb = await load(buf);
  assert.deepEqual(wb.worksheets.map((w) => w.name), [HOW_TO_SHEET, GUESTS_SHEET, TABLES_SHEET]);
  assert.match(cellText(wb.getWorksheet(TABLES_SHEET)!.getCell('A1').value), /couldn't read your seat plan/);
  const rows = readGuestFile(await readGuestWorkbook(buf));
  assert.ok(!('table' in rows[0]!), 'a Table column of blanks would take everyone off their seat');
});

test('5b · which uploads are read as Excel, which are asked to be saved again, and CSV is still CSV', async () => {
  assert.equal(isExcelWorkbook('Guest-list-2026-12-14.xlsx', 'PK'), true);
  assert.equal(isExcelWorkbook('list', 'PK'), true, 'a zip with no extension is tried as Excel');
  assert.equal(isExcelWorkbook('list.numbers', 'PK'), false);
  assert.equal(isExcelWorkbook('list.xls', 'ÐÏ'), false);
  assert.equal(looksLikeSpreadsheetPackage('list.numbers', 'PK'), true);
  assert.equal(isExcelWorkbook('list.csv', 'Pr'), false);
  await assert.rejects(readGuestWorkbook(new TextEncoder().encode('PK not really a zip')), /could not be read/);
  // The blank template (.xlsx) uploads too, as its CSV twin does.
  const xlsx = readFileSync(join(WEB, 'public', GUEST_TEMPLATES.withSides.xlsx));
  const csv = readFileSync(join(WEB, 'public', GUEST_TEMPLATES.withSides.csv), 'utf8');
  const a = planGuestImport(readGuestFile(await readGuestWorkbook(xlsx)), { ...ctx, existing: [], singletonRoles: [] });
  const b = planGuestImport(readGuestFile(csv), { ...ctx, existing: [], singletonRoles: [] });
  assert.deepEqual(a.counts, b.counts);
});

test('5c · a workbook another app re-saved (its notes linked by an absolute path) still reads — notes unlinked', async () => {
  // openpyxl, and other writers, link a sheet's notes as "/xl/comments…" — valid, but exceljs's loader trips on it.
  // The importer never reads a note: it unlinks them and loads again; the plan is the CSV path's.
  const zip = await JSZip.loadAsync(await book());
  const rels = 'xl/worksheets/_rels/sheet2.xml.rels'; // the Guests sheet, the one with notes
  zip.file(rels, (await zip.file(rels)!.async('string')).replace(/Target="\.\.\/(comments\d+\.xml)"/, 'Target="/xl/$1"'));
  const resaved = await zip.generateAsync({ type: 'nodebuffer' });
  await assert.rejects(load(resaved), 'the whole loader no longer trips — the fallback may be dropped');
  const csv = guestListCsv(GUESTS, { hasSides: true, tableByGuest });
  assert.deepEqual(planOf(await readGuestWorkbook(resaved)), planOf(csv));
});

test('7 · the workbook works on its own: How to use first, locked counting sheets, "Over by", typed rows counted', async () => {
  const wb = await load(await book());
  const how = wb.getWorksheet(HOW_TO_SHEET)!;
  const words = Array.from({ length: 10 }, (_, i) => cellText(how.getCell(i + 1, 1).value)).join('\n');
  assert.match(words, /pick each guest’s table from the dropdown/);
  assert.match(words, /update by themselves/);
  assert.match(words, /type them on a new row/);
  assert.match(words, /upload this file in Setnayan: Guests › Import/);
  assert.equal(wb.worksheets[0]!.name, HOW_TO_SHEET, 'How to use is the first sheet');
  for (const name of [TABLES_SHEET, 'T 8', '1A', HELPER_SHEET]) {
    const ws = wb.getWorksheet(name)!;
    assert.equal((ws as unknown as { sheetProtection?: { sheet?: boolean } }).sheetProtection?.sheet, true, `${name} is not locked`);
    assert.ok(!(ws as unknown as { sheetProtection?: { hashValue?: string } }).sheetProtection?.hashValue, `${name} has a password`);
    if (name !== HELPER_SHEET) assert.equal(cellText(ws.getCell('A1').value), CHANGE_ON_GUESTS, `${name} has no line on top`);
  }
  assert.equal((wb.getWorksheet(GUESTS_SHEET) as unknown as { sheetProtection?: unknown }).sheetProtection ?? null, null, 'Guests must stay open to type');

  // Over: a 2-seat Sweetheart Table with three people says "Over by 1" on its tab, and the Tables row turns red.
  const over = await load(await guestListWorkbook(GUESTS, { hasSides: true, tableByGuest: { ...tableByGuest, [cora.guest_id]: 'Sweetheart Table' }, tables: TABLES }));
  assert.equal(cellText(over.getWorksheet('Sweetheart Table')!.getCell('A6').value), 'Over by 1');
  assert.equal(cellText(over.getWorksheet('T 8')!.getCell('A6').value), '', 'a table with room says nothing');

  // A guest typed on a new row (with a +1) and given a table is a NEW guest, seated with their +1 when uploaded.
  const ws = wb.getWorksheet(GUESTS_SHEET)!;
  const headers = (ws.getRow(1).values as unknown[]).slice(1).map(String);
  const at = (h: string) => headers.indexOf(h) + 1;
  const r = 2 + 6 + 3; // a few blank rows under the list
  ws.getCell(r, at('First name')).value = 'Nena';
  ws.getCell(r, at('Last name')).value = 'Valdez';
  ws.getCell(r, at('Their guests (+)')).value = 1;
  ws.getCell(r, at('Table')).value = 'Table 9';
  assert.equal(ws.getCell(r, at('Table')).dataValidation?.type, 'list', 'a typed row has the dropdown too');
  const fromXlsx = planOf(await readGuestWorkbook(Buffer.from(await wb.xlsx.writeBuffer())));
  const nena = fromXlsx.plan.rows.find((x) => x.name.includes('Nena'))!;
  assert.equal(nena.status, 'new');
  const seated = fromXlsx.seats.changes.find((c) => c.line === nena.line);
  assert.equal(seated?.words, 'Seat at Table 9');
});

test('6 · the route sends the workbook, says a failed write plainly, and the import reads .xlsx', () => {
  const route = stripComments(readFileSync(join(WEB, 'app', 'dashboard', '[eventId]', 'guests', 'export', 'route.ts'), 'utf8'));
  assert.match(route, /'Content-Type': XLSX_MIME/);
  assert.match(route, /display_name, new Date\(\), 'xlsx'\)/);
  assert.match(route, /catch \(e\) \{[\s\S]{0,200}?nothing was downloaded[\s\S]{0,200}?status: 500/, 'a failed write is never half a file');
  assert.match(route, /const tables = tableByGuest \? workbookTables\(/, 'the tabs follow the same seat read as the Table column');
  const action = stripComments(readFileSync(join(WEB, 'app', 'dashboard', '[eventId]', 'guests', 'import', 'actions.ts'), 'utf8'));
  assert.match(action, /isExcelWorkbook\(file\.name, head\)[\s\S]{0,400}?readGuestWorkbook\(bytes\)/);
  assert.match(action, /We couldn’t read that Excel file — nothing was added/);
  const form = readFileSync(join(WEB, 'app', 'dashboard', '[eventId]', 'guests', 'import', 'import-form.tsx'), 'utf8');
  assert.match(form, /accept="\.xlsx,\.csv,/);
});

test('8 · a list past 200 people makes the round trip: the workbook reads back whole, and a file holds what the dropdown covers', async () => {
  // QA walk, 15 Dec 2026: the upload refused the event's own download once it passed 200 rows (`importSizeRefusal`).
  assert.equal(MAX_IMPORT_FILE_ROWS, GUEST_ROWS_COVERED, 'a file may hold fewer rows than the workbook invites a host to type');
  const letters = (i: number): string => {
    let w = '';
    for (let n = i; n >= 0; n = Math.floor(n / 26) - 1) w = String.fromCharCode(97 + (n % 26)) + w;
    return w;
  };
  const many = Array.from({ length: 260 }, (_, i) => g({ first_name: `Fi${letters(i)}`, last_name: `La${letters(i)}` }));
  const seats = Object.fromEntries(many.slice(0, 10).map((x) => [x.guest_id, SEATS.t8!]));
  const rows = readGuestFile(await readGuestWorkbook(await guestListWorkbook(many, { hasSides: true, tableByGuest: seats, tables: TABLES })));
  assert.equal(rows.length, 260);
  const plan = planGuestImport(rows, { ...ctx, existing: many.map((x) => ({ ...x, group_category: x.group_category ?? 'family' })) });
  assert.deepEqual(plan.counts, { new: 0, changed: 0, same: 260, look: 0 });
  assert.equal(importSizeRefusal({ rows: rows.length, toWrite: plan.counts.new + plan.counts.changed, seatChanges: 0 }), null);
});
