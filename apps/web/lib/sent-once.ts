/**
 * 🧾 ONE SHEET, ONE ROW — the server's half (the browser's half and the words: `lib/sent-once-words.ts`).
 *
 * The row's own key is made from who is signed in, what is recorded, for which booking or event, and the id the sheet
 * made. The same sheet sent twice, also at the same moment, makes the same key, so the database itself refuses the
 * second row. Nobody can take or look up another person's key: that person is part of it, read from the session.
 *
 * Pure but for the hash. 🔒 lib/sent-once.test.ts · tests/db/one-sheet-one-row.db.test.ts
 */
import { createHash } from 'node:crypto';
import type { Repeat } from './sent-once-words';
import { SENT_FIELD } from './sent-once-words';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type SentKind =
  | 'payment'
  | 'payment_ask'
  | 'change_order'
  | 'expense'
  | 'expense_supplier'
  | 'expense_line'
  | 'expense_payment'
  | 'own_supplier'
  | 'own_supplier_row'
  | 'own_supplier_payment'
  | 'shop_gift';

/** The key for one row, or undefined when the sheet sent no id: then the database makes one, as always. */
export function sentRowId(a: { kind: SentKind; userId: string; place: string; form: FormData | string | null | undefined; part?: string | number }): string | undefined {
  const raw = typeof a.form === 'object' && a.form ? a.form.get(SENT_FIELD) : a.form;
  if (typeof raw !== 'string' || !UUID_RE.test(raw) || !a.userId || !a.place) return undefined;
  const b = createHash('sha256').update(['sent-once', a.kind, a.userId, a.place, raw.toLowerCase(), String(a.part ?? '')].join('\n')).digest().subarray(0, 16);
  b[6] = (b[6]! & 0x0f) | 0x80; // version 8: a name-based id with our own hash
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Refused by this table's own key and nothing else: any other unique rule stays its own case. */
export function isTheSameRow(error: { code?: string | null; message?: string | null } | null | undefined, table: string): boolean {
  return error?.code === '23505' && Boolean(error.message?.includes(`"${table}_pkey"`));
}

const same = (a: unknown, b: unknown) => {
  if ((a ?? '') === '' || (b ?? '') === '') return (a ?? '') === (b ?? '');
  return typeof a === 'number' || typeof b === 'number' ? Math.round(Number(a) * 100) === Math.round(Number(b) * 100) : String(a).trim() === String(b).trim();
};

/**
 * The row the first press wrote, beside what came now. `found` null = not readable. `here` = it belongs to the same
 * booking or event. `main` = amount, day, way; `rest` = notes, references, pictures.
 */
export function repeatOf<R extends object>(found: R | null, here: (r: R) => boolean, main: Partial<R>, rest: Partial<R>, say: (r: R) => { amountPhp: number; day?: string | null; how?: string | null }): Repeat {
  if (!found || !here(found)) return { state: 'unread' };
  const matches = (sent: Partial<R>) => (Object.keys(sent) as (keyof R)[]).every((k) => same(found[k], sent[k]));
  if (!matches(main)) return { state: 'other', ...say(found) };
  return matches(rest) ? { state: 'same' } : { state: 'partly' };
}
