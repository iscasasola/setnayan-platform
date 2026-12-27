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

export function readPesos(raw: unknown, { centavos = false, maxDigits = PESOS_MAX_DIGITS }: { centavos?: boolean; maxDigits?: number } = {}): PesosRead {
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
  return php > 0 ? { kind: 'amount', php } : wrong(PESOS_ZERO);
}
