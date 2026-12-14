/**
 * lib/guest-import-workbook.ts — 📗 AN UPLOADED EXCEL FILE (.xlsx) READ AS THE GUEST LIST (owner 14 Dec 2026: the
 * downloaded list is a real Excel workbook, `lib/guest-export-workbook.ts`, and it is the template — so it uploads).
 *
 * Reads ONE sheet — "Guests" (any case), or in a workbook that has none (the blank template, a host's own file) the
 * first visible sheet with a First name / Last name heading — and only its VALUES: a formula cell gives the value it last showed, never its formula. The table
 * tabs, the Tables sheet and the hidden helper are never read; they only show what the Guests sheet says.
 *
 * The sheet becomes the same CSV text a "Save as CSV" would have made (`csvCell`, the export's own cell writer), so
 * everything after it — `readGuestFile`, `planGuestImport`, the Table column's seat plan (`lib/guest-import-seats.ts`)
 * — is the CSV path, unchanged, and the preview's "Add" carries that text back like any CSV.
 *
 * 🔒 HONEST: a file exceljs cannot open throws `UnreadableWorkbook` — the action says so; never an empty list.
 */
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { canonicalHeader } from './guest-import-file';
import { csvCell } from './guest-export-file';
import { GUESTS_SHEET } from './guest-export-workbook';

export class UnreadableWorkbook extends Error {
  constructor(cause?: unknown) {
    super('That Excel file could not be read.');
    this.name = 'UnreadableWorkbook';
    if (cause !== undefined) (this as { cause?: unknown }).cause = cause;
  }
}

/** A cell's value as the words it shows. */
export function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if ('richText' in v && Array.isArray(v.richText)) return v.richText.map((t) => t.text ?? '').join('');
    if ('formula' in v || 'sharedFormula' in v) {
      const r = (v as { result?: ExcelJS.CellValue }).result;
      return r === undefined || (typeof r === 'object' && r !== null && 'error' in r) ? '' : cellText(r as ExcelJS.CellValue);
    }
    if ('text' in v) return cellText((v as { text: ExcelJS.CellValue }).text);
    if ('error' in v) return '';
  }
  return '';
}

type SheetRows = Array<{ name: string; hidden: boolean; rows: ExcelJS.CellValue[][] }>;

/** The whole loader: every sheet with its name and whether it is hidden. */
async function loadWhole(buf: Buffer): Promise<SheetRows> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
  return wb.worksheets.map((ws) => {
    const rows: ExcelJS.CellValue[][] = [];
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      const cells: ExcelJS.CellValue[] = [];
      row.eachCell({ includeEmpty: false }, (cell, c) => {
        cells[c - 1] = cell.value;
      });
      rows[n - 1] = cells;
    });
    return { name: ws.name, hidden: ws.state === 'hidden' || ws.state === 'veryHidden', rows };
  });
}

/**
 * The same workbook with its NOTES unlinked — for the whole loader's one known trip: a file re-saved by another app
 * (openpyxl, and others) links a sheet's notes by an absolute path ("/xl/comments/comment1.xml"), valid in the format
 * but not to exceljs. The importer never reads a note, so dropping those two links loses nothing it needs.
 */
async function withoutNotes(buf: Buffer): Promise<Buffer> {
  const zip = await JSZip.loadAsync(buf);
  const rels = Object.keys(zip.files).filter((n) => /^xl\/worksheets\/_rels\/[^/]+\.rels$/i.test(n));
  for (const name of rels) {
    const xml = await zip.file(name)!.async('string');
    zip.file(name, xml.replace(/<Relationship\b[^>]*Type="[^"]*\/(?:comments|vmlDrawing)"[^>]*\/>/g, ''));
  }
  return zip.generateAsync({ type: 'nodebuffer' });
}

/** The sheet the list is on: "Guests" by name, else the first whose heading row (within 10 rows) has a name column. */
function guestSheet(sheets: SheetRows) {
  const byName = sheets.find((s) => s.name.trim().toLowerCase() === GUESTS_SHEET.toLowerCase());
  if (byName) return byName;
  const heads = (s: SheetRows[number]) =>
    s.rows.slice(0, 10).some((cells) => (cells ?? []).some((v) => ['first_name', 'last_name'].includes(canonicalHeader(cellText(v ?? null)))));
  return sheets.find((s) => !s.hidden && heads(s)) ?? sheets.find((s) => !s.hidden) ?? null;
}

/** The .xlsx bytes → the Guests sheet as CSV text (what the CSV upload reads). */
export async function readGuestWorkbook(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const buf = Buffer.from(view.buffer, view.byteOffset, view.byteLength);
  let sheets: SheetRows;
  try {
    sheets = await loadWhole(buf);
  } catch (whole) {
    try {
      sheets = await loadWhole(await withoutNotes(buf));
    } catch {
      throw new UnreadableWorkbook(whole);
    }
  }
  const ws = guestSheet(sheets);
  if (!ws) throw new UnreadableWorkbook();
  const lines = Array.from(ws.rows, (cells) =>
    Array.from(cells ?? [], (v) => cellText(v ?? null).replace(/\r\n?/g, '\n')),
  );
  const width = Math.max(0, ...lines.map((cells) => cells.length));
  const out: string[] = [];
  for (const row of lines) {
    if (!row.some((c) => c.trim())) continue; // a blank row (the room left for new guests) is no one
    out.push(Array.from({ length: width }, (_, i) => csvCell(row[i] ?? '')).join(','));
  }
  return out.join('\r\n') + (out.length ? '\r\n' : '');
}
