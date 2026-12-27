/**
 * peso-as-you-type — A PESO AMOUNT GETS ITS COMMAS WHILE IT IS TYPED. (2026-10-30)
 *
 * Owner, verbatim, on his iPhone in the record sheet: *"cannot place commas because it only shows number pad now with
 * period."* The amount fields open the number pad (digits + a period) on purpose — and it has no comma key, so
 * "100,000" could not be typed and a long amount was unreadable while typing. The field does the work instead: he types
 * 100000 and sees 100,000, the caret stays after the digit he just typed, and what is SAVED is the plain number
 * (`planAmountNumber` / `amountDigits` drop the commas on the way out).
 *
 * Pasting what money is written with ("₱295,000", "PHP 1,000") still works: every mark that is not a digit or the one
 * decimal point is dropped, and the commas are put back where they belong. A paste that does not read as ONE amount
 * ("2.500", "2,50", "-500") stays as it was pasted, so the box's reader (`read-pesos.ts`) can say what is wrong with it.
 * The point is always kept, also in a box of whole pesos: "80,000.50" is refused there in words, never read as 8,000,050.
 *
 * PURE — executed by `a-peso-amount-gets-its-commas-as-typed.test.ts`.
 */

import { readPesos } from './read-pesos';

/** Group whole pesos with commas: "1000000" → "1,000,000". */
function group(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * The field's new words and where the caret goes. `caret` is the caret in the RAW text the browser just produced;
 * it lands after the same number of digits (and the point) it had after it, so typing in the middle stays in the middle.
 * Two centavo digits. A third one, or a second point, is no longer one amount ("2.500" is 2,500 to some and 2.50 to
 * others): it stands as typed and the box's reader asks, the same as when it is pasted. No digit is ever taken away.
 */
export function formatPesoTyping(raw: string, caret: number = raw.length): { text: string; caret: number } {
  const keepChar = (ch: string) => /\d/.test(ch) || ch === '.';
  // How many meaningful characters stood before the caret.
  let before = 0;
  for (let i = 0; i < Math.min(caret, raw.length); i += 1) if (keepChar(raw[i]!)) before += 1;

  if (/\.(?:[^.]*\.|(?:[^\d.]*\d){3})/.test(raw)) {
    const money = (t: string) => t.replace(/[^\d.,]/g, '');
    return { text: money(raw), caret: money(raw.slice(0, caret)).length };
  }

  let intPart = '';
  let frac = '';
  let seenPoint = false;
  let kept = 0;
  let cut = 0; // meaningful characters actually kept, counted before the caret
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]!;
    if (!keepChar(ch)) continue;
    const isBefore = kept < before;
    kept += 1;
    if (ch === '.') {
      seenPoint = true;
      if (isBefore) cut += 1;
      continue;
    }
    if (seenPoint) {
      frac += ch;
    } else intPart += ch;
    if (isBefore) cut += 1;
  }
  // A leading zero before other whole digits is dropped ("007" → "7") — and the caret with it.
  const stripped = intPart.replace(/^0+(?=\d)/, '');
  cut = Math.max(0, cut - (intPart.length - stripped.length));
  intPart = stripped;
  if (intPart === '' && seenPoint) intPart = '0';

  const text = group(intPart) + (seenPoint ? `.${frac}` : '');
  // Walk the formatted text until `cut` meaningful characters have passed.
  let pos = 0;
  let passed = 0;
  while (pos < text.length && passed < cut) {
    if (text[pos] !== ',') passed += 1;
    pos += 1;
  }
  return { text, caret: pos };
}

/** The number a formatted amount stands for — what is saved. NaN when there is none. */
export function pesoTypedNumber(text: string): number {
  const t = String(text ?? '').replace(/[^\d.]/g, '');
  return t === '' || t === '.' ? NaN : Number(t);
}

/**
 * 💱 THE ONE WAY A MONEY `<input>` KEEPS ITS WORDS — call it from the field's `onInput` (which React runs before its
 * `onChange` reads the value): whatever was typed or pasted becomes the formatted amount in place, the caret stays after
 * the digit just typed. So a letter never stands in an amount ("2,250,000abc", Budget's Target, walk 2026-11-01) and the
 * number pad's missing comma key costs nothing. `how` is the input event: a paste is told from a key press by it.
 * The shared Form row's amount (`form-row.tsx`) and every Budget money field go through it.
 */
export function keepPesoTyping(
  el: { value: string; selectionStart: number | null; setSelectionRange(start: number, end: number): void },
  how?: unknown,
): string {
  const by = (how as { inputType?: unknown } | null | undefined)?.inputType;
  if ((by === 'insertFromPaste' || by === 'insertFromDrop') && readPesos(el.value, { centavos: true, zero: true, maxDigits: 13 }).kind === 'wrong') return el.value;
  const f = formatPesoTyping(el.value, el.selectionStart ?? el.value.length);
  if (f.text !== el.value) {
    el.value = f.text;
    try {
      el.setSelectionRange(f.caret, f.caret);
    } catch {
      /* a field that cannot hold a caret (not focused, or gone) still keeps the words */
    }
  }
  return f.text;
}
