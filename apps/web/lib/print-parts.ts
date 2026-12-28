/**
 * lib/print-parts.ts — a long list prints in parts.
 *
 * One file of every guest is drawn whole before it leaves, so its size is what the server has room for. A list longer than one
 * file holds is answered with its PARTS ("Passes 1 to 300 · Abad to Cruz"), each saved by itself; a list that fits is one file,
 * as it always was. The server decides: it answers `partsResponse`, and the Save button that asked lists the parts
 * (`print-parts-sheet.tsx`). Pure, so the routes, the button and the tests share it.
 */
import { formatCount } from '@/lib/format-number';

/**
 * The most passes one file is drawn for. What runs out is time, not room: a route has 300 seconds, and a pass takes a tenth of
 * one in a plain look and up to a third in the heaviest (long names outlined, a logo, every extra on), measured on one core.
 */
export const PRINT_PART_GUESTS = 400;
/** The most QR codes, or place cards, in one file: drawn from far less than a pass, so far more fit. */
export const PRINT_PART_LIGHT = 1200;

/** The header that carries the parts, URI-encoded JSON (a surname is not ASCII). */
export const PRINT_PARTS_HEADER = 'x-print-parts';

export type PrintPart = { label: string; names: string | null; query: string };

const surnameOf = (g: { last_name?: string | null; first_name?: string | null }): string => {
  const last = (g.last_name ?? '').trim();
  return last && last !== '—' ? last : (g.first_name ?? '').trim();
};

/** Where each part starts and ends (1-based, both included). Parts are as even as they can be, so the last is never a scrap. */
export function partRanges(total: number, most = PRINT_PART_GUESTS): Array<{ from: number; to: number }> {
  const parts = Math.max(1, Math.ceil(total / most));
  const each = Math.floor(total / parts);
  const over = total % parts;
  let from = 1;
  return Array.from({ length: parts }, (_, i) => {
    const to = from + each + (i < over ? 1 : 0) - 1;
    const range = { from, to };
    from = to + 1;
    return range;
  });
}

type Row = { guest_id: string; last_name?: string | null; first_name?: string | null };

/** The list a part was cut from: who is on it and in what order. One guest in and another out keeps the length but moves the parts. */
export function listMark(rows: readonly { guest_id: string }[]): string {
  let h = 5381;
  for (const r of rows) for (let i = 0; i < r.guest_id.length; i += 1) h = ((h * 33) ^ r.guest_id.charCodeAt(i)) >>> 0;
  return `${rows.length}-${h.toString(36)}`;
}

/** Who exactly, where a part's name alone does not say: "Santos, Ana". */
const surnameAndFirst = (g: { last_name?: string | null; first_name?: string | null }): string => {
  const [name, first] = [surnameOf(g), (g.first_name ?? '').trim()];
  return first && first !== name ? `${name}, ${first}` : name;
};

/**
 * What each part is called: "Passes 1 to 252", with the surnames it runs between, or the words the list is ordered by (`named`). Where
 * those words are on both sides of a border, or at both ends of one part, they do not say which part a guest is in: that end says
 * `exactly` who it is, "Santos, Ana to Santos, Mila".
 */
export function printParts<T extends Row>(rows: readonly T[], many: string, named: (r: T) => string = surnameOf, most = PRINT_PART_GUESTS, exactly: (r: T) => string = surnameAndFirst): PrintPart[] {
  const mark = listMark(rows);
  return partRanges(rows.length, most).map(({ from, to }, i) => {
    const at = (n: number): string | null => (rows[n - 1] ? named(rows[n - 1]!) : null); // 1-based, as the ranges are
    const one = at(from) === at(to);
    const first = one || at(from) === at(from - 1) ? exactly(rows[from - 1]!) : at(from);
    const last = one || at(to) === at(to + 1) ? exactly(rows[to - 1]!) : at(to);
    return {
      label: `${many} ${formatCount(from)} to ${formatCount(to)}`,
      names: first && last ? (first === last ? first : `${first} to ${last}`) : null,
      query: `part=${i + 1}&of=${mark}`,
    };
  });
}

const PARTS_MOVED = 'Your guest list changed since these parts were listed. Save it again to see them as they are now.';

/**
 * The rows this request draws. No `part`: every row when they fit one file, else the parts to list. `part=2&of=<mark>`: that part's
 * rows, and a `tag` for the file's name; refused when the list is no longer the one the parts were cut from (they may start elsewhere now, and a guest could be on none).
 */
export function askedPart<T extends { guest_id: string }>(rows: readonly T[], params: URLSearchParams, most = PRINT_PART_GUESTS): { k: 'rows'; rows: readonly T[]; tag: string } | { k: 'parts' } | { k: 'moved' } {
  const asked = params.get('part');
  if (asked === null) return rows.length > most ? { k: 'parts' } : { k: 'rows', rows, tag: '' };
  const ranges = partRanges(rows.length, most);
  const range = /^\d{1,3}$/.test(asked) ? ranges[Number(asked) - 1] : undefined;
  if (!range || params.get('of') !== listMark(rows)) return { k: 'moved' };
  return { k: 'rows', rows: rows.slice(range.from - 1, range.to), tag: `-${asked}-of-${ranges.length}` };
}

/** The answer that lists the parts. The words are for a save that shows only words. */
export function partsResponse(parts: readonly PrintPart[]): Response {
  return new Response(`This list is long, so it prints in ${formatCount(parts.length)} parts. Save them from Prints.`, {
    status: 409,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', [PRINT_PARTS_HEADER]: encodeURIComponent(JSON.stringify(parts)) },
  });
}

export const partMovedResponse = (): Response => new Response(PARTS_MOVED, { status: 409, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

/** The parts an answer lists, or null when it lists none. */
export function partsOf(res: Pick<Response, 'headers'>): PrintPart[] | null {
  const raw = res.headers.get(PRINT_PARTS_HEADER);
  if (!raw) return null;
  try {
    const parts = JSON.parse(decodeURIComponent(raw)) as PrintPart[];
    return Array.isArray(parts) && parts.length > 0 ? parts : null;
  } catch {
    return null;
  }
}

/** One part's own address and file: `rosa-ben-passes-2-of-4.pdf`. */
export function partFile(all: { href: string; file: string }, part: PrintPart, i: number, count: number): { href: string; file: string } {
  const dot = all.file.lastIndexOf('.');
  const tag = `-${i + 1}-of-${count}`; // every part of the list on the screen, signs included
  return { href: `${all.href}${all.href.includes('?') ? '&' : '?'}${part.query}`, file: dot > 0 ? `${all.file.slice(0, dot)}${tag}${all.file.slice(dot)}` : `${all.file}${tag}` };
}
