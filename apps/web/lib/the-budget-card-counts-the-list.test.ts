/**
 * the-budget-card-counts-the-list.test.ts — walkthrough 29 Nov (2c3128b), N4: Home's Budget card said "8 payments to
 * settle · 7 suppliers" while the Budget page listed 15 payments, 9 overdue. The card counted only the rows left after
 * Today took its red (overdue) ones. Its count is now the WHOLE list, read from the ONE list the Budget page's dues are
 * read from (`paymentsStillOwed`); only the rows below still skip what Today already shows.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { budgetPaysHeadline, homePaysFrom, paysHeldByToday, type HomePayLine } from '@/app/dashboard/[eventId]/_components/home-control-faces';
import { paymentsStillOwed } from '@/lib/payments-still-owed';
import type { MoneyLine } from '@/lib/budget-truth';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const code = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

/** 15 payments over 7 suppliers, 9 of them overdue — the walkthrough's event. */
function walkPays(): HomePayLine[] {
  const out: HomePayLine[] = [];
  for (let i = 0; i < 15; i += 1) {
    const late = i < 9;
    out.push({
      id: `li-${i}`,
      vendorId: `v-${i % 7}`,
      who: `Supplier ${i % 7}`,
      what: 'Balance',
      owedPhp: 1000 + i,
      dueDate: late ? `2026-11-${String(10 + i).padStart(2, '0')}` : `2026-12-${String(10 + i).padStart(2, '0')}`,
      days: late ? -(20 - i) : 11 + i,
      state: late ? 'overdue' : 'upcoming',
    });
  }
  return out;
}

test('the card counts every payment on the list — not what is left after Today’s red rows', () => {
  const pays = walkPays();
  assert.equal(paysHeldByToday(pays, null).length, 9, 'the fixture is not the walkthrough’s (9 overdue held by Today)');
  assert.equal(budgetPaysHeadline(pays), '15 payments to settle · 7 suppliers');
  assert.equal(budgetPaysHeadline([]), 'Nothing to settle');
  // 💸 Walkthrough 5 C5: no dated payment but money still owed — never "Nothing to settle" above "still owing ₱13,400".
  assert.equal(budgetPaysHeadline([], 0), 'Nothing to settle');
  assert.match(budgetPaysHeadline([], 13400), /^₱13,400 still owed · no payment dates set$/);
  assert.equal(budgetPaysHeadline(pays, 13400), '15 payments to settle · 7 suppliers', 'dated payments still lead the headline');
  assert.equal(budgetPaysHeadline('unread'), 'Payments couldn’t load', 'a refused read is said, never "Nothing to settle"');
});

test('the card and the Budget page read ONE list of payments still owed', () => {
  const line = (over: Partial<MoneyLine>): MoneyLine =>
    ({ kind: 'committed', vendorId: 'v1', vendorName: 'Bituin', stillOwedPhp: 500, source: 'vendor_line_item', sourceRef: 'li', label: 'Balance', dueDate: '2026-12-01', daysUntilDue: 3, dueState: 'due_soon', ...over }) as MoneyLine;
  const lines = [
    line({ sourceRef: 'a' }),
    line({ sourceRef: 'b', source: 'vendor_change_delta' }),
    line({ sourceRef: 'c', stillOwedPhp: 0 }),
    line({ sourceRef: 'd', kind: 'estimated' }),
    line({ sourceRef: 'e', vendorId: null }),
    line({ sourceRef: 'f', source: 'vendor_transport', dueDate: null }),
  ];
  assert.deepEqual(paymentsStillOwed(lines).map((l) => l.sourceRef), ['a', 'b']);
  const home = homePaysFrom({ allOk: true, lines });
  assert.deepEqual(home === 'unread' ? null : home.map((p) => p.id), ['a', 'b']);

  const faces = code('app/dashboard/[eventId]/_components/home-control-faces.ts');
  assert.match(faces.slice(faces.indexOf('export function homePaysFrom')), /return paymentsStillOwed\(ledger\.lines\)/, 'Home reads a second list');
  assert.match(code('lib/budget-page-view.ts'), /const dues: SupplierDue\[\] = paymentsStillOwed\(lines\)/, 'the Budget page reads a second list');
});

test('the card’s headline is the whole list’s count', () => {
  const row = code('app/dashboard/[eventId]/_components/home-control-row.tsx');
  assert.match(row, /brand=\{budgetPaysHeadline\(b\.pays, b\.owingPhp\)\}/, 'the card counts the rows left after Today again');
});
