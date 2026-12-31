/**
 * an-expense-keeps-both-hosts-figures.test.ts — an expense's two figures are saved one by one, and a figure that is
 * replaced is said (`lib/expense-figures.ts`; the owner's "two hosts never overwrite", 18 Oct).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { readExpenseEdit, replacedLine } from './expense-figures';

const form = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });
const src = (p: string) => stripComments(readFileSync(join(__dirname, '..', 'app/dashboard/[eventId]/budget', p), 'utf8'));

/** One save laid over what stands, as the row takes it. */
function save(stood: { amountPhp: number; paidPhp: number }, posted: Record<string, string>) {
  const edit = readExpenseEdit(form(posted));
  assert.ok(edit.ok);
  return {
    now: { amountPhp: edit.write.amount_php ?? stood.amountPhp, paidPhp: edit.write.paid_php ?? stood.paidPhp },
    line: replacedLine(edit, stood),
  };
}

test('one host types what was paid, the other corrects the cost: both stand, whoever saves last', () => {
  const opened = { amountPhp: 20_000, paidPhp: 5_000 };
  const paid = { paid_php: '12000', paid_was: '5000' };
  const cost = { amount_php: '22000', amount_was: '20000' };
  for (const order of [[paid, cost], [cost, paid]] as const) {
    const first = save(opened, order[0]);
    const second = save(first.now, order[1]);
    assert.deepEqual(second.now, { amountPhp: 22_000, paidPhp: 12_000 });
    assert.equal(first.line, null);
    assert.equal(second.line, null, 'nothing was replaced, so nothing is said');
  }
});

test('both typed the same figure: the later save wins and says what it replaced', () => {
  const r = save({ amountPhp: 20_000, paidPhp: 12_000 }, { paid_php: '15000', paid_was: '5000' });
  assert.equal(r.now.paidPhp, 15_000);
  assert.equal(r.line, 'Paid so far was changed to ₱12,000 on another screen a moment ago. It now says ₱15,000.');
  assert.equal(save({ amountPhp: 1, paidPhp: 15_000 }, { paid_php: '15000', paid_was: '5000' }).line, null, 'the same figure twice');
});

test('a figure is a number above zero, paid may be empty, and an edit with neither changes nothing', () => {
  assert.equal(readExpenseEdit(form({ amount_php: '0' })).ok, false);
  assert.equal(readExpenseEdit(form({ amount_php: 'x' })).ok, false);
  assert.equal(readExpenseEdit(form({ paid_php: 'x' })).ok, false);
  assert.equal(readExpenseEdit(form({})).ok, false);
  const blank = readExpenseEdit(form({ paid_php: '' }));
  assert.ok(blank.ok);
  assert.deepEqual(blank.write, { paid_php: 0 });
});

test('the sheet sends only a figure that differs from the one it knows, and the write is made over what stands', () => {
  const sheet = src('_components/budget-sheets.tsx');
  assert.match(sheet, /if \(typed\[field\] === before\[field\]\) continue;\s*fd\.set\(`\$\{field\}_php`/);
  assert.match(sheet, /fd\.set\(EXPENSE_WAS\[field\], String\(before\[field\]\)\);/);
  const action = src('cost-actions.ts');
  assert.match(action, /\.update\(\{ \.\.\.edit\.write, updated_at:/);
  assert.match(action, /write = write\.eq\('paid_php', stood\.paid_php\)/);
  assert.match(action, /write = write\.eq\('amount_php', stood\.amount_php\)/);
});
