/**
 * expense-figures.ts — AN EXPENSE KEEPS BOTH HOSTS' FIGURES (31 Dec 2026; the owner's "two hosts never overwrite",
 * 18 Oct, `lib/merge-from-base.ts`).
 *
 * The expense sheet shows two figures, what it cost and what has been paid, and used to save both whichever one was
 * typed in. A sheet left open on one phone then wrote its old "paid" back over the one the other host had just typed.
 *
 * Now a save carries only the figure that was typed in, and beside it the one it was changed from. A figure left out is
 * not touched. When both hosts changed the SAME figure the later save wins, as everywhere, and one calm line says so
 * with the figure it replaced: money never goes without a word. Nothing records who changed an expense, so no name.
 *
 * Pure: no I/O.
 */
import { parseCostAmountPhp } from './event-costs';
import { formatPhp } from './php';

export type ExpenseFigures = { amountPhp: number; paidPhp: number };
export type ExpenseField = 'amount' | 'paid';

/** The form field that says what a figure was changed from. */
export const EXPENSE_WAS = { amount: 'amount_was', paid: 'paid_was' } as const;

export type ExpenseEdit =
  | { ok: true; write: { amount_php?: number; paid_php?: number }; was: Partial<Record<ExpenseField, number>> }
  | { ok: false; error: string };

/** What a posted edit changes: the figures it carries, and what each was before on that screen. */
export function readExpenseEdit(fd: { get(name: string): unknown }): ExpenseEdit {
  const write: { amount_php?: number; paid_php?: number } = {};
  const was: Partial<Record<ExpenseField, number>> = {};
  const before = (f: ExpenseField) => {
    const n = parseCostAmountPhp(fd.get(EXPENSE_WAS[f]));
    if (n !== null) was[f] = n;
  };
  if (fd.get('amount_php') !== null) {
    const amount = parseCostAmountPhp(fd.get('amount_php'));
    if (amount === null || amount <= 0) return { ok: false, error: 'Enter what it cost, as a number above zero.' };
    write.amount_php = amount;
    before('amount');
  }
  const paidRaw = fd.get('paid_php');
  if (paidRaw !== null) {
    const text = typeof paidRaw === 'string' ? paidRaw.trim() : '';
    const paid = text.length === 0 ? 0 : parseCostAmountPhp(text);
    if (paid === null) return { ok: false, error: 'Enter what you have paid so far, or leave it blank.' };
    write.paid_php = paid;
    before('paid');
  }
  if (Object.keys(write).length === 0) return { ok: false, error: 'Nothing was changed. Refresh and try again.' };
  return { ok: true, write, was };
}

/** The line for a figure that moved on another screen before this save replaced it; null when none did. */
export function replacedLine(edit: { write: { amount_php?: number; paid_php?: number }; was: Partial<Record<ExpenseField, number>> }, stood: ExpenseFigures): string | null {
  const lines: string[] = [];
  const look = (label: string, mine: number | undefined, was: number | undefined, theirs: number) => {
    if (mine === undefined || was === undefined || theirs === was || theirs === mine) return;
    lines.push(`${label} was changed to ${formatPhp(theirs)} on another screen a moment ago. It now says ${formatPhp(mine)}.`);
  };
  look('Amount', edit.write.amount_php, edit.was.amount, stood.amountPhp);
  look('Paid so far', edit.write.paid_php, edit.was.paid, stood.paidPhp);
  return lines.length > 0 ? lines.join(' ') : null;
}
