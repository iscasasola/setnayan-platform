/**
 * 🔒 THE SIMPLEST BUDGET HOLDS (owner-approved 3 Dec 2026, `prototypes/budget_simplest_2026-12-03/`; DECISION_LOG
 * "THE SIMPLEST BUDGET"). The guards the build added, on the page's own source:
 *
 *   1. The target never saves while typing — only on Enter or pressing away (answer 3).
 *   2. Unread never renders as ₱0 or "—": a figure nobody measured says "Couldn't read".
 *   3. Overpaid is shown: `EventMoney.overpaid` reaches the Paid figure's note.
 *   4. No hand-typed peso amount appears in the budget UI (every ₱ figure is read, never typed).
 *   5. The 768 px column and the floating tools row are gone; Due next is drawn for the hosts too.
 *
 * The money half (a refused payment is not Paid; Owed = Agreed − Paid, overpaid kept) is executed in
 * `lib/a-refused-payment-is-not-paid.test.ts`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const DIR = path.join(process.cwd(), 'app/dashboard/[eventId]/budget');
const read = (rel: string) => fs.readFileSync(path.join(DIR, rel), 'utf8');
/** Source with comments stripped (the ONE stripper), so a rule quoted in a comment is not mistaken for code. */
const code = (rel: string) => stripComments(read(rel));

const summary = code('_components/budget-summary.tsx');
const figures = code('_components/budget-figures.tsx');
const screen = code('_components/budget-screen.tsx');
const sheets = code('_components/budget-sheets.tsx');
const page = code('page.tsx');
const css = read('_components/budget-page.module.css');

test('1 · the target never saves while typing', () => {
  // No debounce timer anywhere near the target, and the field's onChange only keeps the text.
  assert.doesNotMatch(summary, /SAVE_DEBOUNCE_MS/, 'the 500 ms save-as-you-type timer is gone');
  const onChange = summary.match(/onChange=\{\(e\) => \{([\s\S]*?)\}\}/);
  assert.ok(onChange, 'the Target field has an onChange');
  assert.doesNotMatch(onChange![1]!, /save\(|setEventBudget|commit\(/, 'typing never saves');
  // The one writer is reached from commit (Enter / blur) and the removal ask only.
  assert.match(summary, /if \(e\.key === 'Enter'\)[\s\S]{0,80}commit\(\)/, 'Enter keeps it');
  assert.match(summary, /onBlur=\{\(\) => \{[\s\S]{0,120}commit\(\)/, 'pressing away keeps it');
  assert.match(summary, /e\.key === 'Escape'[\s\S]{0,80}revert\(\)/, 'Esc puts the old number back');
  assert.match(summary, /Remove the target\?/, 'emptying the field asks once before the target is removed');
  const saves = summary.match(/void save\(/g) ?? [];
  assert.equal(saves.length, 2, 'save is called from commit and from the removal ask, nowhere else');
});

test('2 · an unread figure says "Couldn’t read", never ₱0 or "—"', () => {
  assert.match(figures, /export const COULD_NOT_READ = 'Couldn’t read'/);
  const figure = figures.slice(figures.indexOf('function Figure('));
  assert.match(figure, /if \(value === null\) \{[\s\S]{0,200}COULD_NOT_READ/, 'a null figure draws the words');
  for (const [name, src] of [
    ['budget-figures.tsx', figures],
    ['budget-summary.tsx', summary],
    ['budget-screen.tsx', screen],
    ['budget-sheets.tsx', sheets],
  ] as const) {
    assert.doesNotMatch(src, /['"`>]\s*—\s*['"`<]/, `${name} draws no lone "—" for a figure`);
    assert.doesNotMatch(src, /\?\?\s*0\s*\}\s*\/?>?\s*$/m, `${name} turns no unknown into 0 in a render`);
  }
  // A refused ledger hands the summary nulls — never a floor, never a legacy figure.
  assert.match(page, /ledgerRefused\s*\n?\s*\?\s*\{ agreedPhp: null, paidPhp: null, owedPhp: null \}/);
  // Due next and By category are null (said) when the ledger could not be read.
  assert.match(page, /const due: DueNextView =\s*money && plans\s*\?/);
  assert.match(page, /const bars =\s*\n?\s*money && allocInputs/);
});

test('3 · overpaid is shown under Paid', () => {
  assert.match(page, /overpaidPhp: money\?\.overpaid \?\? 0/, 'the page hands EventMoney.overpaid down');
  assert.match(screen, /overpaidPhp=\{summary\.overpaidPhp\}/);
  assert.match(summary, /overpaidPhp > 0[\s\S]{0,200}paid past what was agreed/, 'the note says it');
});

test('4 · no hand-typed peso amount in the budget UI', () => {
  const files = ['page.tsx', ...fs.readdirSync(path.join(DIR, '_components')).filter((f) => f.endsWith('.tsx')).map((f) => `_components/${f}`)];
  for (const f of files) {
    const src = code(f);
    assert.doesNotMatch(src, /₱\s?\d/, `${f}: a ₱ figure is read and formatted, never typed`);
    assert.doesNotMatch(src, /placeholder="[^"]*\d/, `${f}: no example amount in a field`);
  }
});

test('5 · the full body, no floating tools row on a computer, Due next for the hosts', () => {
  assert.doesNotMatch(page, /max-w-3xl/, 'no 768 px column');
  assert.match(css, /@media \(min-width: 701px\) \{\s*\.lower \{\s*display: none;/, 'the thumb row is the phone’s alone');
  assert.doesNotMatch(css, /right: 28px/, 'nothing is tied to the window’s right edge');
  assert.doesNotMatch(page, /dueFor === 'closed'/, 'Due next is no longer coordinator-only');
  assert.match(screen, /<DueNext/, 'Due next is drawn');
  // Tokens only in the module: no hex, no raw ms, no cubic-bezier, no typed font size.
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'no hex');
  assert.doesNotMatch(css, /cubic-bezier/, 'no raw easing');
  assert.doesNotMatch(css, /\b\d+ms\b/, 'no raw ms');
  assert.doesNotMatch(css, /font-size:\s*\d/, 'font sizes are the --sn-fs-* scale');
});

test('6 · one ＋ Record for payments and expenses; "For ▾" ends with "Something else"', () => {
  assert.match(sheets, /\{ key: ELSE, label: 'Something else' \}/);
  assert.match(sheets, /fd\.set\('due_date', due\)/, 'an expense carries its optional due date');
  assert.doesNotMatch(screen, /label="Add expense"/, 'the one main verb is Record');
  // A supplier row opens ONE view; a supplier on Setnayan is paid through the shipped Pay sheet, never a link away.
  assert.doesNotMatch(sheets, /href=\{extras\.amountToPayHref\}/);
  assert.match(sheets, /deletePayment\(fd\)/, 'a mistaken payment can be removed');
  assert.match(sheets, /paymentRemovable\(p\.standing\)/, '…only until the supplier confirms it');
});
