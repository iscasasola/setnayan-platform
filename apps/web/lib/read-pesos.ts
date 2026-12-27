/**
 * lib/read-pesos.ts — THE ONE READER OF A TYPED PESO AMOUNT.
 *
 * An amount box used to keep only the digits of what was typed, so "2,500.50" was read as 250,050. This reads the
 * words as they stand and answers one of three things: nothing typed, the amount, or a sentence that says what is
 * wrong. It never drops a mark and never guesses.
 *
 *   · read: 2500 · 2,500 · 2 500 · ₱2,500 · PHP 2,500 · 2,500.00 — and 2,500.50 where centavos count
 *   · whole pesos only: 2,500.50 → "Whole pesos only, please."
 *   · could mean two amounts: 2.500 · 2,50 · 25,00 → asked to write it plainly
 *   · below zero, zero, too long → said
 *
 * Pure. The browser and the server both ask it.
 */

export const PESOS_WHOLE_ONLY = 'Whole pesos only, please.';
export const PESOS_UNCLEAR = 'We can’t tell which amount you mean. Type it like 2,500.';
export const PESOS_NOT_A_NUMBER = 'Type the amount as a number, like 2,500.';
export const PESOS_BELOW_ZERO = 'The amount can’t be below zero.';
export const PESOS_ZERO = 'Type an amount above zero.';
export const PESOS_TOO_LONG = 'That amount is too long. Please check it.';

export type PesosRead = { kind: 'empty' } | { kind: 'amount'; php: number } | { kind: 'wrong'; words: string };

/** An `integer` column of pesos holds nine digits whatever they are. */
export const PESOS_MAX_DIGITS = 9;

/** `centavos`: the box holds them. `zero`: nought is an answer here (a fee of ₱0). */
export type ReadPesosOptions = { centavos?: boolean; maxDigits?: number; zero?: boolean };

export function readPesos(raw: unknown, { centavos = false, maxDigits = PESOS_MAX_DIGITS, zero = false }: ReadPesosOptions = {}): PesosRead {
  const wrong = (words: string): PesosRead => ({ kind: 'wrong', words });
  const typed = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw : raw == null ? '' : null;
  if (typed === null) return wrong(PESOS_NOT_A_NUMBER);
  // The marks money is written with, at the front only. `\s` covers the no-break spaces a paste brings.
  let t = typed.replace(/\s+/g, ' ').trim();
  if (t === '') return { kind: 'empty' };
  const minus = /^[-−–]\s?/;
  const below = minus.test(t);
  t = t.replace(minus, '').replace(/^(₱|php|p(?=[\s\d]))\s?/i, '');
  if (below || minus.test(t)) return wrong(/\d/.test(t) ? PESOS_BELOW_ZERO : PESOS_NOT_A_NUMBER);
  if (!/^[\d.,\s]*\d[\d.,\s]*$/.test(t)) return wrong(PESOS_NOT_A_NUMBER);

  // Whole pesos plain, or in groups of three with ONE kind of separator; then at most two digits of centavos.
  const m = /^(\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+)(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return wrong(PESOS_UNCLEAR);
  const whole = m[1]!.replace(/[, ]/g, '').replace(/^0+(?=\d)/, '');
  const cents = Number((m[2] ?? '').padEnd(2, '0'));
  if (whole.length > maxDigits) return wrong(PESOS_TOO_LONG);
  if (cents > 0 && !centavos) return wrong(PESOS_WHOLE_ONLY);
  // Built from the text, so 2,500.50 is the number 2500.5 and never a sum of two roundings.
  const php = Number(`${whole}.${String(cents).padStart(2, '0')}`);
  return php > 0 || zero ? { kind: 'amount', php } : wrong(PESOS_ZERO);
}

/* ── an amount in a box that is opened, typed in and left ─────────────────── */

/** An amount row sets no size of its own (what it posts to does): thirteen digits and two centavos is where a number stops being exact. */
const BOX: ReadPesosOptions = { centavos: true, zero: true, maxDigits: 13 };

/** What an amount row holds and posts: "2500", "2500.50". */
export function plainPesos(php: number): string {
  return Number.isInteger(php) ? String(php) : php.toFixed(2);
}

/** What a box's own value reads as, centavos and all — null when it holds none. A value of ours that carries more than
    two decimals is told to the centavo. */
export function boxPesos(value: string): number | null {
  const r = readPesos(value, BOX);
  if (r.kind === 'amount') return r.php;
  const n = r.kind === 'empty' ? NaN : Number(String(value).trim());
  return Number.isFinite(n) && n >= 0 ? Number(n.toFixed(2)) : null;
}

/** An amount as it stands in the open field: "2,500", "2,500.50" ('' stays ''). */
export function pesosInField(value: string): string {
  const php = boxPesos(value);
  if (php === null) return String(value ?? '').trim();
  const [whole, cents] = plainPesos(php).split('.');
  return whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (cents ? `.${cents}` : '');
}

export type AmountTyped = { kind: 'same' } | { kind: 'amount'; text: string } | { kind: 'wrong'; words: string };

/**
 * What leaving an open amount field means. The amount it was opened on is the SAME amount however it is written, so a
 * field that is only opened and left keeps nothing and refuses nothing — also a stored 2,500.50 in a box that takes whole
 * pesos. Anything else is an amount to keep, or the sentence that says why not.
 */
export function amountTyped(typed: string, before: string, centavos: boolean): AmountTyped {
  if (typed.trim() === pesosInField(before)) return { kind: 'same' };
  const r = readPesos(typed, BOX);
  if (r.kind === 'wrong') return r;
  if (r.kind === 'empty') return before.trim() === '' ? { kind: 'same' } : { kind: 'amount', text: '' };
  if (r.php === boxPesos(before)) return { kind: 'same' };
  if (!centavos && !Number.isInteger(r.php)) return { kind: 'wrong', words: PESOS_WHOLE_ONLY };
  return { kind: 'amount', text: plainPesos(r.php) };
}

/** The amount in a box while it is being typed ("2,500." is on its way to 2,500.50) — 0 while it does not read as one. */
export function typedPesos(text: string): number {
  const r = readPesos(String(text ?? '').replace(/\.\s*$/, ''), BOX);
  return r.kind === 'amount' ? r.php : 0;
}

/** The same, in centavos. */
export function typedCentavos(text: string): number {
  return Math.round(typedPesos(text) * 100);
}

/** A box's text as the whole pesos it stands for ("2,500" → "2500"); '' when it does not stand for any. */
export function wholePesosText(text: string): string {
  const r = readPesos(text, { ...BOX, centavos: false });
  return r.kind === 'amount' ? plainPesos(r.php) : '';
}
